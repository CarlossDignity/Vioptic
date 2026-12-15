# Created by Vioniqa
from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
import hashlib
import hmac
import ipaddress
import base64
import re
import socket
from typing import Any, Iterable, Optional
from urllib.parse import urlparse

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.enums import MarketplaceSyncStatus, ProductCategory
from app.models.models import MarketplaceIntegration, MarketplaceSyncLog, Product

SUPPORTED_PLATFORMS = ("WOOCOMMERCE", "TRENDYOL")
_SELLER_ID_RE = re.compile(r"^\d{1,20}$")


def _is_forbidden_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    return bool(
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    )


def validate_safe_external_url(raw_url: str, *, require_https: bool = True) -> str:
    cleaned = (raw_url or "").strip().rstrip("/")
    parsed = urlparse(cleaned)
    allowed_schemes = ("https",) if require_https else ("https", "http")
    if parsed.scheme.lower() not in allowed_schemes:
        raise ValueError("Mağaza URL'si yalnızca güvenli HTTPS (https://) protokolü kullanmalıdır.")
    if not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("Geçersiz mağaza URL formatı.")
    host = parsed.hostname.strip().lower().rstrip(".")
    if host in {"localhost", "ip6-localhost"} or host.endswith((".local", ".internal", ".localhost")):
        raise ValueError("Yerel veya iç ağ adreslerine bağlantı izni yoktur.")
    try:
        ip_literal = ipaddress.ip_address(host)
        if _is_forbidden_ip(ip_literal):
            raise ValueError("Özel veya yerel IP adreslerine bağlantı izni yoktur.")
    except ValueError as exc:
        if "bağlantı izni" in str(exc):
            raise
        try:
            infos = socket.getaddrinfo(host, parsed.port or 443, type=socket.SOCK_STREAM)
            for info in infos:
                addr_str = info[4][0]
                resolved_ip = ipaddress.ip_address(addr_str)
                if _is_forbidden_ip(resolved_ip):
                    raise ValueError("Alan adı iç ağ / yerel IP adresine çözümleniyor; güvenlik nedeniyle engellendi.")
        except socket.gaierror:
            pass
    return cleaned


def validate_trendyol_seller_id(raw_seller_id: str) -> str:
    cleaned = (raw_seller_id or "").strip()
    if not _SELLER_ID_RE.match(cleaned):
        raise ValueError("Trendyol Satıcı ID (Seller ID) yalnızca rakamlardan oluşmalıdır.")
    return cleaned

CATEGORY_LABELS_TR = {
    ProductCategory.SUNGLASSES: "Güneş Gözlüğü",
    ProductCategory.OPTICAL_FRAME: "Optik Gözlük",
    ProductCategory.LENS: "Optik Cam",
    ProductCategory.CONTACT_LENS: "Kontakt Lens",
    ProductCategory.ACCESSORY: "Aksesuar",
}


