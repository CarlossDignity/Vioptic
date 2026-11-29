# Created by Vioniqa
from decimal import Decimal

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import delete, func, select, update

from app.core.audit import record_audit_log
from app.core.deps import AdminUser, DBSession
from app.models.enums import AuditAction, RoundingRule
from app.models.models import (
    AuditLog,
    Brand,
    Patient,
    Product,
    PurchaseInvoice,
    PurchaseInvoiceItem,
    SalesForm,
    SalesFormItem,
    Supplier,
    SupplierBrand,
)

router = APIRouter(prefix="/admin-data", tags=["Admin Data Management"])

@router.get("/counts")
async def get_data_counts(
    _admin: AdminUser,
    db: DBSession,
) -> dict[str, int]:
    async def _cnt(model) -> int:
        return int((await db.execute(select(func.count(model.id)))).scalar_one() or 0)

    return {
        "products": await _cnt(Product),
        "sales": await _cnt(SalesForm),
        "patients": await _cnt(Patient),
        "invoices": await _cnt(PurchaseInvoice),
        "brands": await _cnt(Brand),
        "suppliers": await _cnt(Supplier),
        "audit_logs": await _cnt(AuditLog),
    }

@router.post("/clear/{target}")
async def clear_data_target(
    target: str,
    admin: AdminUser,
    db: DBSession,
) -> dict[str, str]:
    if target == "sales":
        await db.execute(delete(SalesFormItem))
        await db.execute(delete(SalesForm))
        msg = "Tüm satış ve kasa kayıtları temizlendi."

    elif target == "patients":
        await db.execute(update(SalesForm).values(patient_id=None))
        await db.execute(delete(Patient))
        msg = "Tüm hasta kayıtları temizlendi."

    elif target == "invoices":
        await db.execute(delete(PurchaseInvoiceItem))
        await db.execute(delete(PurchaseInvoice))
        await db.execute(delete(SupplierBrand).where(SupplierBrand.supplier_id.in_(
            select(Supplier.id).where(Supplier.is_active.is_(False))
        )))
        await db.execute(delete(Supplier).where(Supplier.is_active.is_(False)))
        msg = "Tüm faturalar temizlendi."

    elif target == "products":
        sale_items_cnt = int((await db.execute(select(func.count(SalesFormItem.id)))).scalar_one() or 0)
        if sale_items_cnt > 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Stok ürünlerine bağlı {sale_items_cnt} satış kalemi bulunuyor. Önce 'Satışları Temizle' işlemini yapın.",
            )
        await db.execute(update(PurchaseInvoiceItem).values(product_id=None))
        await db.execute(delete(Product))
        msg = "Tüm stok ve ürün kayıtları temizlendi."

    elif target == "margins":
        await db.execute(
            update(Brand).values(
                profit_margin_percent=Decimal("0.00"),
                rounding_rule=RoundingRule.NONE,
            )
        )
        msg = "Tüm markaların kâr marjları (%0) ve yuvarlama kuralları sıfırlandı."

    elif target == "brands":
        prod_cnt = int((await db.execute(select(func.count(Product.id)))).scalar_one() or 0)
        if prod_cnt > 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Markalara bağlı {prod_cnt} stok ürünü bulunuyor. Önce 'Stokları Temizle' işlemini yapın.",
            )
        await db.execute(update(PurchaseInvoiceItem).values(brand_id=None))
        await db.execute(delete(SupplierBrand))
        await db.execute(delete(Brand))
        msg = "Tüm markalar ve marka eşleştirmeleri temizlendi."

    elif target == "suppliers":
        inv_cnt = int((await db.execute(select(func.count(PurchaseInvoice.id)))).scalar_one() or 0)
        if inv_cnt > 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Tedarikçilere bağlı {inv_cnt} fatura bulunuyor. Önce 'Faturaları Temizle' işlemini yapın.",
            )
        await db.execute(update(Product).values(supplier_id=None))
        await db.execute(delete(SupplierBrand))
        await db.execute(delete(Supplier))
        msg = "Tüm tedarikçiler temizlendi."

    elif target == "audit_logs":
        await db.execute(delete(AuditLog))
        await db.commit()
        return {"message": "Tüm denetim kayıtları temizlendi."}

    elif target == "all":
        await db.execute(delete(SalesFormItem))
        await db.execute(delete(SalesForm))
        await db.execute(delete(Patient))
        await db.execute(delete(PurchaseInvoiceItem))
        await db.execute(delete(PurchaseInvoice))
        await db.execute(delete(Product))
        await db.execute(delete(SupplierBrand))
        await db.execute(delete(Brand))
        await db.execute(delete(Supplier))
        await db.execute(delete(AuditLog))
        await db.commit()
        return {"message": "Tüm operasyonel veriler sıfırlandı (kullanıcılar ve şubeler korundu)."}

    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Geçersiz sıfırlama hedefi: {target}",
        )

    await record_audit_log(
        db,
        action=AuditAction.USER_CREATE,
        entity_type="AdminData",
        entity_id=target,
        user=admin,
        description=f"Yönetici veri temizleme işlemi ({target}): {msg}",
    )
    await db.commit()
    return {"message": msg}
