# Created by Vioniqa
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import selectinload

from app.core.audit import model_to_dict, record_audit_log
from app.core.deps import AdminUser, DBSession, StaffOrAdminUser, require_permission
from app.models.enums import AuditAction
from app.models.models import Brand, Product, PurchaseInvoice, Supplier, SupplierBrand, User
from app.schemas.common import MessageResponse
from app.schemas.supplier import SupplierCreate, SupplierRead, SupplierUpdate

SupplierManager = Annotated[User, Depends(require_permission("suppliers_brands", "manage"))]
SupplierEditor = Annotated[User, Depends(require_permission("suppliers_brands", "edit"))]

router = APIRouter(prefix="/suppliers", tags=["Suppliers"])

def _to_read(supplier: Supplier, last_invoice_date: date | None = None) -> SupplierRead:
    return SupplierRead(
        id=supplier.id,
        vkn=supplier.vkn,
        name=supplier.name,
        tax_office=supplier.tax_office,
        phone=supplier.phone,
        email=supplier.email,
        address=supplier.address,
        notes=supplier.notes,
        is_active=supplier.is_active,
        brand_ids=[link.brand_id for link in supplier.brand_links],
        last_invoice_date=last_invoice_date,
        created_at=supplier.created_at,
    )

@router.get("", response_model=list[SupplierRead])
async def list_suppliers(
    _user: StaffOrAdminUser,
    db: DBSession,
) -> list[SupplierRead]:
    stmt = (
        select(Supplier)
        .options(selectinload(Supplier.brand_links))
        .where(Supplier.is_active.is_(True))
        .order_by(Supplier.name.asc())
    )
    suppliers = (await db.execute(stmt)).scalars().all()
    inv_rows = (
        await db.execute(
            select(PurchaseInvoice.supplier_id, func.max(PurchaseInvoice.invoice_date))
            .group_by(PurchaseInvoice.supplier_id)
        )
    ).all()
    last_date_map: dict[int, date | None] = {sid: dt for sid, dt in inv_rows}
    return [_to_read(s, last_date_map.get(s.id)) for s in suppliers]

@router.post("", response_model=SupplierRead, status_code=status.HTTP_201_CREATED)
async def create_supplier(
    payload: SupplierCreate,
    user: SupplierManager,
    db: DBSession,
) -> SupplierRead:
    existing = await db.execute(select(Supplier).where(Supplier.vkn == payload.vkn.strip()))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"VKN '{payload.vkn}' ile kayıtlı tedarikçi zaten mevcut.",
        )

    supplier = Supplier(
        vkn=payload.vkn.strip(),
        name=payload.name.strip(),
        tax_office=payload.tax_office,
        phone=payload.phone,
        email=payload.email,
        address=payload.address,
        notes=payload.notes,
    )
    db.add(supplier)
    await db.flush()

    for bid in set(payload.brand_ids):
        brand = (await db.execute(select(Brand).where(Brand.id == bid))).scalar_one_or_none()
        if brand:
            db.add(SupplierBrand(supplier_id=supplier.id, brand_id=bid))

    await record_audit_log(
        db,
        action=AuditAction.SUPPLIER_CREATE,
        entity_type="Supplier",
        entity_id=supplier.id,
        user=user,
        new_values=model_to_dict(supplier),
        description=f"Yeni tedarikçi eklendi: {supplier.name} (VKN: {supplier.vkn})",
    )
    await db.commit()

    refreshed = (
        await db.execute(
            select(Supplier)
            .options(selectinload(Supplier.brand_links))
            .where(Supplier.id == supplier.id)
        )
    ).scalar_one()
    return _to_read(refreshed)

@router.put("/{supplier_id}", response_model=SupplierRead)
async def update_supplier(
    supplier_id: int,
    payload: SupplierUpdate,
    admin: SupplierEditor,
    db: DBSession,
) -> SupplierRead:
    supplier = (
        await db.execute(
            select(Supplier)
            .options(selectinload(Supplier.brand_links))
            .where(Supplier.id == supplier_id)
        )
    ).scalar_one_or_none()
    if supplier is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tedarikçi bulunamadı.")

    old_snapshot = model_to_dict(supplier)
    update_data = payload.model_dump(exclude_unset=True)
    if "name" in update_data:
        if update_data["name"] is None or not str(update_data["name"]).strip():
            update_data.pop("name")
        else:
            update_data["name"] = str(update_data["name"]).strip()
    if "is_active" in update_data and update_data["is_active"] is None:
        update_data.pop("is_active")
    for opt_field in ("tax_office", "phone", "email", "address", "notes"):
        if opt_field in update_data and isinstance(update_data[opt_field], str):
            update_data[opt_field] = update_data[opt_field].strip() or None
    for field, val in update_data.items():
        setattr(supplier, field, val)

    await record_audit_log(
        db,
        action=AuditAction.SUPPLIER_UPDATE,
        entity_type="Supplier",
        entity_id=supplier.id,
        user=admin,
        old_values=old_snapshot,
        new_values=model_to_dict(supplier),
        description=f"Tedarikçi güncellendi: {supplier.name}",
    )
    await db.commit()
    refreshed = (
        await db.execute(
            select(Supplier)
            .options(selectinload(Supplier.brand_links))
            .where(Supplier.id == supplier.id)
        )
    ).scalar_one()
    return _to_read(refreshed)

