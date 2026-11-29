# Created by Vioniqa
import json
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import or_, select

from app.core.deps import AdminUser, DBSession
from app.models.models import MarketplaceIntegration, MarketplaceSyncLog, Product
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
    _admin: AdminUser,
    db: DBSession,
) -> MarketplaceConfigRead:
    cfg = await _get_platform_row(db, platform)

    if payload.is_enabled is not None:
        cfg.is_enabled = payload.is_enabled
    if payload.auto_sync_on_stock_change is not None:
        cfg.auto_sync_on_stock_change = payload.auto_sync_on_stock_change
    if payload.auto_create_as_draft is not None:
        cfg.auto_create_as_draft = payload.auto_create_as_draft
    if payload.store_url is not None:
        cfg.store_url = payload.store_url.strip().rstrip("/") or None
    if payload.seller_id is not None:
        cfg.seller_id = payload.seller_id.strip() or None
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

    line_items = payload.get("line_items")
    if not isinstance(line_items, list):
        return {"status": "ok", "message": "WooCommerce webhook ping doğrulandı."}

    order_status = str(payload.get("status") or "").lower()
    if order_status not in {"processing", "completed"}:
        return {"status": "ignored", "order_status": order_status}

    deducted_ids: list[int] = []
    processed = 0
    succeeded = 0
    for item in line_items:
        sku = str(item.get("sku") or "").strip()
        qty = max(1, int(item.get("quantity") or 1))
        if not sku:
            continue
        processed += 1
        prod = (
            await db.execute(
                select(Product)
                .where(
                    Product.is_active.is_(True),
                    or_(
                        Product.custom_sku == sku,
                        Product.barcode == sku,
                        Product.model_code == sku,
                    ),
                )
                .order_by(Product.stock_quantity.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if prod and prod.stock_quantity > 0:
            prod.stock_quantity = max(0, prod.stock_quantity - qty)
            deducted_ids.append(prod.id)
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
