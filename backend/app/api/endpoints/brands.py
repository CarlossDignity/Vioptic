# Created by Vioniqa
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import selectinload

from app.core.audit import model_to_dict, record_audit_log
from app.core.deps import (
    AdminUser,
    DBSession,
    StaffOrAdminUser,
    require_permission,
    resolve_user_allowed_branch_ids,
)
from app.models.enums import AuditAction, UserRole
from app.models.models import Brand, Product, PurchaseInvoiceItem, SupplierBrand, User
from app.schemas.brand import BrandCreate, BrandRead, BrandUpdate
from app.services.pricing import calculate_suggested_sale_price

BrandManager = Annotated[User, Depends(require_permission("suppliers_brands", "manage"))]
BrandEditor = Annotated[User, Depends(require_permission("suppliers_brands", "edit"))]

router = APIRouter(prefix="/brands", tags=["Brands"])

def _to_read(brand: Brand) -> BrandRead:
    return BrandRead(
        id=brand.id,
        name=brand.name,
        short_code=brand.short_code,
        profit_margin_percent=brand.profit_margin_percent,
        rounding_rule=brand.rounding_rule,
        aliases=brand.aliases,
        is_active=brand.is_active,
        supplier_ids=[link.supplier_id for link in brand.supplier_links],
        created_at=brand.created_at,
    )

@router.get("", response_model=list[BrandRead])
async def list_brands(
    _user: StaffOrAdminUser,
    db: DBSession,
) -> list[BrandRead]:
    stmt = (
        select(Brand)
        .options(selectinload(Brand.supplier_links))
        .order_by(Brand.name.asc())
    )
    brands = (await db.execute(stmt)).scalars().all()
    return [_to_read(b) for b in brands]

@router.post("", response_model=BrandRead, status_code=status.HTTP_201_CREATED)
async def create_brand(
    payload: BrandCreate,
    admin: BrandManager,
    db: DBSession,
) -> BrandRead:
    code = payload.short_code.strip().upper()
    name = payload.name.strip()
    existing = await db.execute(
        select(Brand).where(or_(Brand.name == name, Brand.short_code == code))
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu marka adı veya kısa kod zaten kayıtlı.",
        )

    aliases = payload.aliases or list({name.upper(), code})
    brand = Brand(
        name=name,
        short_code=code,
        profit_margin_percent=payload.profit_margin_percent,
        rounding_rule=payload.rounding_rule,
        aliases=aliases,
    )
    db.add(brand)
    await db.flush()

    await record_audit_log(
        db,
        action=AuditAction.BRAND_RULE_UPDATE,
        entity_type="Brand",
        entity_id=brand.id,
        user=admin,
        new_values=model_to_dict(brand),
        description=f"Yeni marka kuralı oluşturuldu: {brand.name} [{brand.short_code}] %{brand.profit_margin_percent}",
    )
    await db.commit()

    refreshed = (
        await db.execute(
            select(Brand)
            .options(selectinload(Brand.supplier_links))
            .where(Brand.id == brand.id)
        )
    ).scalar_one()
    return _to_read(refreshed)

@router.put("/{brand_id}", response_model=BrandRead)
async def update_brand(
    brand_id: int,
    payload: BrandUpdate,
    admin: BrandEditor,
    db: DBSession,
) -> BrandRead:
    brand = (
        await db.execute(
            select(Brand)
            .options(selectinload(Brand.supplier_links))
            .where(Brand.id == brand_id)
        )
    ).scalar_one_or_none()
    if brand is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Marka bulunamadı.")

    old_snapshot = model_to_dict(brand)
    update_data = payload.model_dump(exclude_unset=True, exclude={"recalculate_product_prices"})
    non_null_fields = {"name", "short_code", "profit_margin_percent", "rounding_rule", "is_active"}
    for f in non_null_fields:
        if f in update_data and update_data[f] is None:
            update_data.pop(f)
    if "name" in update_data:
        update_data["name"] = update_data["name"].strip()
    if "short_code" in update_data:
        update_data["short_code"] = update_data["short_code"].strip().upper()
    if "name" in update_data or "short_code" in update_data:
        checks = []
        if "name" in update_data:
            checks.append(Brand.name == update_data["name"])
        if "short_code" in update_data:
            checks.append(Brand.short_code == update_data["short_code"])
        dup = (
            await db.execute(select(Brand.id).where(Brand.id != brand_id, or_(*checks)))
        ).scalars().first()
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Bu marka adı veya kısa kod başka bir markada zaten kayıtlı.",
            )
    for field, val in update_data.items():
        setattr(brand, field, val)

    recalculated = 0
    if payload.recalculate_product_prices:
        prod_stmt = select(Product).where(
            Product.brand_id == brand.id,
            Product.is_manual_price.is_(False),
        )
        if admin.role != UserRole.ADMIN:
            allowed_branches = resolve_user_allowed_branch_ids(admin)
            prod_stmt = prod_stmt.where(Product.branch_id.in_(allowed_branches))
        products = (await db.execute(prod_stmt)).scalars().all()
        for prod in products:
            prod.sale_price = calculate_suggested_sale_price(
                prod.net_cost_price,
                brand.profit_margin_percent,
                brand.rounding_rule,
            )
            recalculated += 1

    await record_audit_log(
        db,
        action=AuditAction.BRAND_RULE_UPDATE,
        entity_type="Brand",
        entity_id=brand.id,
        user=admin,
        old_values=old_snapshot,
        new_values=model_to_dict(brand),
        description=(
            f"Marka kuralı güncellendi: {brand.name} [{brand.short_code}] "
            f"%{brand.profit_margin_percent}"
            + (f" ({recalculated} ürün fiyatı yeniden hesaplandı)" if recalculated else "")
        ),
    )
    await db.commit()
    refreshed = (
        await db.execute(
            select(Brand)
            .options(selectinload(Brand.supplier_links))
            .where(Brand.id == brand.id)
        )
    ).scalar_one()
    return _to_read(refreshed)

@router.delete("/{brand_id}")
async def delete_brand(
    brand_id: int,
    admin: AdminUser,
    db: DBSession,
) -> dict[str, str]:
    brand = (await db.execute(select(Brand).where(Brand.id == brand_id))).scalar_one_or_none()
    if brand is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Marka bulunamadı.")

    prod_ref = (await db.execute(select(Product.id).where(Product.brand_id == brand_id))).first()
    if prod_ref is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu markaya bağlı stok ürünleri bulunduğu için silinemez.",
        )

    inv_ref = (
        await db.execute(select(PurchaseInvoiceItem.id).where(PurchaseInvoiceItem.brand_id == brand_id))
    ).first()
    if inv_ref is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu markaya bağlı fatura kalemleri bulunduğu için silinemez.",
        )

    b_name = brand.name
    b_code = brand.short_code
    await db.execute(delete(SupplierBrand).where(SupplierBrand.brand_id == brand_id))
    await db.delete(brand)
    await record_audit_log(
        db,
        action=AuditAction.BRAND_DELETE,
        entity_type="Brand",
        entity_id=brand_id,
        user=admin,
        old_values={"name": b_name, "short_code": b_code},
        description=f"Marka silindi (ADMIN): {b_name} [{b_code}]",
    )
    await db.commit()
    return {"message": f"{b_name} markası silindi."}
