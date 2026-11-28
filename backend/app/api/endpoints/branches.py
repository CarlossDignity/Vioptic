from fastapi import APIRouter
from sqlalchemy import select

from app.core.deps import CurrentUser, DBSession
from app.models.models import Branch
from app.schemas.branch import BranchRead

router = APIRouter(prefix="/branches", tags=["Branches"])


@router.get("", response_model=list[BranchRead])
async def list_branches(
    _user: CurrentUser,
    db: DBSession,
) -> list[BranchRead]:
    """List all active branches (Şube 1, Şube 2)."""
    res = await db.execute(
        select(Branch).where(Branch.is_active.is_(True)).order_by(Branch.id.asc())
    )
    return [BranchRead.model_validate(b) for b in res.scalars().all()]
