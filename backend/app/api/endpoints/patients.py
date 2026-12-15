# Created by Vioniqa
import re
from decimal import Decimal
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.core.audit import model_to_dict, record_audit_log
from app.core.deps import (
    DBSession,
    require_any_permission,
    require_permission,
    resolve_user_allowed_branch_ids,
    resolve_user_permissions,
)
from app.models.enums import AuditAction, SaleStatus, UserRole
from app.models.models import Patient, SalesForm, SalesFormItem, User
from app.schemas.patient import (
    PatientCreate,
    PatientDetailRead,
    PatientRead,
    PatientUpdate,
)
from app.api.endpoints.sales import _to_read as sale_to_read
from app.services.pricing import round_money

PatientViewer = Annotated[
    User,
    Depends(require_any_permission(("patients", "view"), ("pos", "view"))),
]
PatientEditor = Annotated[User, Depends(require_permission("patients", "edit"))]

router = APIRouter(prefix="/patients", tags=["Hasta Takibi (Patients)"])

def normalize_phone(raw: str | None) -> str:
    if not raw:
        return ""
    digits = re.sub(r"\D", "", raw)
    if len(digits) > 10:
        digits = digits[-10:]
    return digits

def _filter_sales_for_user(sales: list[SalesForm], user: User) -> list[SalesForm]:
    perms = resolve_user_permissions(user)
    if user.role == UserRole.ADMIN or perms.get("executive_summary", {}).get("view", False):
        return list(sales)
    allowed = set(resolve_user_allowed_branch_ids(user))
    allowed.add(user.branch_id)
    return [s for s in sales if s.branch_id in allowed]

def _to_patient_read(patient: Patient, user: User | None = None) -> PatientRead:
    visible_sales = (
        _filter_sales_for_user(patient.sales_forms or [], user)
        if user is not None
        else list(patient.sales_forms or [])
    )
    completed_sales = [
        s for s in visible_sales if s.status == SaleStatus.COMPLETED
    ]
    total_spent = round_money(
        sum((s.total_amount for s in completed_sales), Decimal("0.00"))
    )
    last_visit = max((s.created_at for s in completed_sales), default=None)
    return PatientRead(
        id=patient.id,
        branch_id=patient.branch_id,
        branch_name=patient.branch.name if patient.branch else f"Şube {patient.branch_id}",
        first_name=patient.first_name,
        last_name=patient.last_name,
        full_name=patient.full_name,
        phone=patient.phone,
        address=patient.address,
        has_glasses_rx=patient.has_glasses_rx,
        has_lens_rx=patient.has_lens_rx,
        prescription_data=patient.prescription_data,
        notes=patient.notes,
        sales_count=len(completed_sales),
        total_spent=total_spent,
        last_visit_at=last_visit,
        created_at=patient.created_at,
        updated_at=patient.updated_at,
    )

@router.get("", response_model=list[PatientRead])
async def list_patients(
    user: PatientViewer,
    db: DBSession,
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
) -> list[PatientRead]:
    stmt = select(Patient).options(
        selectinload(Patient.branch),
        selectinload(Patient.sales_forms),
    )
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Patient.first_name.ilike(term),
                Patient.last_name.ilike(term),
                Patient.phone.ilike(term),
                Patient.address.ilike(term),
            )
        )
    stmt = stmt.order_by(Patient.updated_at.desc(), Patient.id.desc()).limit(limit)
    rows = (await db.execute(stmt)).scalars().all()
    return [_to_patient_read(p, user) for p in rows]

