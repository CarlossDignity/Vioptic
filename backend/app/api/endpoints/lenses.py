# Created by Vioniqa
from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.core.deps import AdminUser, DBSession, StaffOrAdminUser
from app.models.models import LensOption
from app.schemas.lens import LensOptionCreate, LensOptionRead, LensOptionUpdate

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
    user: StaffOrAdminUser,
    db: DBSession,
) -> LensOptionRead:
    if user.role.value != "ADMIN" and not (
        isinstance(user.permissions, dict)
        and user.permissions.get("suppliers_brands", {}).get("manage")
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cam eklemek için yetkiniz bulunmuyor.",
        )

    lens = LensOption(
        brand_name=payload.brand_name.strip(),
        model_name=payload.model_name.strip(),
        index_code=(payload.index_code or "").strip() or None,
        default_price=payload.default_price,
    )
    db.add(lens)
    await db.commit()
    await db.refresh(lens)
    return LensOptionRead.model_validate(lens)


@router.put("/{lens_id}", response_model=LensOptionRead)
async def update_lens(
    lens_id: int,
    payload: LensOptionUpdate,
    user: StaffOrAdminUser,
    db: DBSession,
) -> LensOptionRead:
    if user.role.value != "ADMIN" and not (
        isinstance(user.permissions, dict)
        and (
            user.permissions.get("suppliers_brands", {}).get("edit")
            or user.permissions.get("suppliers_brands", {}).get("manage")
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cam düzenlemek için yetkiniz bulunmuyor.",
        )

    lens = (await db.execute(select(LensOption).where(LensOption.id == lens_id))).scalar_one_or_none()
    if lens is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cam kaydı bulunamadı.")

    if payload.brand_name is not None:
        lens.brand_name = payload.brand_name.strip()
    if payload.model_name is not None:
        lens.model_name = payload.model_name.strip()
    if payload.index_code is not None:
        lens.index_code = payload.index_code.strip() or None
    if payload.default_price is not None:
        lens.default_price = payload.default_price
    if payload.is_active is not None:
        lens.is_active = payload.is_active

    await db.commit()
    await db.refresh(lens)
    return LensOptionRead.model_validate(lens)


@router.delete("/{lens_id}")
async def delete_lens(
    lens_id: int,
    _admin: AdminUser,
    db: DBSession,
) -> dict[str, str]:
    lens = (await db.execute(select(LensOption).where(LensOption.id == lens_id))).scalar_one_or_none()
    if lens is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cam kaydı bulunamadı.")

    label = f"{lens.brand_name} {lens.model_name}"
    await db.delete(lens)
    await db.commit()
    return {"message": f"{label} silindi."}
