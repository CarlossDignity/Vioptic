# Created by Vioniqa
from decimal import Decimal
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select, update
from sqlalchemy.orm import selectinload

from app.core.audit import model_to_dict, record_audit_log
from app.core.config import settings
from app.core.deps import AdminUser, DBSession, require_any_permission, require_permission
from app.models.enums import AuditAction, BarcodeType
from app.models.models import Brand, Product, PurchaseInvoiceItem, SalesFormItem, Supplier, User
from app.schemas.product import (
    BarcodeLabelResponse,
    PriceOverrideRequest,
    ProductBulkCreateRequest,
    ProductCreate,
    ProductRead,
    ProductUpdate,
)
from app.services.barcode import generate_barcode, generate_optical_label_zpl
from app.services.pricing import calculate_suggested_sale_price, round_money

ProductViewer = Annotated[
    User,
    Depends(require_any_permission(("products", "view"), ("pos", "view"))),
]
ProductEditor = Annotated[User, Depends(require_permission("products", "edit"))]

router = APIRouter(prefix="/products", tags=["Products & Barcodes"])

def _to_read(product: Product) -> ProductRead:
    return ProductRead(
        id=product.id,
        branch_id=product.branch_id,
        branch_name=product.branch.name if product.branch else f"Şube {product.branch_id}",
        barcode=product.barcode,
        barcode_type=product.barcode_type,
        custom_sku=product.custom_sku,
        brand_id=product.brand_id,
        brand_name=product.brand.name if product.brand else None,
        brand_short_code=product.brand.short_code if product.brand else None,
        supplier_id=product.supplier_id,
        supplier_name=product.supplier.name if product.supplier else None,
        category=product.category,
        name=product.name,
        model_code=product.model_code,
        color_code=product.color_code,
        ekartman=product.ekartman,
        net_cost_price=product.net_cost_price,
        vat_rate=product.vat_rate,
        sale_price=product.sale_price,
        stock_quantity=product.stock_quantity,
        is_manual_price=product.is_manual_price,
        is_active=product.is_active,
        gtin=product.gtin,
        gender=product.gender,
        woocommerce_sync_status=product.woocommerce_sync_status,
        trendyol_sync_status=product.trendyol_sync_status,
        created_at=product.created_at,
        updated_at=product.updated_at,
    )

async def _ensure_unique_barcode(
    db: DBSession,
    requested: Optional[str],
    barcode_type: BarcodeType,
    brand_short_code: str,
) -> str:
    if requested:
        code = requested.strip()
        exists = (await db.execute(select(Product.id).where(Product.barcode == code))).scalar_one_or_none()
        if exists is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Barkod '{code}' başka bir üründe zaten kayıtlı.",
            )
        return code

    for _ in range(25):
        candidate = generate_barcode(barcode_type, brand_short_code)
        exists = (await db.execute(select(Product.id).where(Product.barcode == candidate))).scalar_one_or_none()
        if exists is None:
            return candidate
    raise HTTPException(status_code=500, detail="Benzersiz barkod üretilemedi.")

