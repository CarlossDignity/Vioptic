from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.core.audit import record_audit_log
from app.core.deps import DBSession, StaffOrAdminUser
from app.models.enums import AuditAction, SaleStatus
from app.models.models import Patient, Product, SalesForm, SalesFormItem
from app.schemas.sale import (
    SalesFormCancelRequest,
    SalesFormCreate,
    SalesFormItemRead,
    SalesFormRead,
)
from app.services.pricing import round_money

router = APIRouter(prefix="/sales", tags=["Digital Sales Form (POS)"])


def _to_read(form: SalesForm) -> SalesFormRead:
    return SalesFormRead(
        id=form.id,
        branch_id=form.branch_id,
        branch_name=form.branch.name if form.branch else f"Şube {form.branch_id}",
        patient_id=form.patient_id,
        form_no=form.form_no,
        customer_name=form.customer_name,
        customer_phone=form.customer_phone,
        customer_address=form.customer_address,
        prescription_notes=form.prescription_notes,
        staff_id=form.staff_id,
        staff_name=form.staff.full_name if form.staff else None,
        cash_amount=form.cash_amount,
        card_amount=form.card_amount,
        total_amount=form.total_amount,
        status=form.status,
        cancel_reason=form.cancel_reason,
        cancelled_at=form.cancelled_at,
        created_at=form.created_at,
        items=[
            SalesFormItemRead(
                id=item.id,
                product_id=item.product_id,
                brand_id=item.brand_id,
                brand_name=item.brand.name if item.brand else None,
                product_name_snapshot=item.product_name_snapshot,
                barcode_snapshot=item.barcode_snapshot,
                quantity=item.quantity,
                unit_sale_price=item.unit_sale_price,
                line_total=item.line_total,
            )
            for item in form.items
        ],
    )


async def _generate_form_no(db: DBSession, branch_id: int) -> str:
    year = datetime.now(timezone.utc).year
    count = (await db.execute(select(func.count(SalesForm.id)))).scalar_one()
    return f"RO-S{branch_id}-{year}-{count + 1:05d}"


@router.get("", response_model=list[SalesFormRead])
async def list_sales(
    user: StaffOrAdminUser,
    db: DBSession,
    limit: int = Query(default=50, ge=1, le=200),
) -> list[SalesFormRead]:
    stmt = (
        select(SalesForm)
        .options(
            selectinload(SalesForm.branch),
            selectinload(SalesForm.staff),
            selectinload(SalesForm.items).selectinload(SalesFormItem.brand),
        )
        .where(SalesForm.branch_id == user.branch_id)
        .order_by(SalesForm.created_at.desc(), SalesForm.id.desc())
        .limit(limit)
    )
    rows = (await db.execute(stmt)).scalars().all()
    return [_to_read(s) for s in rows]


