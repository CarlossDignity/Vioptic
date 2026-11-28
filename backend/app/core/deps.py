from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import InvalidTokenError, decode_access_token
from app.models.enums import UserRole
from app.models.models import Branch, User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

DBSession = Annotated[AsyncSession, Depends(get_db)]


def resolve_user_allowed_branch_ids(user: User, active_branch_ids: list[int] | None = None) -> list[int]:
    """Return sorted list of branch IDs this user is authorized to access."""
    if user.role == UserRole.ADMIN:
        if active_branch_ids:
            return sorted(set(active_branch_ids))
        return [1, 2]
    raw = user.allowed_branch_ids
    if isinstance(raw, list) and len(raw) > 0:
        cleaned = sorted({int(x) for x in raw if isinstance(x, int) or str(x).isdigit()})
        if cleaned:
            return cleaned
    return [user.branch_id]


async def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    db: DBSession,
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Oturum doğrulanamadı veya süresi doldu.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_access_token(token)
        sub = payload.get("sub")
        if sub is None:
            raise credentials_exception
        user_id = int(sub)
        token_branch_id = payload.get("branch_id")
    except (InvalidTokenError, ValueError, TypeError):
        raise credentials_exception

    result = await db.execute(
        select(User).options(selectinload(User.branch)).where(User.id == user_id)
    )
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        raise credentials_exception

    active_ids = list(
        (await db.execute(select(Branch.id).where(Branch.is_active.is_(True)).order_by(Branch.id.asc()))).scalars().all()
    )
    allowed = resolve_user_allowed_branch_ids(user, active_ids)
    # Apply active session branch from JWT if authorized
    if isinstance(token_branch_id, int) and token_branch_id in allowed and token_branch_id != user.branch_id:
        branch_obj = (
            await db.execute(select(Branch).where(Branch.id == token_branch_id))
        ).scalar_one_or_none()
        if branch_obj is not None:
            user.branch_id = branch_obj.id
            user.branch = branch_obj

    return user


def require_roles(*allowed_roles: UserRole) -> Callable:
    """Role-based access control dependency factory."""
    allowed_set = set(allowed_roles)

    async def _role_checker(
        current_user: Annotated[User, Depends(get_current_user)],
    ) -> User:
        if current_user.role not in allowed_set:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bu işlem için yetkiniz bulunmamaktadır.",
            )
        return current_user

    return _role_checker


CurrentUser = Annotated[User, Depends(get_current_user)]
AdminUser = Annotated[User, Depends(require_roles(UserRole.ADMIN))]
StaffOrAdminUser = Annotated[User, Depends(require_roles(UserRole.ADMIN, UserRole.STAFF))]