async def _create_single_product(
    db: DBSession,
    payload: ProductCreate,
    user,
) -> Product:
    brand = (await db.execute(select(Brand).where(Brand.id == payload.brand_id))).scalar_one_or_none()
    if brand is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Seçilen marka bulunamadı.")

    if payload.supplier_id is not None:
        sup = (await db.execute(select(Supplier).where(Supplier.id == payload.supplier_id))).scalar_one_or_none()
        if sup is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Seçilen tedarikçi bulunamadı.")

    if payload.custom_sku:
        clean_sku = payload.custom_sku.strip()
        dup_sku = (
            await db.execute(
                select(Product.id).where(
                    Product.branch_id == user.branch_id,
                    Product.custom_sku == clean_sku,
                )
            )
        ).scalars().first()
        if dup_sku is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"İç ürün kodu (SKU) '{clean_sku}' bu şubede zaten mevcut.",
            )

    barcode = await _ensure_unique_barcode(db, payload.barcode, payload.barcode_type, brand.short_code)

    if payload.sale_price is not None:
        sale_price = round_money(payload.sale_price)
        is_manual = payload.is_manual_price or (
            sale_price
            != calculate_suggested_sale_price(
                payload.net_cost_price,
                brand.profit_margin_percent,
                brand.rounding_rule,
            )
        )
    else:
        sale_price = calculate_suggested_sale_price(
            payload.net_cost_price,
            brand.profit_margin_percent,
            brand.rounding_rule,
        )
        is_manual = False

    display_name = payload.name or " ".join(
        part
        for part in [brand.name, payload.model_code.strip(), payload.color_code, payload.ekartman]
        if part
    )

    product = Product(
        branch_id=user.branch_id,
        barcode=barcode,
        barcode_type=payload.barcode_type,
        custom_sku=payload.custom_sku.strip() if payload.custom_sku else None,
        brand_id=brand.id,
        supplier_id=payload.supplier_id,
        category=payload.category,
        name=display_name,
        model_code=payload.model_code.strip().upper(),
        color_code=payload.color_code.strip() if payload.color_code else None,
        ekartman=payload.ekartman.strip() if payload.ekartman else None,
        net_cost_price=round_money(payload.net_cost_price),
        vat_rate=round_money(payload.vat_rate),
        sale_price=sale_price,
        stock_quantity=payload.stock_quantity,
        is_manual_price=is_manual,
        gtin=payload.gtin,
        gender=payload.gender,
        frame_material=payload.frame_material,
        frame_shape=payload.frame_shape,
        lens_color=payload.lens_color,
        lens_feature=payload.lens_feature,
        description=payload.description,
        image_urls=payload.image_urls,
        marketplace_attributes=payload.marketplace_attributes,
    )
    db.add(product)
    await db.flush()

    await record_audit_log(
        db,
        action=AuditAction.PRODUCT_CREATE,
        entity_type="Product",
        entity_id=product.id,
        user=user,
        new_values=model_to_dict(product),
        description=f"Manuel ürün eklendi: {brand.short_code} {product.model_code} (Barkod: {product.barcode})",
    )
    return product

@router.get("", response_model=list[ProductRead])
async def list_products(
    user: ProductViewer,
    db: DBSession,
    search: Optional[str] = Query(default=None, description="Barkod, SKU, model veya ürün adı ara"),
    brand_id: Optional[int] = Query(default=None),
    in_stock_only: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=1000),
) -> list[ProductRead]:
    stmt = (
        select(Product)
        .options(
            selectinload(Product.brand),
            selectinload(Product.supplier),
            selectinload(Product.branch),
        )
        .where(Product.is_active.is_(True), Product.branch_id == user.branch_id)
    )
    if brand_id is not None:
        stmt = stmt.where(Product.brand_id == brand_id)
    if in_stock_only:
        stmt = stmt.where(Product.stock_quantity > 0)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Product.barcode.ilike(term),
                Product.custom_sku.ilike(term),
                Product.model_code.ilike(term),
                Product.name.ilike(term),
            )
        )
    stmt = stmt.order_by(Product.id.desc()).limit(limit)
    products = (await db.execute(stmt)).scalars().all()
    return [_to_read(p) for p in products]

@router.get("/by-barcode/{barcode}", response_model=ProductRead)
async def get_product_by_barcode(
    barcode: str,
    user: ProductViewer,
    db: DBSession,
) -> ProductRead:
    code = barcode.strip()
    stmt = (
        select(Product)
        .options(
            selectinload(Product.brand),
            selectinload(Product.supplier),
            selectinload(Product.branch),
        )
        .where(
            Product.branch_id == user.branch_id,
            or_(Product.barcode == code, Product.custom_sku == code),
        )
        .order_by(Product.id.asc())
    )
    product = (await db.execute(stmt)).scalars().first()
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"'{code}' barkodu şubenizde bulunamadı.",
        )
    return _to_read(product)

@router.post("", response_model=ProductRead, status_code=status.HTTP_201_CREATED)
async def create_product(
    payload: ProductCreate,
    user: ProductEditor,
    db: DBSession,
) -> ProductRead:
    product = await _create_single_product(db, payload, user)
    await db.commit()
    refreshed = (
        await db.execute(
            select(Product)
            .options(
                selectinload(Product.brand),
                selectinload(Product.supplier),
                selectinload(Product.branch),
            )
            .where(Product.id == product.id)
        )
    ).scalar_one()
    return _to_read(refreshed)

