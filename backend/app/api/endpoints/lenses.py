# Created by Vioniqa
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select

from app.core.audit import model_to_dict, record_audit_log
from app.core.deps import (
    AdminUser,
    DBSession,
    StaffOrAdminUser,
    require_any_permission,
    require_permission,
)
from app.models.enums import AuditAction
from app.models.models import LensOption, User
from app.schemas.lens import LensOptionCreate, LensOptionRead, LensOptionUpdate

LensManager = Annotated[User, Depends(require_permission("suppliers_brands", "manage"))]
LensEditor = Annotated[
    User,
    Depends(require_any_permission(("suppliers_brands", "edit"), ("suppliers_brands", "manage"))),
]

router = APIRouter(prefix="/lenses", tags=["Cam Kataloğu"])


@router.get("", response_model=list[LensOptionRead])
async def list_lenses(
    _user: StaffOrAdminUser,
    db: DBSession,
) -> list[LensOptionRead]:
    rows = (
        await db.execute(
            select(LensOption)
            .where(LensOption.is_active.is_(True))
            .order_by(LensOption.brand_name.asc(), LensOption.model_name.asc())
        )
    ).scalars().all()
    return [LensOptionRead.model_validate(r) for r in rows]


@router.post("", response_model=LensOptionRead, status_code=status.HTTP_201_CREATED)
async def create_lens(
    payload: LensOptionCreate,
    user: LensManager,
    db: DBSession,
) -> LensOptionRead:
    lens = LensOption(
        brand_name=payload.brand_name.strip(),
        model_name=payload.model_name.strip(),
        index_code=(payload.index_code or "").strip() or None,
        default_price=payload.default_price,
    )
    db.add(lens)
    await db.flush()
    await record_audit_log(
        db,
        action=AuditAction.LENS_UPDATE,
        entity_type="LensOption",
        entity_id=lens.id,
        user=user,
        new_values=model_to_dict(lens),
        description=f"Yeni cam eklendi: {lens.brand_name} {lens.model_name}",
    )
    await db.commit()
    await db.refresh(lens)
    return LensOptionRead.model_validate(lens)


@router.put("/{lens_id}", response_model=LensOptionRead)
async def update_lens(
    lens_id: int,
    payload: LensOptionUpdate,
    user: LensEditor,
    db: DBSession,
) -> LensOptionRead:
    lens = (await db.execute(select(LensOption).where(LensOption.id == lens_id))).scalar_one_or_none()
    if lens is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cam kaydı bulunamadı.")

    old_snap = model_to_dict(lens)
    if payload.brand_name is not None and payload.brand_name.strip():
        lens.brand_name = payload.brand_name.strip()
    if payload.model_name is not None and payload.model_name.strip():
        lens.model_name = payload.model_name.strip()
    if payload.index_code is not None:
        lens.index_code = payload.index_code.strip() or None
    if payload.default_price is not None:
        lens.default_price = payload.default_price
    if payload.is_active is not None:
        lens.is_active = payload.is_active

    await record_audit_log(
        db,
        action=AuditAction.LENS_UPDATE,
        entity_type="LensOption",
        entity_id=lens.id,
        user=user,
        old_values=old_snap,
        new_values=model_to_dict(lens),
        description=f"Cam güncellendi: {lens.brand_name} {lens.model_name}",
    )
    await db.commit()
    await db.refresh(lens)
    return LensOptionRead.model_validate(lens)


@router.delete("/{lens_id}")
async def delete_lens(
    lens_id: int,
    admin: AdminUser,
    db: DBSession,
) -> dict[str, str]:
    lens = (await db.execute(select(LensOption).where(LensOption.id == lens_id))).scalar_one_or_none()
    if lens is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cam kaydı bulunamadı.")

    label = f"{lens.brand_name} {lens.model_name}"
    old_snap = model_to_dict(lens)
    await db.delete(lens)
    await record_audit_log(
        db,
        action=AuditAction.LENS_UPDATE,
        entity_type="LensOption",
        entity_id=lens_id,
        user=admin,
        old_values=old_snap,
        description=f"Cam silindi (ADMIN): {label}",
    )
    await db.commit()
    return {"message": f"{label} silindi."}