def mask_secret(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    v = value.strip()
    if len(v) <= 6:
        return "*" * len(v)
    return f"{v[:3]}{'*' * (len(v) - 6)}{v[-3:]}"


def compute_marketplace_price(base_price: Decimal, markup_percent: Decimal) -> Decimal:
    multiplier = Decimal("1") + (Decimal(markup_percent or 0) / Decimal("100"))
    raw = Decimal(base_price or 0) * multiplier
    return raw.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


async def ensure_marketplace_configs(db: AsyncSession) -> list[MarketplaceIntegration]:
    existing = (
        await db.execute(select(MarketplaceIntegration).order_by(MarketplaceIntegration.platform))
    ).scalars().all()
    by_plat = {row.platform: row for row in existing}
    created = False
    for plat in SUPPORTED_PLATFORMS:
        if plat not in by_plat:
            row = MarketplaceIntegration(
                platform=plat,
                is_enabled=False,
                auto_sync_on_stock_change=True,
                auto_create_as_draft=True,
                price_markup_percent=Decimal("0.00"),
                sync_branch_ids=[],
            )
            db.add(row)
            by_plat[plat] = row
            created = True
    if created:
        await db.commit()
    return [by_plat[p] for p in SUPPORTED_PLATFORMS]


def is_config_ready(cfg: MarketplaceIntegration) -> bool:
    if cfg.platform == "WOOCOMMERCE":
        return bool((cfg.store_url or "").strip() and (cfg.api_key or "").strip() and (cfg.api_secret or "").strip())
    if cfg.platform == "TRENDYOL":
        return bool((cfg.seller_id or "").strip() and (cfg.api_key or "").strip() and (cfg.api_secret or "").strip())
    return False


def _product_sku(product: Product) -> str:
    return (product.custom_sku or product.barcode or product.model_code).strip()


def _product_barcode(product: Product) -> str:
    return (product.trendyol_barcode or product.gtin or product.barcode or _product_sku(product)).strip()


async def _load_aggregated_catalog(
    db: AsyncSession,
    cfg: MarketplaceIntegration,
    product_ids: Optional[Iterable[int]] = None,
) -> list[dict[str, Any]]:
    allowed_branches = [int(b) for b in (cfg.sync_branch_ids or []) if b]
    target_skus: set[str] | None = None
    if product_ids:
        id_list = [int(pid) for pid in product_ids if pid]
        if id_list:
            seed_rows = (
                await db.execute(select(Product).where(Product.id.in_(id_list)))
            ).scalars().all()
            target_skus = {_product_sku(p) for p in seed_rows}
            if not target_skus:
                return []

    stmt = (
        select(Product)
        .options(selectinload(Product.brand))
        .where(Product.is_active.is_(True))
        .order_by(Product.id.asc())
    )
    if allowed_branches:
        stmt = stmt.where(Product.branch_id.in_(allowed_branches))

    rows = (await db.execute(stmt)).scalars().all()

    grouped: dict[str, dict[str, Any]] = {}
    for prod in rows:
        sku = _product_sku(prod)
        if target_skus is not None and sku not in target_skus:
            continue
        if sku not in grouped:
            brand_name = prod.brand.name if prod.brand else ""
            title = (prod.name or f"{brand_name} {prod.model_code}").strip()
            cat_label = CATEGORY_LABELS_TR.get(prod.category, "Güneş Gözlüğü")
            mp_price = compute_marketplace_price(prod.sale_price, cfg.price_markup_percent)
            grouped[sku] = {
                "sku": sku,
                "barcode": _product_barcode(prod),
                "title": title,
                "brand_name": brand_name,
                "category_label": cat_label,
                "model_code": prod.model_code,
                "color_code": prod.color_code or "",
                "ekartman": prod.ekartman or "",
                "gender": prod.gender or "",
                "base_price": float(prod.sale_price or 0),
                "marketplace_price": float(mp_price),
                "stock_quantity": max(0, int(prod.stock_quantity or 0)),
                "image_urls": list(prod.image_urls or []),
                "woocommerce_product_id": prod.woocommerce_product_id,
                "product_objects": [prod],
            }
        else:
            grouped[sku]["stock_quantity"] += max(0, int(prod.stock_quantity or 0))
            grouped[sku]["product_objects"].append(prod)
            if not grouped[sku]["woocommerce_product_id"] and prod.woocommerce_product_id:
                grouped[sku]["woocommerce_product_id"] = prod.woocommerce_product_id

    return list(grouped.values())


def _build_woocommerce_payload(item: dict[str, Any], draft_without_image: bool) -> dict[str, Any]:
    has_images = len(item["image_urls"]) > 0
    status_val = "draft" if (draft_without_image and not has_images) else "publish"
    attributes = []
    if item["brand_name"]:
        attributes.append({"name": "Marka", "visible": True, "options": [item["brand_name"]]})
    if item["gender"]:
        attributes.append({"name": "Cinsiyet", "visible": True, "options": [item["gender"]]})
    if item["color_code"]:
        attributes.append({"name": "Renk Kodu", "visible": True, "options": [item["color_code"]]})
    if item["ekartman"]:
        attributes.append({"name": "Ekartman", "visible": True, "options": [item["ekartman"]]})

    payload: dict[str, Any] = {
        "name": item["title"],
        "type": "simple",
        "sku": item["sku"],
        "regular_price": f"{item['marketplace_price']:.2f}",
        "manage_stock": True,
        "stock_quantity": item["stock_quantity"],
        "stock_status": "instock" if item["stock_quantity"] > 0 else "outofstock",
        "status": status_val,
        "attributes": attributes,
    }
    if has_images:
        payload["images"] = [{"src": url} for url in item["image_urls"]]
    return payload


def _build_trendyol_inventory_item(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "barcode": item["barcode"],
        "quantity": item["stock_quantity"],
        "salePrice": round(item["marketplace_price"], 2),
        "listPrice": round(item["marketplace_price"], 2),
    }


async def test_marketplace_connection(
    db: AsyncSession,
    cfg: MarketplaceIntegration,
) -> tuple[bool, str, dict[str, Any]]:
    now = datetime.now(timezone.utc)
    if not is_config_ready(cfg):
        msg = "API bilgileri eksik. Lütfen gerekli alanları doldurup kaydedin."
        cfg.last_test_at = now
        cfg.last_error = msg
        db.add(
            MarketplaceSyncLog(
                platform=cfg.platform,
                action="TEST_CONNECTION",
                status="ERROR",
                message=msg,
            )
        )
        await db.commit()
        return False, msg, {}

    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=False) as client:
            if cfg.platform == "WOOCOMMERCE":
                base_url = validate_safe_external_url(cfg.store_url or "", require_https=True)
                resp = await client.get(
                    f"{base_url}/wp-json/wc/v3/system_status",
                    auth=(cfg.api_key or "", cfg.api_secret or ""),
                )
                if resp.status_code == 200:
                    data = resp.json()
                    env = data.get("environment", {})
                    msg = f"WooCommerce bağlantısı başarılı (v{env.get('version', '?')})."
                    cfg.last_test_at = now
                    cfg.last_error = None
                    db.add(
                        MarketplaceSyncLog(
                            platform=cfg.platform,
                            action="TEST_CONNECTION",
                            status="SUCCESS",
                            message=msg,
                            details={"wc_version": env.get("version"), "site_url": base_url},
                        )
                    )
                    await db.commit()
                    return True, msg, {"wc_version": env.get("version")}
                msg = f"WooCommerce HTTP {resp.status_code}: {resp.text[:180]}"
            else:
                seller_id = validate_trendyol_seller_id(cfg.seller_id or "")
                resp = await client.get(
                    f"https://api.trendyol.com/sapigw/suppliers/{seller_id}/products?size=1",
                    auth=(cfg.api_key or "", cfg.api_secret or ""),
                    headers={"User-Agent": f"{seller_id} - SelfIntegration"},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    total = data.get("totalElements", 0)
                    msg = f"Trendyol bağlantısı başarılı ({total} kayıtlı ürün)."
                    cfg.last_test_at = now
                    cfg.last_error = None
                    db.add(
                        MarketplaceSyncLog(
                            platform=cfg.platform,
                            action="TEST_CONNECTION",
                            status="SUCCESS",
                            message=msg,
                            details={"total_products": total, "seller_id": seller_id},
                        )
                    )
                    await db.commit()
                    return True, msg, {"total_products": total}
                msg = f"Trendyol HTTP {resp.status_code}: {resp.text[:180]}"
    except Exception as exc:
        msg = f"Bağlantı hatası: {exc}"

    cfg.last_test_at = now
    cfg.last_error = msg
    db.add(
        MarketplaceSyncLog(
            platform=cfg.platform,
            action="TEST_CONNECTION",
            status="ERROR",
            message=msg,
        )
    )
    await db.commit()
    return False, msg, {}


async def sync_marketplace_catalog(
    db: AsyncSession,
    cfg: MarketplaceIntegration,
    *,
    dry_run: bool = False,
    product_ids: Optional[Iterable[int]] = None,
    action_label: str = "SYNC_ALL",
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    items = await _load_aggregated_catalog(db, cfg, product_ids=product_ids)

    if dry_run:
        preview = []
        for item in items[:50]:
            payload = (
                _build_woocommerce_payload(item, cfg.auto_create_as_draft)
                if cfg.platform == "WOOCOMMERCE"
                else _build_trendyol_inventory_item(item)
            )
            preview.append(
                {
                    "sku": item["sku"],
                    "barcode": item["barcode"],
                    "title": item["title"],
                    "stock_quantity": item["stock_quantity"],
                    "base_price": item["base_price"],
                    "marketplace_price": item["marketplace_price"],
                    "payload": payload,
                }
            )
        msg = f"Önizleme hazır: {len(items)} ürün {cfg.platform} için gönderime uygun."
        db.add(
            MarketplaceSyncLog(
                platform=cfg.platform,
                action=action_label,
                status="DRY_RUN",
                items_processed=len(items),
                items_succeeded=len(items),
                items_failed=0,
                message=msg,
            )
        )
        await db.commit()
        return {
            "platform": cfg.platform,
            "dry_run": True,
            "status": "DRY_RUN",
            "items_processed": len(items),
            "items_succeeded": len(items),
            "items_failed": 0,
            "message": msg,
            "preview": preview,
        }

    if not is_config_ready(cfg):
        msg = f"{cfg.platform} API bilgileri girilmeden canlı senkronizasyon yapılamaz."
        cfg.last_error = msg
        db.add(
            MarketplaceSyncLog(
                platform=cfg.platform,
                action=action_label,
                status="ERROR",
                items_processed=len(items),
                items_succeeded=0,
                items_failed=len(items),
                message=msg,
            )
        )
        await db.commit()
        return {
            "platform": cfg.platform,
            "dry_run": False,
            "status": "ERROR",
            "items_processed": len(items),
            "items_succeeded": 0,
            "items_failed": len(items),
            "message": msg,
            "preview": [],
        }

    if not items:
        msg = "Senkronize edilecek aktif ürün bulunamadı."
        return {
            "platform": cfg.platform,
            "dry_run": False,
            "status": "SUCCESS",
            "items_processed": 0,
            "items_succeeded": 0,
            "items_failed": 0,
            "message": msg,
            "preview": [],
        }

    succeeded = 0
    failed = 0
    error_messages: list[str] = []

    try:
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=False) as client:
            if cfg.platform == "WOOCOMMERCE":
                base_url = validate_safe_external_url(cfg.store_url or "", require_https=True)
                auth = (cfg.api_key or "", cfg.api_secret or "")

                create_batch: list[dict[str, Any]] = []
                update_batch: list[dict[str, Any]] = []
                sku_to_item = {i["sku"]: i for i in items}

                for item in items:
                    payload = _build_woocommerce_payload(item, cfg.auto_create_as_draft)
                    wc_id = item.get("woocommerce_product_id")
                    if not wc_id:
                        lookup = await client.get(
                            f"{base_url}/wp-json/wc/v3/products",
                            params={"sku": item["sku"]},
                            auth=auth,
                        )
                        if lookup.status_code == 200:
                            found = lookup.json()
                            if isinstance(found, list) and found:
                                wc_id = str(found[0].get("id"))
                    if wc_id:
                        payload["id"] = int(wc_id)
                        update_batch.append(payload)
                    else:
                        create_batch.append(payload)

                for i in range(0, max(len(create_batch), len(update_batch), 1), 50):
                    c_chunk = create_batch[i : i + 50]
                    u_chunk = update_batch[i : i + 50]
                    if not c_chunk and not u_chunk:
                        continue
                    resp = await client.post(
                        f"{base_url}/wp-json/wc/v3/products/batch",
                        json={"create": c_chunk, "update": u_chunk},
                        auth=auth,
                    )
                    if resp.status_code in (200, 201):
                        data = resp.json()
                        for res_item in (data.get("create") or []) + (data.get("update") or []):
                            sku = res_item.get("sku")
                            if res_item.get("error"):
                                failed += 1
                                error_messages.append(f"{sku}: {res_item['error'].get('message')}")
                            else:
                                succeeded += 1
                                target = sku_to_item.get(sku)
                                if target:
                                    for p_obj in target["product_objects"]:
                                        p_obj.woocommerce_product_id = str(res_item.get("id"))
                                        p_obj.woocommerce_sync_status = MarketplaceSyncStatus.SYNCED
                                        p_obj.woocommerce_last_synced_at = now
                    else:
                        chunk_len = len(c_chunk) + len(u_chunk)
                        failed += chunk_len
                        error_messages.append(f"HTTP {resp.status_code}: {resp.text[:160]}")
            else:
                seller_id = validate_trendyol_seller_id(cfg.seller_id or "")
                auth = (cfg.api_key or "", cfg.api_secret or "")
                headers = {"User-Agent": f"{seller_id} - SelfIntegration"}
                ty_items = [_build_trendyol_inventory_item(item) for item in items]

                for idx in range(0, len(ty_items), 1000):
                    chunk = ty_items[idx : idx + 1000]
                    chunk_sources = items[idx : idx + 1000]
                    resp = await client.post(
                        f"https://api.trendyol.com/integration/inventory/sellers/{seller_id}/products/price-and-inventory",
                        json={"items": chunk},
                        auth=auth,
                        headers=headers,
                    )
                    if resp.status_code in (200, 201):
                        succeeded += len(chunk)
                        for src in chunk_sources:
                            for p_obj in src["product_objects"]:
                                p_obj.trendyol_sync_status = MarketplaceSyncStatus.SYNCED
                                p_obj.trendyol_last_synced_at = now
                    else:
                        failed += len(chunk)
                        error_messages.append(f"HTTP {resp.status_code}: {resp.text[:160]}")
    except Exception as exc:
        failed = len(items) - succeeded
        error_messages.append(str(exc))

    status_str = "SUCCESS" if failed == 0 else "ERROR"
    msg = (
        f"{succeeded}/{len(items)} ürün {cfg.platform} ile senkronize edildi."
        if failed == 0
        else f"{succeeded} başarılı, {failed} hatalı. {' | '.join(error_messages[:3])}"
    )
    cfg.last_sync_at = now
    cfg.last_error = None if failed == 0 else msg
    db.add(
        MarketplaceSyncLog(
            platform=cfg.platform,
            action=action_label,
            status=status_str,
            items_processed=len(items),
            items_succeeded=succeeded,
            items_failed=failed,
            message=msg,
            details={"errors": error_messages[:10]} if error_messages else None,
        )
    )
    await db.commit()
    return {
        "platform": cfg.platform,
        "dry_run": False,
        "status": status_str,
        "items_processed": len(items),
        "items_succeeded": succeeded,
        "items_failed": failed,
        "message": msg,
        "preview": [],
    }


async def trigger_auto_marketplace_sync(db: AsyncSession, product_ids: Iterable[int]) -> None:
    id_list = [int(pid) for pid in product_ids if pid]
    if not id_list:
        return
    try:
        configs = (
            await db.execute(
                select(MarketplaceIntegration).where(
                    MarketplaceIntegration.is_enabled.is_(True),
                    MarketplaceIntegration.auto_sync_on_stock_change.is_(True),
                )
            )
        ).scalars().all()
        for cfg in configs:
            if is_config_ready(cfg):
                await sync_marketplace_catalog(
                    db,
                    cfg,
                    dry_run=False,
                    product_ids=id_list,
                    action_label="AUTO_STOCK_SYNC",
                )
    except Exception:
        return


def verify_woocommerce_webhook_signature(raw_body: bytes, signature_header: str, secret: str) -> bool:
    if not secret or not signature_header:
        return False
    digest = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).digest()
    expected = base64.b64encode(digest).decode("utf-8")
    return hmac.compare_digest(expected, signature_header.strip())