@router.get("/{patient_id}", response_model=PatientDetailRead)
async def get_patient(
    patient_id: int,
    user: PatientViewer,
    db: DBSession,
) -> PatientDetailRead:
    patient = (
        await db.execute(
            select(Patient)
            .options(
                selectinload(Patient.branch),
                selectinload(Patient.sales_forms).selectinload(SalesForm.branch),
                selectinload(Patient.sales_forms).selectinload(SalesForm.staff),
                selectinload(Patient.sales_forms)
                .selectinload(SalesForm.items)
                .selectinload(SalesFormItem.brand),
            )
            .where(Patient.id == patient_id)
        )
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hasta bulunamadı.")
    base = _to_patient_read(patient, user)
    visible_sales = _filter_sales_for_user(patient.sales_forms or [], user)
    ordered_sales = sorted(
        visible_sales,
        key=lambda s: (s.created_at, s.id),
        reverse=True,
    )
    return PatientDetailRead(
        **base.model_dump(),
        sales=[sale_to_read(s) for s in ordered_sales],
    )

@router.post("", response_model=PatientRead, status_code=status.HTTP_201_CREATED)
async def create_patient(
    payload: PatientCreate,
    user: PatientEditor,
    db: DBSession,
) -> PatientRead:
    clean_first = payload.first_name.strip()
    clean_last = payload.last_name.strip()
    clean_phone = payload.phone.strip() if payload.phone else None
    norm_phone = normalize_phone(clean_phone)

    if norm_phone:
        candidates = (
            await db.execute(
                select(Patient).where(
                    func.lower(Patient.first_name) == clean_first.lower(),
                    func.lower(Patient.last_name) == clean_last.lower(),
                )
            )
        ).scalars().all()
        for existing in candidates:
            if normalize_phone(existing.phone) == norm_phone:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Bu ad soyad ve telefon numarasıyla kayıtlı hasta zaten mevcut ({existing.full_name}).",
                )

    patient = Patient(
        branch_id=user.branch_id,
        first_name=clean_first,
        last_name=clean_last,
        phone=clean_phone,
        address=payload.address.strip() if payload.address else None,
        has_glasses_rx=payload.has_glasses_rx,
        has_lens_rx=payload.has_lens_rx,
        prescription_data=payload.prescription_data,
        notes=payload.notes,
    )
    db.add(patient)
    await db.flush()
    await record_audit_log(
        db,
        action=AuditAction.PATIENT_CREATE,
        entity_type="Patient",
        entity_id=patient.id,
        user=user,
        new_values=model_to_dict(patient),
        description=f"Yeni hasta kaydı oluşturuldu: {patient.full_name}",
    )
    await db.commit()
    refreshed = (
        await db.execute(
            select(Patient)
            .options(selectinload(Patient.branch), selectinload(Patient.sales_forms))
            .where(Patient.id == patient.id)
        )
    ).scalar_one()
    return _to_patient_read(refreshed, user)

@router.put("/{patient_id}", response_model=PatientRead)
async def update_patient(
    patient_id: int,
    payload: PatientUpdate,
    user: PatientEditor,
    db: DBSession,
) -> PatientRead:
    patient = (
        await db.execute(
            select(Patient)
            .options(selectinload(Patient.branch), selectinload(Patient.sales_forms))
            .where(Patient.id == patient_id)
        )
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hasta bulunamadı.")

    old_snapshot = model_to_dict(patient)
    update_data = payload.model_dump(exclude_unset=True)
    for nf in ("first_name", "last_name", "has_glasses_rx", "has_lens_rx"):
        if nf in update_data and update_data[nf] is None:
            update_data.pop(nf)
    for field, val in update_data.items():
        if isinstance(val, str):
            val = val.strip()
            if field in ("phone", "address", "notes") and not val:
                val = None
            elif field in ("first_name", "last_name") and not val:
                continue
        setattr(patient, field, val)

    await record_audit_log(
        db,
        action=AuditAction.PATIENT_UPDATE,
        entity_type="Patient",
        entity_id=patient.id,
        user=user,
        old_values=old_snapshot,
        new_values=model_to_dict(patient),
        description=f"Hasta kaydı güncellendi: {patient.full_name}",
    )
    await db.commit()
    refreshed = (
        await db.execute(
            select(Patient)
            .options(selectinload(Patient.branch), selectinload(Patient.sales_forms))
            .where(Patient.id == patient.id)
        )
    ).scalar_one()
    return _to_patient_read(refreshed, user)
