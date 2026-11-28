from fastapi import APIRouter, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import selectinload

from app.core.audit import model_to_dict, record_audit_log
from app.core.deps import AdminUser, DBSession, StaffOrAdminUser
from app.models.enums import AuditAction
from app.models.models import Brand, Product
from app.schemas.brand import BrandCreate, BrandRead, BrandUpdate
from app.services.pricing import calculate_suggested_sale_price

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
    """List brands and their pricing rules (ADMIN & STAFF)."""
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
    admin: AdminUser,
    db: DBSession,
) -> BrandRead:
    """Create a new brand with margin & rounding rules (ADMIN only)."""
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
    admin: AdminUser,
    db: DBSession,
) -> BrandRead:
    """Update brand short code, margin, rounding rule, and optionally recalculate non-manual products."""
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
    if "short_code" in update_data and update_data["short_code"]:
        update_data["short_code"] = update_data["short_code"].strip().upper()
    for field, val in update_data.items():
        setattr(brand, field, val)

    recalculated = 0
    if payload.recalculate_product_prices:
        products = (
            await db.execute(
                select(Product).where(
                    Product.brand_id == brand.id,
                    Product.is_manual_price.is_(False),
                )
            )
        ).scalars().all()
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