@router.post("/{supplier_id}/brands/{brand_id}", response_model=MessageResponse)
async def link_supplier_brand(
    supplier_id: int,
    brand_id: int,
    user: SupplierManager,
    db: DBSession,
) -> MessageResponse:
    supplier = (await db.execute(select(Supplier).where(Supplier.id == supplier_id))).scalar_one_or_none()
    brand = (await db.execute(select(Brand).where(Brand.id == brand_id))).scalar_one_or_none()
    if not supplier or not brand:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tedarikçi veya marka bulunamadı.")

    exists = (
        await db.execute(
            select(SupplierBrand).where(
                SupplierBrand.supplier_id == supplier_id,
                SupplierBrand.brand_id == brand_id,
            )
        )
    ).scalar_one_or_none()
    if exists is None:
        db.add(SupplierBrand(supplier_id=supplier_id, brand_id=brand_id))
        await record_audit_log(
            db,
            action=AuditAction.SUPPLIER_UPDATE,
            entity_type="SupplierBrand",
            entity_id=f"{supplier_id}:{brand_id}",
            user=user,
            new_values={"supplier_id": supplier_id, "brand_id": brand_id, "linked": True},
            description=f"Tedarikçi-Marka eşleştirildi: {supplier.name} ↔ {brand.name}",
        )
        await db.commit()
    return MessageResponse(message=f"{supplier.name} ile {brand.name} eşleştirildi.")

@router.delete("/{supplier_id}/brands/{brand_id}", response_model=MessageResponse)
async def unlink_supplier_brand(
    supplier_id: int,
    brand_id: int,
    admin: SupplierManager,
    db: DBSession,
) -> MessageResponse:
    await db.execute(
        delete(SupplierBrand).where(
            SupplierBrand.supplier_id == supplier_id,
            SupplierBrand.brand_id == brand_id,
        )
    )
    await record_audit_log(
        db,
        action=AuditAction.SUPPLIER_UPDATE,
        entity_type="SupplierBrand",
        entity_id=f"{supplier_id}:{brand_id}",
        user=admin,
        old_values={"supplier_id": supplier_id, "brand_id": brand_id, "linked": True},
        new_values={"linked": False},
        description=f"Tedarikçi-Marka eşleşmesi kaldırıldı ({supplier_id} ↔ {brand_id}).",
    )
    await db.commit()
    return MessageResponse(message="Tedarikçi-Marka eşleşmesi kaldırıldı.")

@router.delete("/{supplier_id}", response_model=MessageResponse)
async def delete_supplier(
    supplier_id: int,
    admin: AdminUser,
    db: DBSession,
) -> MessageResponse:
    supplier = (await db.execute(select(Supplier).where(Supplier.id == supplier_id))).scalar_one_or_none()
    if supplier is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tedarikçi bulunamadı.")

    inv_ref = (
        await db.execute(select(PurchaseInvoice.id).where(PurchaseInvoice.supplier_id == supplier_id))
    ).first()
    if inv_ref is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu tedarikçiye ait faturalar bulunduğu için silinemez.",
        )

    prod_ref = (
        await db.execute(select(Product.id).where(Product.supplier_id == supplier_id))
    ).first()
    if prod_ref is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu tedarikçiye bağlı stok ürünleri bulunduğu için silinemez.",
        )

    s_name = supplier.name
    s_vkn = supplier.vkn
    await db.execute(delete(SupplierBrand).where(SupplierBrand.supplier_id == supplier_id))
    await db.delete(supplier)
    await record_audit_log(
        db,
        action=AuditAction.SUPPLIER_UPDATE,
        entity_type="Supplier",
        entity_id=supplier_id,
        user=admin,
        old_values={"name": s_name, "vkn": s_vkn},
        description=f"Tedarikçi silindi (ADMIN): {s_name} (VKN: {s_vkn})",
    )
    await db.commit()
    return MessageResponse(message=f"{s_name} tedarikçisi silindi.")