@router.post("/bulk", response_model=list[ProductRead], status_code=status.HTTP_201_CREATED)
async def bulk_create_products(
    payload: ProductBulkCreateRequest,
    user: ProductEditor,
    db: DBSession,
) -> list[ProductRead]:
    created_ids: list[int] = []
    for item in payload.items:
        prod = await _create_single_product(db, item, user)
        created_ids.append(prod.id)
    await db.commit()

    refreshed = (
        await db.execute(
            select(Product)
            .options(
                selectinload(Product.brand),
                selectinload(Product.supplier),
                selectinload(Product.branch),
            )
            .where(Product.id.in_(created_ids))
            .order_by(Product.id.asc())
        )
    ).scalars().all()
    return [_to_read(p) for p in refreshed]

@router.put("/{product_id}", response_model=ProductRead)
async def update_product(
    product_id: int,
    payload: ProductUpdate,
    user: ProductEditor,
    db: DBSession,
) -> ProductRead:
    product = (
        await db.execute(
            select(Product)
            .options(
                selectinload(Product.brand),
                selectinload(Product.supplier),
                selectinload(Product.branch),
            )
            .where(Product.id == product_id)
        )
    ).scalar_one_or_none()
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ürün bulunamadı.")
    if product.branch_id != user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca kendi şubenizdeki ürünler üzerinde işlem yapabilirsiniz.",
        )

    old_snapshot = model_to_dict(product)
    update_data = payload.model_dump(exclude_unset=True)
    non_null_fields = {
        "brand_id",
        "category",
        "model_code",
        "net_cost_price",
        "vat_rate",
        "sale_price",
        "stock_quantity",
        "is_manual_price",
        "is_active",
    }
    for nf in non_null_fields:
        if nf in update_data and update_data[nf] is None:
            update_data.pop(nf)

    if "brand_id" in update_data:
        b_ok = (await db.execute(select(Brand.id).where(Brand.id == update_data["brand_id"]))).scalar_one_or_none()
        if b_ok is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Seçilen marka bulunamadı.")
    if "supplier_id" in update_data and update_data["supplier_id"] is not None:
        s_ok = (await db.execute(select(Supplier.id).where(Supplier.id == update_data["supplier_id"]))).scalar_one_or_none()
        if s_ok is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Seçilen tedarikçi bulunamadı.")
    if "custom_sku" in update_data:
        clean_sku = update_data["custom_sku"].strip() if isinstance(update_data["custom_sku"], str) else None
        update_data["custom_sku"] = clean_sku or None
        if update_data["custom_sku"]:
            dup_sku = (
                await db.execute(
                    select(Product.id).where(
                        Product.branch_id == product.branch_id,
                        Product.custom_sku == update_data["custom_sku"],
                        Product.id != product.id,
                    )
                )
            ).scalars().first()
            if dup_sku is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"İç ürün kodu (SKU) '{update_data['custom_sku']}' bu şubede zaten mevcut.",
                )
    if "model_code" in update_data:
        update_data["model_code"] = str(update_data["model_code"]).strip().upper()

    price_changed = (
        "sale_price" in update_data
        and update_data["sale_price"] is not None
        and Decimal(update_data["sale_price"]) != product.sale_price
    )

    for field, val in update_data.items():
        setattr(product, field, val)

    if price_changed and "is_manual_price" not in update_data:
        product.is_manual_price = True

    action = AuditAction.PRICE_OVERRIDE if price_changed else AuditAction.PRODUCT_UPDATE
    await record_audit_log(
        db,
        action=action,
        entity_type="Product",
        entity_id=product.id,
        user=user,
        old_values=old_snapshot,
        new_values=model_to_dict(product),
        description=f"Ürün güncellendi: {product.barcode} ({product.model_code})",
    )
    await db.commit()

    refreshed = (
        await db.execute(
            select(Product)
            .options(
                selectinload(Product.brand),
                selectinload(Product.supplier),
                selectinload(Product.branch),
            )
            .where(Product.id == product.id)
        )
    ).scalar_one()
    return _to_read(refreshed)