@router.post("", response_model=SalesFormRead, status_code=status.HTTP_201_CREATED)
async def create_sale(
    payload: SalesFormCreate,
    user: StaffOrAdminUser,
    db: DBSession,
) -> SalesFormRead:
    product_ids = [item.product_id for item in payload.items]
    products_res = await db.execute(
        select(Product)
        .options(selectinload(Product.brand))
        .where(Product.id.in_(product_ids))
    )
    product_map = {p.id: p for p in products_res.scalars().all()}

    prepared_items: list[tuple[Product, int, Decimal, Decimal]] = []
    computed_total = Decimal("0.00")

    requested_qty: dict[int, int] = {}
    for line in payload.items:
        requested_qty[line.product_id] = requested_qty.get(line.product_id, 0) + line.quantity

    for pid, total_qty in requested_qty.items():
        prod = product_map.get(pid)
        if prod is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Ürün bulunamadı (ID: {pid}).",
            )
        if prod.branch_id != user.branch_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Başka bir şubeye ait ürün satılamaz.",
            )
        if prod.stock_quantity < total_qty:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Yetersiz stok: {prod.name or prod.model_code} "
                    f"(Mevcut: {prod.stock_quantity}, İstenen: {total_qty})."
                ),
            )

    for line in payload.items:
        prod = product_map[line.product_id]
        unit_price = round_money(
            line.unit_sale_price if line.unit_sale_price is not None else prod.sale_price
        )
        line_total = round_money(unit_price * Decimal(line.quantity))
        computed_total += line_total
        prepared_items.append((prod, line.quantity, unit_price, line_total))

    cash = round_money(payload.cash_amount)
    card = round_money(payload.card_amount)
    payment_sum = round_money(cash + card)
    computed_total = round_money(computed_total)

    if abs(payment_sum - computed_total) > Decimal("0.01"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Ödeme toplamı ({payment_sum} TL) sepet toplamına ({computed_total} TL) eşit olmalıdır."
            ),
        )

    # Auto-link or create Patient record in user's branch
    patient_id: int | None = None
    clean_name = payload.customer_name.strip()
    clean_phone = payload.customer_phone.strip() if payload.customer_phone else None
    clean_addr = payload.customer_address.strip() if payload.customer_address else None

    patient_obj: Patient | None = None
    if payload.patient_id is not None:
        patient_obj = (
            await db.execute(
                select(Patient).where(
                    Patient.id == payload.patient_id,
                    Patient.branch_id == user.branch_id,
                )
            )
        ).scalar_one_or_none()
    elif clean_phone:
        patient_obj = (
            await db.execute(
                select(Patient).where(
                    Patient.branch_id == user.branch_id,
                    Patient.phone == clean_phone,
                )
            )
        ).scalars().first()

    if patient_obj is None:
        parts = clean_name.split(None, 1)
        first_name = parts[0] if parts else clean_name
        last_name = parts[1] if len(parts) > 1 else ""
        patient_obj = Patient(
            branch_id=user.branch_id,
            first_name=first_name,
            last_name=last_name,
            phone=clean_phone,
            address=clean_addr,
            has_glasses_rx=payload.has_glasses_rx,
            has_lens_rx=payload.has_lens_rx,
            prescription_data=payload.prescription_data,
        )
        db.add(patient_obj)
        await db.flush()
    else:
        if clean_addr:
            patient_obj.address = clean_addr
        if payload.has_glasses_rx:
            patient_obj.has_glasses_rx = True
        if payload.has_lens_rx:
            patient_obj.has_lens_rx = True
        if payload.prescription_data:
            patient_obj.prescription_data = payload.prescription_data

    patient_id = patient_obj.id

    form_no = await _generate_form_no(db, user.branch_id)
    sale = SalesForm(
        branch_id=user.branch_id,
        patient_id=patient_id,
        form_no=form_no,
        customer_name=clean_name,
        customer_phone=clean_phone,
        customer_address=clean_addr,
        prescription_notes=payload.prescription_notes,
        staff_id=user.id,
        cash_amount=cash,
        card_amount=card,
        total_amount=computed_total,
        status=SaleStatus.COMPLETED,
    )
    db.add(sale)
    await db.flush()

    for prod, qty, unit_price, line_total in prepared_items:
        prod.stock_quantity -= qty
        db.add(
            SalesFormItem(
                sales_form_id=sale.id,
                product_id=prod.id,
                brand_id=prod.brand_id,
                product_name_snapshot=prod.name or f"{prod.brand.name} {prod.model_code}",
                barcode_snapshot=prod.barcode,
                quantity=qty,
                unit_sale_price=unit_price,
                line_total=line_total,
            )
        )

    await record_audit_log(
        db,
        action=AuditAction.SALE_CREATE,
        entity_type="SalesForm",
        entity_id=sale.id,
        user=user,
        new_values={
            "branch_id": sale.branch_id,
            "form_no": sale.form_no,
            "customer_name": sale.customer_name,
            "cash_amount": sale.cash_amount,
            "card_amount": sale.card_amount,
            "total_amount": sale.total_amount,
            "items_count": len(prepared_items),
        },
        description=(
            f"Satış kaydedildi ({sale.form_no}) - {sale.customer_name}: "
            f"Nakit {sale.cash_amount} TL, Kart {sale.card_amount} TL, Toplam {sale.total_amount} TL"
        ),
    )
    await db.commit()

    refreshed = (
        await db.execute(
            select(SalesForm)
            .options(
                selectinload(SalesForm.branch),
                selectinload(SalesForm.staff),
                selectinload(SalesForm.items).selectinload(SalesFormItem.brand),
            )
            .where(SalesForm.id == sale.id)
        )
    ).scalar_one()
    return _to_read(refreshed)


@router.post("/{sale_id}/cancel", response_model=SalesFormRead)
async def cancel_sale(
    sale_id: int,
    payload: SalesFormCancelRequest,
    user: StaffOrAdminUser,
    db: DBSession,
) -> SalesFormRead:
    sale = (
        await db.execute(
            select(SalesForm)
            .options(
                selectinload(SalesForm.branch),
                selectinload(SalesForm.staff),
                selectinload(SalesForm.items).selectinload(SalesFormItem.brand),
                selectinload(SalesForm.items).selectinload(SalesFormItem.product),
            )
            .where(SalesForm.id == sale_id)
        )
    ).scalar_one_or_none()
    if sale is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Satış formu bulunamadı.")
    if sale.branch_id != user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca kendi şubenizdeki satışları iptal edebilirsiniz.",
        )
    if sale.status == SaleStatus.CANCELLED:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Bu satış zaten iptal edilmiş.")

    for item in sale.items:
        if item.product is not None:
            item.product.stock_quantity += item.quantity

    sale.status = SaleStatus.CANCELLED
    sale.cancelled_by_id = user.id
    sale.cancelled_at = datetime.now(timezone.utc)
    sale.cancel_reason = payload.reason.strip()

    await record_audit_log(
        db,
        action=AuditAction.SALE_CANCEL,
        entity_type="SalesForm",
        entity_id=sale.id,
        user=user,
        old_values={"status": SaleStatus.COMPLETED.value},
        new_values={
            "status": SaleStatus.CANCELLED.value,
            "cancel_reason": sale.cancel_reason,
            "total_amount": sale.total_amount,
        },
        description=f"Satış iptal edildi ({sale.form_no}): {sale.cancel_reason}",
    )
    await db.commit()
    refreshed = (
        await db.execute(
            select(SalesForm)
            .options(
                selectinload(SalesForm.branch),
                selectinload(SalesForm.staff),
                selectinload(SalesForm.items).selectinload(SalesFormItem.brand),
            )
            .where(SalesForm.id == sale.id)
        )
    ).scalar_one()
    return _to_read(refreshed)
