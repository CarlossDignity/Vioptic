# Created by Vioniqa
from datetime import date, datetime, timezone
from decimal import Decimal
import re as _re
from typing import Annotated, Any, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import selectinload

from app.core.audit import record_audit_log
from app.core.deps import (
    DBSession,
    require_any_permission,
    require_permission,
    resolve_user_allowed_branch_ids,
    resolve_user_permissions,
)
from app.core.tz import tr_day_bounds_utc, tr_now
from app.models.enums import AuditAction, SaleStatus, UserRole
from app.models.models import Patient, Product, SalesForm, SalesFormItem, User
from app.schemas.sale import (
    SalesFormCancelRequest,
    SalesFormCreate,
    SalesFormItemRead,
    SalesFormRead,
    SalesFormUpdate,
)
from app.services.pricing import round_money

SalesViewer = Annotated[
    User,
    Depends(
        require_any_permission(
            ("pos", "view"),
            ("daily_ledger", "view"),
            ("cash_ledger", "view"),
            ("executive_summary", "view"),
        )
    ),
]
SalesCreator = Annotated[User, Depends(require_permission("pos", "create"))]
SalesEditor = Annotated[User, Depends(require_permission("daily_ledger", "edit"))]
SalesCanceller = Annotated[User, Depends(require_permission("daily_ledger", "cancel"))]
SalesDeleter = Annotated[User, Depends(require_permission("daily_ledger", "delete"))]

router = APIRouter(prefix="/sales", tags=["Digital Sales Form (POS)"])


def _has_prescription_values(data: Any) -> bool:
    if data is None:
        return False
    if isinstance(data, str):
        return bool(data.strip())
    if isinstance(data, dict):
        return any(_has_prescription_values(v) for v in data.values())
    if isinstance(data, (list, tuple)):
        return any(_has_prescription_values(v) for v in data)
    return bool(data)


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
                lens_info=item.lens_info,
                lens_price=item.lens_price,
                quantity=item.quantity,
                unit_sale_price=item.unit_sale_price,
                line_total=item.line_total,
            )
            for item in form.items
        ],
    )


@router.get("", response_model=list[SalesFormRead])
async def list_sales(
    user: SalesViewer,
    db: DBSession,
    limit: int = Query(default=50, ge=1, le=200),
    sale_date: Optional[date] = Query(default=None),
    branch_id: Optional[int] = Query(default=None, ge=1),
    all_branches: bool = Query(default=False),
) -> list[SalesFormRead]:
    stmt = (
        select(SalesForm)
        .options(
            selectinload(SalesForm.branch),
            selectinload(SalesForm.staff),
            selectinload(SalesForm.items).selectinload(SalesFormItem.brand),
        )
    )
    perms = resolve_user_permissions(user)
    allowed = resolve_user_allowed_branch_ids(user)
    can_view_all = user.role == UserRole.ADMIN or perms.get("executive_summary", {}).get("view", False)
    can_cash_ledger = perms.get("cash_ledger", {}).get("view", False)

    if all_branches and can_view_all:
        if branch_id is not None:
            stmt = stmt.where(SalesForm.branch_id == branch_id)
    elif branch_id is not None:
        if can_view_all or (branch_id in allowed and (can_cash_ledger or branch_id == user.branch_id)):
            stmt = stmt.where(SalesForm.branch_id == branch_id)
        else:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bu şubenin satışlarını görüntüleme yetkiniz bulunmamaktadır.",
            )
    else:
        stmt = stmt.where(SalesForm.branch_id == user.branch_id)

    if sale_date is not None:
        day_start, day_end = tr_day_bounds_utc(sale_date)
        stmt = stmt.where(SalesForm.created_at >= day_start, SalesForm.created_at < day_end)

    stmt = stmt.order_by(SalesForm.created_at.desc(), SalesForm.id.desc()).limit(limit)
    rows = (await db.execute(stmt)).scalars().all()
    return [_to_read(s) for s in rows]


