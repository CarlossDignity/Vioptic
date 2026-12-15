# Created by Vioniqa
import json
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError

from app.core.audit import model_to_dict, record_audit_log
from app.core.deps import AdminUser, DBSession
from app.models.enums import AuditAction
from app.models.models import (
    MarketplaceIntegration,
    MarketplaceProcessedOrder,
    MarketplaceSyncLog,
    Product,
)
from app.schemas.marketplace import (
    MarketplaceConfigRead,
    MarketplaceConfigUpdate,
    MarketplacePlatform,
    MarketplaceSyncLogRead,
    MarketplaceSyncResult,
    MarketplaceTestResult,
)
from app.services.marketplace import (
    ensure_marketplace_configs,
    is_config_ready,
    mask_secret,
    sync_marketplace_catalog,
    test_marketplace_connection,
    trigger_auto_marketplace_sync,
    validate_safe_external_url,
    validate_trendyol_seller_id,
    verify_woocommerce_webhook_signature,
)

router = APIRouter(prefix="/marketplaces", tags=["Pazaryeri Entegrasyonları"])


def _to_read(cfg: MarketplaceIntegration) -> MarketplaceConfigRead:
    return MarketplaceConfigRead(
        platform=cfg.platform,
        is_enabled=cfg.is_enabled,
        auto_sync_on_stock_change=cfg.auto_sync_on_stock_change,
        auto_create_as_draft=cfg.auto_create_as_draft,
        store_url=cfg.store_url,
        seller_id=cfg.seller_id,
        api_key_masked=mask_secret(cfg.api_key),
        has_api_key=bool((cfg.api_key or "").strip()),
        has_api_secret=bool((cfg.api_secret or "").strip()),
        has_webhook_secret=bool((cfg.webhook_secret or "").strip()),
        price_markup_percent=cfg.price_markup_percent,
        sync_branch_ids=[int(b) for b in (cfg.sync_branch_ids or [])],
        last_test_at=cfg.last_test_at,
        last_sync_at=cfg.last_sync_at,
        last_error=cfg.last_error,
        is_configured=is_config_ready(cfg),
    )


async def _get_platform_row(db: DBSession, platform: MarketplacePlatform) -> MarketplaceIntegration:
    rows = await ensure_marketplace_configs(db)
    for r in rows:
        if r.platform == platform:
            return r
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Platform bulunamadı.")


@router.get("", response_model=list[MarketplaceConfigRead])
async def list_marketplaces(
    _admin: AdminUser,
    db: DBSession,
) -> list[MarketplaceConfigRead]:
    rows = await ensure_marketplace_configs(db)
    return [_to_read(r) for r in rows]


@router.put("/{platform}", response_model=MarketplaceConfigRead)
async def update_marketplace(
    platform: MarketplacePlatform,
    payload: MarketplaceConfigUpdate,
    admin: AdminUser,
    db: DBSession,
) -> MarketplaceConfigRead:
    cfg = await _get_platform_row(db, platform)
    old_snap = model_to_dict(cfg)

    if payload.is_enabled is not None:
        cfg.is_enabled = payload.is_enabled
    if payload.auto_sync_on_stock_change is not None:
        cfg.auto_sync_on_stock_change = payload.auto_sync_on_stock_change
    if payload.auto_create_as_draft is not None:
        cfg.auto_create_as_draft = payload.auto_create_as_draft
    if payload.store_url is not None:
        cleaned_url = payload.store_url.strip().rstrip("/")
        if cleaned_url:
            try:
                cfg.store_url = validate_safe_external_url(cleaned_url, require_https=True)
            except ValueError as exc:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=str(exc),
                ) from exc
        else:
            cfg.store_url = None
    if payload.seller_id is not None:
        cleaned_seller = payload.seller_id.strip()
        if cleaned_seller:
            try:
                cfg.seller_id = validate_trendyol_seller_id(cleaned_seller)
            except ValueError as exc:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=str(exc),
                ) from exc
        else:
            cfg.seller_id = None
    if payload.api_key is not None and payload.api_key.strip() != "":
        cfg.api_key = payload.api_key.strip()
    if payload.api_secret is not None and payload.api_secret.strip() != "":
        cfg.api_secret = payload.api_secret.strip()
    if payload.webhook_secret is not None and payload.webhook_secret.strip() != "":
        cfg.webhook_secret = payload.webhook_secret.strip()
    if payload.price_markup_percent is not None:
        cfg.price_markup_percent = payload.price_markup_percent
    if payload.sync_branch_ids is not None:
        cfg.sync_branch_ids = [int(b) for b in payload.sync_branch_ids]

    await record_audit_log(
        db,
        action=AuditAction.MARKETPLACE_UPDATE,
        entity_type="MarketplaceIntegration",
        entity_id=platform,
        user=admin,
        old_values=old_snap,
        new_values=model_to_dict(cfg),
        description=f"{platform} pazaryeri entegrasyon ayarları güncellendi.",
    )
    await db.commit()
    await db.refresh(cfg)
    return _to_read(cfg)


@router.post("/{platform}/test", response_model=MarketplaceTestResult)
async def test_marketplace(
    platform: MarketplacePlatform,
    _admin: AdminUser,
    db: DBSession,
) -> MarketplaceTestResult:
    cfg = await _get_platform_row(db, platform)
    ok, msg, details = await test_marketplace_connection(db, cfg)
    return MarketplaceTestResult(platform=platform, ok=ok, message=msg, details=details)


