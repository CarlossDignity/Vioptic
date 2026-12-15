# Created by Vioniqa
from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.attributes import set_committed_value

from app.core.database import get_db
from app.core.security import InvalidTokenError, decode_access_token
from app.core.security_guard import token_revocation
from app.models.enums import UserRole
from app.models.models import Branch, User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

DBSession = Annotated[AsyncSession, Depends(get_db)]

DEFAULT_ADMIN_PERMISSIONS: dict[str, dict[str, bool]] = {
    "executive_summary": {"view": True},
    "cash_ledger": {"view": True},
    "daily_ledger": {"view": True, "edit": True, "cancel": True, "delete": True},
    "pos": {"view": True, "create": True},
    "patients": {"view": True, "edit": True},
    "invoices": {"view": True, "import": True, "approve": True},
    "products": {"view": True, "edit": True},
    "suppliers_brands": {"view": True, "manage": True, "edit": True},
    "audit": {"view": True},
    "users": {"view": True, "manage": True},
}

DEFAULT_STAFF_PERMISSIONS: dict[str, dict[str, bool]] = {
    "executive_summary": {"view": False},
    "cash_ledger": {"view": True},
    "daily_ledger": {"view": True, "edit": False, "cancel": False, "delete": False},
    "pos": {"view": True, "create": True},
    "patients": {"view": True, "edit": True},
    "invoices": {"view": True, "import": True, "approve": False},
    "products": {"view": True, "edit": False},
    "suppliers_brands": {"view": True, "manage": False, "edit": False},
    "audit": {"view": False},
    "users": {"view": False, "manage": False},
}

def resolve_user_permissions(user: User) -> dict[str, dict[str, bool]]:
    base = DEFAULT_ADMIN_PERMISSIONS if user.role == UserRole.ADMIN else DEFAULT_STAFF_PERMISSIONS
    merged: dict[str, dict[str, bool]] = {k: dict(v) for k, v in base.items()}
    if user.role == UserRole.ADMIN:
        return merged
    raw = user.permissions
    if isinstance(raw, dict):
        for screen, actions in raw.items():
            if screen in merged and isinstance(actions, dict):
                for act, val in actions.items():
                    if act in merged[screen]:
                        merged[screen][act] = bool(val)
    return merged

def resolve_user_allowed_branch_ids(user: User, active_branch_ids: list[int] | None = None) -> list[int]:
    active_set = set(active_branch_ids) if active_branch_ids is not None else None
    if user.role == UserRole.ADMIN:
        if active_branch_ids:
            return sorted(set(active_branch_ids))
        return [1, 2]
    raw = user.allowed_branch_ids
    if isinstance(raw, list) and len(raw) > 0:
        cleaned = sorted({int(x) for x in raw if isinstance(x, int) or str(x).isdigit()})
        if active_set is not None:
            cleaned = [bid for bid in cleaned if bid in active_set]
        if cleaned:
            return cleaned
    if active_set is not None:
        if user.branch_id in active_set:
            return [user.branch_id]
        return sorted(active_set)[:1]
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
        if token_revocation.is_revoked(payload.get("jti")):
            raise credentials_exception
        sub = payload.get("sub")
        if sub is None:
            raise credentials_exception
        user_id = int(sub)
        token_branch_id = payload.get("branch_id")
        token_version = int(payload.get("tv", 1))
    except (InvalidTokenError, ValueError, TypeError):
        raise credentials_exception

    result = await db.execute(
        select(User).options(selectinload(User.branch)).where(User.id == user_id)
    )
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        raise credentials_exception
    if token_version != int(user.token_version or 1):
        raise credentials_exception

    active_ids = list(
        (await db.execute(select(Branch.id).where(Branch.is_active.is_(True)).order_by(Branch.id.asc()))).scalars().all()
    )
    allowed = resolve_user_allowed_branch_ids(user, active_ids)
    if token_branch_id is not None:
        if not isinstance(token_branch_id, int) or token_branch_id not in allowed:
            raise credentials_exception
        if token_branch_id != user.branch_id:
            branch_obj = (
                await db.execute(
                    select(Branch).where(Branch.id == token_branch_id, Branch.is_active.is_(True))
                )
            ).scalar_one_or_none()
            if branch_obj is None:
                raise credentials_exception
            set_committed_value(user, "branch_id", branch_obj.id)
            set_committed_value(user, "branch", branch_obj)

    return user

def require_roles(*allowed_roles: UserRole) -> Callable:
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

def require_permission(screen: str, action: str = "view") -> Callable:
    async def _perm_checker(
        current_user: Annotated[User, Depends(get_current_user)],
    ) -> User:
        if current_user.role == UserRole.ADMIN:
            return current_user
        perms = resolve_user_permissions(current_user)
        if not perms.get(screen, {}).get(action, False):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bu ekran veya işlem için yetkiniz bulunmamaktadır.",
            )
        return current_user

    return _perm_checker

def require_any_permission(*pairs: tuple[str, str]) -> Callable:
    async def _perm_checker(
        current_user: Annotated[User, Depends(get_current_user)],
    ) -> User:
        if current_user.role == UserRole.ADMIN:
            return current_user
        perms = resolve_user_permissions(current_user)
        if not any(perms.get(scr, {}).get(act, False) for scr, act in pairs):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bu ekran veya işlem için yetkiniz bulunmamaktadır.",
            )
        return current_user

    return _perm_checker

CurrentUser = Annotated[User, Depends(get_current_user)]
AdminUser = Annotated[User, Depends(require_roles(UserRole.ADMIN))]
StaffOrAdminUser = Annotated[User, Depends(require_roles(UserRole.ADMIN, UserRole.STAFF))]