@router.post("", response_model=SalesFormRead, status_code=status.HTTP_201_CREATED)
async def create_sale(
    payload: SalesFormCreate,
    user: SalesCreator,
    db: DBSession,
) -> SalesFormRead:
    product_ids = [item.product_id for item in payload.items]
    products_res = await db.execute(
        select(Product)
        .options(selectinload(Product.brand))
        .where(Product.id.in_(product_ids))
    )
    product_map = {p.id: p for p in products_res.scalars().all()}

    perms = resolve_user_permissions(user)
    can_override_price = user.role == UserRole.ADMIN or perms.get("products", {}).get("edit", False)

    prepared_items: list[tuple[Product, int, Decimal, Decimal, Decimal, Optional[str]]] = []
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
        if not can_override_price and unit_price < round_money(prod.sale_price):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Etiket fiyatının altında satış yetkiniz yok: "
                    f"{prod.name or prod.model_code} (Etiket: {prod.sale_price} TL)."
                ),
            )
        lens_price = round_money(line.lens_price or Decimal("0.00"))
        line_total = round_money(unit_price * Decimal(line.quantity) + lens_price)
        computed_total += line_total
        clean_lens = (line.lens_info or "").strip() or None
        prepared_items.append((prod, line.quantity, unit_price, lens_price, line_total, clean_lens))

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

    def _norm_phone(raw: str | None) -> str:
        if not raw:
            return ""
        d = _re.sub(r"\D", "", raw)
        return d[-10:] if len(d) > 10 else d

    clean_name = payload.customer_name.strip()
    clean_phone = payload.customer_phone.strip() if payload.customer_phone else None
    clean_addr = payload.customer_address.strip() if payload.customer_address else None
    norm_phone = _norm_phone(clean_phone)
    rx_has_values = _has_prescription_values(payload.prescription_data)

    patient_obj: Patient | None = None
    if payload.patient_id is not None:
        patient_obj = (
            await db.execute(select(Patient).where(Patient.id == payload.patient_id))
        ).scalar_one_or_none()
    elif norm_phone:
        parts = clean_name.split(None, 1)
        fn = (parts[0] if parts else clean_name).lower()
        ln = (parts[1] if len(parts) > 1 else "").lower()
        candidates = (
            await db.execute(
                select(Patient).where(
                    func.lower(Patient.first_name) == fn,
                    func.lower(Patient.last_name) == ln,
                )
            )
        ).scalars().all()
        patient_obj = next(
            (c for c in candidates if _norm_phone(c.phone) == norm_phone),
            None,
        )

    inferred_glasses = payload.has_glasses_rx
    inferred_lens = payload.has_lens_rx
    for prod, _qty, _up, _lp, _lt, _lens_info in prepared_items:
        if _lens_info:
            inferred_glasses = True
        cat_val = (
            prod.category.value if hasattr(prod.category, "value") else str(prod.category or "")
        ).upper()
        name_up = (prod.name or "").upper()
        if cat_val in {"CONTACT_LENS", "LENS"} or "LENS" in name_up:
            inferred_lens = True
        elif cat_val in {"SUNGLASSES", "OPTICAL", "OPTICAL_FRAME"} or any(
            k in name_up
            for k in ("GÖZLÜK", "GOZLUK", "GÜNEŞ", "GUNES", "OPTİK", "OPTIK", "ÇERÇEVE", "CERCEVE")
        ):
            inferred_glasses = True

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
            has_glasses_rx=inferred_glasses,
            has_lens_rx=inferred_lens,
            prescription_data=payload.prescription_data if rx_has_values else None,
        )
        db.add(patient_obj)
        await db.flush()
    else:
        if clean_addr:
            patient_obj.address = clean_addr
        if inferred_glasses:
            patient_obj.has_glasses_rx = True
        if inferred_lens:
            patient_obj.has_lens_rx = True
        if rx_has_values:
            patient_obj.prescription_data = payload.prescription_data

    patient_id = patient_obj.id

    for pid, total_qty in requested_qty.items():
        prod = product_map[pid]
        dec_res = await db.execute(
            update(Product)
            .where(
                Product.id == pid,
                Product.branch_id == user.branch_id,
                Product.stock_quantity >= total_qty,
            )
            .values(stock_quantity=Product.stock_quantity - total_qty)
        )
        if (dec_res.rowcount or 0) != 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Yetersiz stok (eşzamanlı işlem): {prod.name or prod.model_code}.",
            )

    sale = SalesForm(
        branch_id=user.branch_id,
        patient_id=patient_id,
        form_no=f"TMP-{uuid.uuid4().hex[:16]}",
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
    sale.form_no = f"RO-S{user.branch_id}-{tr_now().year}-{sale.id:05d}"

    for prod, qty, unit_price, lens_price, line_total, lens_info in prepared_items:
        db.add(
            SalesFormItem(
                sales_form_id=sale.id,
                product_id=prod.id,
                brand_id=prod.brand_id,
                product_name_snapshot=prod.name or f"{prod.brand.name} {prod.model_code}",
                barcode_snapshot=prod.barcode,
                lens_info=lens_info,
                lens_price=lens_price,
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

    from app.services.marketplace import trigger_auto_marketplace_sync

    await trigger_auto_marketplace_sync(db, [p.id for p, _, _, _, _, _ in prepared_items])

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
    user: SalesCanceller,
    db: DBSession,
) -> SalesFormRead:
    sale = (
        await db.execute(
            select(SalesForm)
            .options(
                selectinload(SalesForm.items),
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

    cancel_reason = payload.reason.strip()
    now_utc = datetime.now(timezone.utc)
    upd = await db.execute(
        update(SalesForm)
        .where(
            SalesForm.id == sale_id,
            SalesForm.branch_id == user.branch_id,
            SalesForm.status == SaleStatus.COMPLETED,
        )
        .values(
            status=SaleStatus.CANCELLED,
            cancelled_by_id=user.id,
            cancelled_at=now_utc,
            cancel_reason=cancel_reason,
        )
    )
    if (upd.rowcount or 0) != 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Bu satış zaten iptal edilmiş.")

    restored_pids: list[int] = []
    for item in sale.items:
        restored_pids.append(item.product_id)
        await db.execute(
            update(Product)
            .where(Product.id == item.product_id)
            .values(stock_quantity=Product.stock_quantity + item.quantity)
        )

    await record_audit_log(
        db,
        action=AuditAction.SALE_CANCEL,
        entity_type="SalesForm",
        entity_id=sale.id,
        user=user,
        old_values={"status": SaleStatus.COMPLETED.value},
        new_values={
            "status": SaleStatus.CANCELLED.value,
            "cancel_reason": cancel_reason,
            "total_amount": sale.total_amount,
        },
        description=f"Satış iptal edildi ({sale.form_no}): {cancel_reason}",
    )
    await db.commit()

    if restored_pids:
        from app.services.marketplace import trigger_auto_marketplace_sync

        await trigger_auto_marketplace_sync(db, restored_pids)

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


@router.patch("/{sale_id}", response_model=SalesFormRead)
async def update_sale(
    sale_id: int,
    payload: SalesFormUpdate,
    user: SalesEditor,
    db: DBSession,
) -> SalesFormRead:
    sale = (
        await db.execute(
            select(SalesForm)
            .options(
                selectinload(SalesForm.branch),
                selectinload(SalesForm.staff),
                selectinload(SalesForm.items).selectinload(SalesFormItem.brand),
            )
            .where(SalesForm.id == sale_id)
        )
    ).scalar_one_or_none()
    if sale is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Satış formu bulunamadı.")
    if user.role != UserRole.ADMIN and sale.branch_id != user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca kendi şubenizdeki satışları düzenleyebilirsiniz.",
        )
    if sale.status == SaleStatus.CANCELLED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="İptal edilmiş satış düzenlenemez.",
        )

    primary_lens_item = next((it for it in sale.items if it.lens_info), sale.items[0] if sale.items else None)
    old_values = {
        "customer_name": sale.customer_name,
        "customer_phone": sale.customer_phone,
        "customer_address": sale.customer_address,
        "prescription_notes": sale.prescription_notes,
        "lens_info": primary_lens_item.lens_info if primary_lens_item else None,
        "cash_amount": str(sale.cash_amount),
        "card_amount": str(sale.card_amount),
        "total_amount": str(sale.total_amount),
    }

    if payload.customer_name is not None:
        sale.customer_name = payload.customer_name.strip()
    if payload.customer_phone is not None:
        sale.customer_phone = payload.customer_phone.strip() or None
    if payload.customer_address is not None:
        sale.customer_address = payload.customer_address.strip() or None
    if payload.prescription_notes is not None:
        sale.prescription_notes = payload.prescription_notes.strip() or None
    if payload.lens_info is not None and primary_lens_item is not None:
        new_lens = payload.lens_info.strip() or None
        primary_lens_item.lens_info = new_lens
        for it in sale.items:
            if it.id != primary_lens_item.id:
                it.lens_info = None
    if payload.lens_price is not None and primary_lens_item is not None:
        primary_lens_item.lens_price = round_money(payload.lens_price)
        for it in sale.items:
            if it.id != primary_lens_item.id:
                it.lens_price = Decimal("0.00")

    if payload.cash_amount is not None or payload.card_amount is not None:
        new_cash = round_money(payload.cash_amount if payload.cash_amount is not None else sale.cash_amount)
        new_card = round_money(payload.card_amount if payload.card_amount is not None else sale.card_amount)
        new_total = round_money(new_cash + new_card)
        sale.cash_amount = new_cash
        sale.card_amount = new_card
        sale.total_amount = new_total

    new_values = {
        "customer_name": sale.customer_name,
        "customer_phone": sale.customer_phone,
        "customer_address": sale.customer_address,
        "prescription_notes": sale.prescription_notes,
        "lens_info": primary_lens_item.lens_info if primary_lens_item else None,
        "cash_amount": str(sale.cash_amount),
        "card_amount": str(sale.card_amount),
        "total_amount": str(sale.total_amount),
    }

    await record_audit_log(
        db,
        action=AuditAction.SALE_UPDATE,
        entity_type="SalesForm",
        entity_id=sale.id,
        user=user,
        old_values=old_values,
        new_values=new_values,
        description=f"Satış güncellendi ({sale.form_no}) - {sale.customer_name}",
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


@router.delete("/{sale_id}")
async def delete_sale(
    sale_id: int,
    user: SalesDeleter,
    db: DBSession,
) -> dict[str, str]:
    sale = (
        await db.execute(
            select(SalesForm)
            .options(selectinload(SalesForm.items))
            .where(SalesForm.id == sale_id)
        )
    ).scalar_one_or_none()
    if sale is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Satış formu bulunamadı.")
    if user.role != UserRole.ADMIN and sale.branch_id != user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca kendi şubenizdeki satışları silebilirsiniz.",
        )

    form_no = sale.form_no
    old_snap = {
        "form_no": sale.form_no,
        "customer_name": sale.customer_name,
        "cash_amount": str(sale.cash_amount),
        "card_amount": str(sale.card_amount),
        "total_amount": str(sale.total_amount),
        "status": sale.status.value,
    }

    restored_pids: list[int] = []
    if sale.status == SaleStatus.COMPLETED:
        claim = await db.execute(
            update(SalesForm)
            .where(
                SalesForm.id == sale_id,
                SalesForm.status == SaleStatus.COMPLETED,
            )
            .values(status=SaleStatus.CANCELLED)
        )
        if (claim.rowcount or 0) == 1:
            for item in sale.items:
                restored_pids.append(item.product_id)
                await db.execute(
                    update(Product)
                    .where(Product.id == item.product_id)
                    .values(stock_quantity=Product.stock_quantity + item.quantity)
                )

    for item in list(sale.items):
        await db.delete(item)
    await db.delete(sale)

    await record_audit_log(
        db,
        action=AuditAction.SALE_DELETE,
        entity_type="SalesForm",
        entity_id=sale_id,
        user=user,
        old_values=old_snap,
        new_values={"stock_restored": bool(restored_pids)},
        description=f"Satış kaydı kalıcı olarak silindi ({form_no}) - {old_snap['customer_name']}",
    )
    await db.commit()

    if restored_pids:
        from app.services.marketplace import trigger_auto_marketplace_sync

        await trigger_auto_marketplace_sync(db, restored_pids)

    return {"message": f"{form_no} numaralı satış kaydı silindi."}