@router.post("/{platform}/sync", response_model=MarketplaceSyncResult)
async def sync_marketplace(
    platform: MarketplacePlatform,
    _admin: AdminUser,
    db: DBSession,
    dry_run: bool = Query(default=False),
) -> MarketplaceSyncResult:
    cfg = await _get_platform_row(db, platform)
    res = await sync_marketplace_catalog(db, cfg, dry_run=dry_run, action_label="SYNC_ALL")
    return MarketplaceSyncResult(**res)


@router.get("/logs", response_model=list[MarketplaceSyncLogRead])
async def list_marketplace_logs(
    _admin: AdminUser,
    db: DBSession,
    platform: Optional[MarketplacePlatform] = None,
    limit: int = Query(default=40, ge=1, le=200),
) -> list[MarketplaceSyncLogRead]:
    stmt = select(MarketplaceSyncLog).order_by(MarketplaceSyncLog.id.desc()).limit(limit)
    if platform:
        stmt = stmt.where(MarketplaceSyncLog.platform == platform)
    rows = (await db.execute(stmt)).scalars().all()
    return [
        MarketplaceSyncLogRead(
            id=r.id,
            platform=r.platform,
            action=r.action,
            status=r.status,
            items_processed=r.items_processed,
            items_succeeded=r.items_succeeded,
            items_failed=r.items_failed,
            message=r.message,
            details=r.details,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.post("/webhooks/woocommerce")
async def woocommerce_order_webhook(
    request: Request,
    db: DBSession,
) -> dict[str, object]:
    raw_body = await request.body()
    cfg = await _get_platform_row(db, "WOOCOMMERCE")

    if not cfg.is_enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="WooCommerce entegrasyonu aktif değil.",
        )

    if not (cfg.webhook_secret or "").strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="WooCommerce webhook secret tanımlı değil.",
        )

    signature = request.headers.get("X-WC-Webhook-Signature", "")
    if not verify_woocommerce_webhook_signature(raw_body, signature, cfg.webhook_secret or ""):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Geçersiz WooCommerce webhook imzası.",
        )

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception:
        return {"status": "ignored", "reason": "non-json ping"}

    if not isinstance(payload, dict):
        return {"status": "ignored", "reason": "invalid-json-root"}

    line_items = payload.get("line_items")
    if not isinstance(line_items, list):
        return {"status": "ok", "message": "WooCommerce webhook ping doğrulandı."}

    order_status = str(payload.get("status") or "").lower()
    if order_status not in {"processing", "completed"}:
        return {"status": "ignored", "order_status": order_status}

    raw_order_id = payload.get("id")
    if raw_order_id is not None and str(raw_order_id).strip():
        ext_id = str(raw_order_id).strip()[:128]
        existing_order = (
            await db.execute(
                select(MarketplaceProcessedOrder.id).where(
                    MarketplaceProcessedOrder.platform == "WOOCOMMERCE",
                    MarketplaceProcessedOrder.external_order_id == ext_id,
                )
            )
        ).scalar_one_or_none()
        if existing_order is not None:
            return {"status": "duplicate", "order_id": ext_id}
        try:
            db.add(
                MarketplaceProcessedOrder(
                    platform="WOOCOMMERCE",
                    external_order_id=ext_id,
                )
            )
            await db.flush()
        except IntegrityError:
            await db.rollback()
            return {"status": "duplicate", "order_id": ext_id}

    allowed_branches = [int(b) for b in (cfg.sync_branch_ids or []) if b]
    deducted_ids: list[int] = []
    processed = 0
    succeeded = 0
    for item in line_items:
        if not isinstance(item, dict):
            continue
        sku = str(item.get("sku") or "").strip()
        try:
            remaining_qty = max(1, int(item.get("quantity") or 1))
        except (TypeError, ValueError):
            remaining_qty = 1
        if not sku:
            continue
        processed += 1
        prod_stmt = (
            select(Product)
            .where(
                Product.is_active.is_(True),
                Product.stock_quantity > 0,
                or_(
                    Product.custom_sku == sku,
                    Product.barcode == sku,
                    Product.model_code == sku,
                ),
            )
            .order_by(Product.stock_quantity.desc(), Product.id.asc())
        )
        if allowed_branches:
            prod_stmt = prod_stmt.where(Product.branch_id.in_(allowed_branches))
        candidates = (await db.execute(prod_stmt)).scalars().all()
        deducted_for_item = 0
        for prod in candidates:
            if remaining_qty <= 0:
                break
            take = min(remaining_qty, int(prod.stock_quantity or 0))
            if take <= 0:
                continue
            upd = await db.execute(
                update(Product)
                .where(Product.id == prod.id, Product.stock_quantity >= take)
                .values(stock_quantity=Product.stock_quantity - take)
            )
            if (upd.rowcount or 0) == 1:
                remaining_qty -= take
                deducted_for_item += take
                deducted_ids.append(prod.id)
        if deducted_for_item > 0:
            succeeded += 1

    db.add(
        MarketplaceSyncLog(
            platform="WOOCOMMERCE",
            action="WEBHOOK_ORDER",
            status="SUCCESS",
            items_processed=processed,
            items_succeeded=succeeded,
            items_failed=max(0, processed - succeeded),
            message=f"WooCommerce siparişi #{payload.get('id', '?')} işlendi ({succeeded}/{processed} kalem stoktan düşüldü).",
        )
    )
    await db.commit()

    if deducted_ids:
        await trigger_auto_marketplace_sync(db, deducted_ids)

    return {"status": "ok", "deducted_count": succeeded}