@router.post("/{product_id}/price-override", response_model=ProductRead)
async def override_product_price(
    product_id: int,
    payload: PriceOverrideRequest,
    user: ProductEditor,
    db: DBSession,
) -> ProductRead:
    product = (
        await db.execute(
            select(Product)
            .options(
                selectinload(Product.brand),
                selectinload(Product.supplier),
                selectinload(Product.branch),
            )
            .where(Product.id == product_id)
        )
    ).scalar_one_or_none()
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ürün bulunamadı.")
    if product.branch_id != user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca kendi şubenizdeki ürünlerin fiyatını güncelleyebilirsiniz.",
        )

    old_snapshot = {
        "sale_price": product.sale_price,
        "is_manual_price": product.is_manual_price,
    }
    product.sale_price = round_money(payload.sale_price)
    product.is_manual_price = True

    await record_audit_log(
        db,
        action=AuditAction.PRICE_OVERRIDE,
        entity_type="Product",
        entity_id=product.id,
        user=user,
        old_values=old_snapshot,
        new_values={
            "sale_price": product.sale_price,
            "is_manual_price": product.is_manual_price,
            "reason": payload.reason,
        },
        description=(
            f"Manuel fiyat ezme: {product.model_code} -> {product.sale_price} TL"
            + (f" ({payload.reason})" if payload.reason else "")
        ),
    )
    await db.commit()
    refreshed = (
        await db.execute(
            select(Product)
            .options(
                selectinload(Product.brand),
                selectinload(Product.supplier),
                selectinload(Product.branch),
            )
            .where(Product.id == product.id)
        )
    ).scalar_one()
    return _to_read(refreshed)

@router.get("/{product_id}/label", response_model=BarcodeLabelResponse)
async def get_product_barcode_label(
    product_id: int,
    user: ProductViewer,
    db: DBSession,
    label_size: str = Query(default="70x10", pattern="^(70x10|80x12)$"),
) -> BarcodeLabelResponse:
    product = (
        await db.execute(
            select(Product)
            .options(selectinload(Product.brand))
            .where(Product.id == product_id)
        )
    ).scalar_one_or_none()
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ürün bulunamadı.")
    if product.branch_id != user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca kendi şubenizdeki ürünler için etiket alabilirsiniz.",
        )

    zpl = generate_optical_label_zpl(
        barcode=product.barcode,
        barcode_type=product.barcode_type,
        brand_code=product.brand.short_code,
        model_code=product.model_code,
        color_code=product.color_code,
        ekartman=product.ekartman,
        sale_price=product.sale_price,
        label_size=label_size,
    )
    return BarcodeLabelResponse(
        product_id=product.id,
        store_name=settings.STORE_NAME,
        brand_code=product.brand.short_code,
        brand_name=product.brand.name,
        model_code=product.model_code,
        color_code=product.color_code,
        ekartman=product.ekartman,
        barcode=product.barcode,
        barcode_type=product.barcode_type,
        sale_price=product.sale_price,
        label_size=label_size,
        zpl=zpl,
    )

@router.delete("/{product_id}")
async def delete_product(
    product_id: int,
    admin: AdminUser,
    db: DBSession,
) -> dict[str, str]:
    product = (await db.execute(select(Product).where(Product.id == product_id))).scalar_one_or_none()
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ürün bulunamadı.")

    sale_ref = (
        await db.execute(select(SalesFormItem.id).where(SalesFormItem.product_id == product_id))
    ).first()
    if sale_ref is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu ürüne ait satış kaydı bulunduğu için tekil silinemez.",
        )

    await db.execute(
        update(PurchaseInvoiceItem)
        .where(PurchaseInvoiceItem.product_id == product_id)
        .values(product_id=None)
    )
    barcode = product.barcode
    model_code = product.model_code
    await db.delete(product)
    await record_audit_log(
        db,
        action=AuditAction.PRODUCT_UPDATE,
        entity_type="Product",
        entity_id=product_id,
        user=admin,
        old_values={"barcode": barcode, "model_code": model_code},
        description=f"Stok ürünü silindi (ADMIN): {model_code} ({barcode})",
    )
    await db.commit()
    return {"message": f"{model_code} ({barcode}) stoktan silindi."}
