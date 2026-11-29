# Created by Vioniqa
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.core.audit import model_to_dict, record_audit_log
from app.core.config import settings
from app.core.deps import (
    AdminUser,
    CurrentUser,
    DBSession,
    oauth2_scheme,
    require_permission,
    resolve_user_allowed_branch_ids,
    resolve_user_permissions,
)
from app.core.security import create_access_token, decode_access_token, hash_password, verify_password
from app.core.security_guard import login_guard, token_revocation
from app.models.enums import AuditAction, UserRole
from app.models.models import Branch, User
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    PublicBranchItem,
    ResetPasswordRequest,
    SwitchBranchRequest,
    TokenResponse,
    UpdateUserBranchesRequest,
    UpdateUserPermissionsRequest,
    UserCreate,
    UserRead,
)
from app.schemas.common import MessageResponse

UsersViewer = Annotated[User, Depends(require_permission("users", "view"))]
UsersManager = Annotated[User, Depends(require_permission("users", "manage"))]

router = APIRouter(prefix="/auth", tags=["Auth & Users"])

async def _get_active_branches(db: DBSession) -> list[Branch]:
    return list(
        (
            await db.execute(
                select(Branch).where(Branch.is_active.is_(True)).order_by(Branch.id.asc())
            )
        ).scalars().all()
    )

def _to_user_read(
    user: User,
    active_branch_ids: list[int] | None = None,
    override_branch: Branch | None = None,
) -> UserRead:
    allowed = resolve_user_allowed_branch_ids(user, active_branch_ids)
    effective_branch = override_branch or user.branch
    effective_branch_id = override_branch.id if override_branch else user.branch_id
    return UserRead(
        id=user.id,
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        branch_id=effective_branch_id,
        branch_name=effective_branch.name if effective_branch else f"Şube {effective_branch_id}",
        allowed_branch_ids=allowed,
        permissions=resolve_user_permissions(user),
        is_active=user.is_active,
        last_login_at=user.last_login_at,
        created_at=user.created_at,
    )

def _client_ip(request: Request | None) -> str:
    if request is None:
        return "unknown"
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"

async def _authenticate_and_issue_token(
    db: DBSession,
    username: str,
    password: str,
    selected_branch_id: int | None = None,
    client_ip: str = "unknown",
) -> TokenResponse:
    allowed_try, retry_sec = login_guard.check_allowed(client_ip, username)
    if not allowed_try:
        mins = max(1, (retry_sec + 59) // 60)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Çok fazla hatalı giriş denemesi. Lütfen {mins} dakika sonra tekrar deneyin.",
            headers={"Retry-After": str(retry_sec)},
        )

    normalized = username.strip().lower()
    result = await db.execute(
        select(User)
        .options(selectinload(User.branch))
        .where(or_(func.lower(User.username) == normalized, func.lower(User.email) == normalized))
    )
    user = result.scalar_one_or_none()
    if user is None or not verify_password(password, user.hashed_password):
        remaining = login_guard.record_failure(client_ip, username)
        await record_audit_log(
            db,
            action=AuditAction.LOGIN,
            entity_type="User",
            entity_id=user.id if user else None,
            user=user,
            new_values={"status": "FAILED", "username_attempted": username, "ip": client_ip},
            description=f"Başarısız giriş denemesi: {username} (IP: {client_ip}, kalan hak: {remaining})",
        )
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Kullanıcı adı veya şifre hatalı.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Kullanıcı hesabı pasif durumda.",
        )

    login_guard.record_success(client_ip, username)

    active_branches = await _get_active_branches(db)
    branch_map = {b.id: b for b in active_branches}
    active_ids = list(branch_map.keys())
    allowed = resolve_user_allowed_branch_ids(user, active_ids)

    if selected_branch_id is not None and selected_branch_id in allowed and selected_branch_id in branch_map:
        effective_branch_id = selected_branch_id
    elif user.branch_id in allowed and user.branch_id in branch_map:
        effective_branch_id = user.branch_id
    else:
        effective_branch_id = allowed[0]

    effective_branch = branch_map.get(effective_branch_id) or user.branch

    previous_login = user.last_login_at.isoformat() if user.last_login_at else None
    user.last_login_at = datetime.now(timezone.utc)

    await record_audit_log(
        db,
        action=AuditAction.LOGIN,
        entity_type="User",
        entity_id=user.id,
        user=user,
        old_values={"last_login_at": previous_login},
        new_values={
            "last_login_at": user.last_login_at.isoformat(),
            "role": user.role.value,
            "branch_id": effective_branch_id,
            "requested_branch_id": selected_branch_id,
        },
        description=f"{user.username} sisteme giriş yaptı ({effective_branch.name if effective_branch else effective_branch_id}).",
    )
    await db.commit()
    refreshed = (
        await db.execute(
            select(User).options(selectinload(User.branch)).where(User.id == user.id)
        )
    ).scalar_one()

    token = create_access_token(
        subject=refreshed.id,
        role=refreshed.role.value,
        extra_claims={"branch_id": effective_branch_id},
    )
    return TokenResponse(
        access_token=token,
        expires_in_minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES,
        user=_to_user_read(refreshed, active_ids, override_branch=effective_branch),
    )

@router.get("/branches", response_model=list[PublicBranchItem])
async def list_public_branches(db: DBSession) -> list[PublicBranchItem]:
    branches = await _get_active_branches(db)
    return [PublicBranchItem.model_validate(b) for b in branches]

@router.post("/login", response_model=TokenResponse)
async def login_form(
    request: Request,
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    db: DBSession,
) -> TokenResponse:
    return await _authenticate_and_issue_token(
        db, form_data.username, form_data.password, client_ip=_client_ip(request)
    )

@router.post("/login/json", response_model=TokenResponse)
async def login_json(
    request: Request,
    payload: LoginRequest,
    db: DBSession,
) -> TokenResponse:
    return await _authenticate_and_issue_token(
        db,
        payload.username,
        payload.password,
        selected_branch_id=payload.branch_id,
        client_ip=_client_ip(request),
    )

@router.post("/switch-branch", response_model=TokenResponse)
async def switch_branch(
    payload: SwitchBranchRequest,
    current_user: CurrentUser,
    db: DBSession,
) -> TokenResponse:
    active_branches = await _get_active_branches(db)
    branch_map = {b.id: b for b in active_branches}
    active_ids = list(branch_map.keys())
    allowed = resolve_user_allowed_branch_ids(current_user, active_ids)

    if payload.branch_id not in allowed or payload.branch_id not in branch_map:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu şubeye geçiş yetkiniz bulunmamaktadır.",
        )

    target_branch = branch_map[payload.branch_id]
    token = create_access_token(
        subject=current_user.id,
        role=current_user.role.value,
        extra_claims={"branch_id": target_branch.id},
    )
    return TokenResponse(
        access_token=token,
        expires_in_minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES,
        user=_to_user_read(current_user, active_ids, override_branch=target_branch),
    )

@router.post("/logout", response_model=MessageResponse)
async def logout(
    token: Annotated[str, Depends(oauth2_scheme)],
    current_user: CurrentUser,
    db: DBSession,
) -> MessageResponse:
    try:
        payload = decode_access_token(token)
        token_revocation.revoke(payload.get("jti") or "", payload.get("exp"))
    except Exception:
        pass
    await record_audit_log(
        db,
        action=AuditAction.LOGOUT,
        entity_type="User",
        entity_id=current_user.id,
        user=current_user,
        description=f"{current_user.username} sistemden çıkış yaptı (oturum iptal edildi).",
    )
    await db.commit()
    return MessageResponse(message="Başarıyla çıkış yapıldı.")

@router.post("/change-password", response_model=MessageResponse)
async def change_own_password(
    payload: ChangePasswordRequest,
    current_user: CurrentUser,
    db: DBSession,
) -> MessageResponse:
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mevcut şifreniz hatalı.",
        )
    current_user.hashed_password = hash_password(payload.new_password)
    await record_audit_log(
        db,
        action=AuditAction.USER_CREATE,
        entity_type="User",
        entity_id=current_user.id,
        user=current_user,
        description=f"{current_user.username} kendi şifresini güncelledi.",
    )
    await db.commit()
    return MessageResponse(message="Şifreniz başarıyla güncellendi.")

@router.patch("/users/{user_id}/password", response_model=MessageResponse)
async def admin_reset_password(
    user_id: int,
    payload: ResetPasswordRequest,
    admin: AdminUser,
    db: DBSession,
) -> MessageResponse:
    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kullanıcı bulunamadı.")
    target.hashed_password = hash_password(payload.new_password)
    await record_audit_log(
        db,
        action=AuditAction.USER_CREATE,
        entity_type="User",
        entity_id=target.id,
        user=admin,
        description=f"{admin.username}, {target.username} kullanıcısının şifresini sıfırladı.",
    )
    await db.commit()
    return MessageResponse(message=f"{target.full_name} için yeni şifre kaydedildi.")

@router.get("/me", response_model=UserRead)
async def get_me(current_user: CurrentUser, db: DBSession) -> UserRead:
    active_ids = [b.id for b in await _get_active_branches(db)]
    return _to_user_read(current_user, active_ids)

@router.get("/users", response_model=list[UserRead])
async def list_users(
    _admin: UsersViewer,
    db: DBSession,
) -> list[UserRead]:
    active_ids = [b.id for b in await _get_active_branches(db)]
    result = await db.execute(
        select(User).options(selectinload(User.branch)).order_by(User.branch_id.asc(), User.id.asc())
    )
    users = result.scalars().all()
    return [_to_user_read(u, active_ids) for u in users]

@router.post("/users", response_model=UserRead, status_code=status.HTTP_201_CREATED)
async def create_user(
    payload: UserCreate,
    admin: UsersManager,
    db: DBSession,
) -> UserRead:
    existing = await db.execute(
        select(User).where(
            or_(User.username == payload.username, User.email == payload.email)
        )
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu kullanıcı adı veya e-posta adresi zaten kayıtlı.",
        )

    active_branches = await _get_active_branches(db)
    valid_ids = {b.id for b in active_branches}
    allowed_ids = (
        sorted({bid for bid in payload.allowed_branch_ids if bid in valid_ids})
        if payload.allowed_branch_ids
        else []
    )
    if payload.role == UserRole.ADMIN:
        allowed_ids = sorted(valid_ids)
    elif not allowed_ids:
        if payload.branch_id not in valid_ids:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Seçilen şube bulunamadı.",
            )
        allowed_ids = [payload.branch_id]

    primary_branch_id = payload.branch_id if payload.branch_id in allowed_ids else allowed_ids[0]
    branch = next((b for b in active_branches if b.id == primary_branch_id), None)
    if branch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Seçilen şube bulunamadı.",
        )

    new_user = User(
        username=payload.username.strip(),
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
        branch_id=branch.id,
        allowed_branch_ids=allowed_ids,
        permissions=payload.permissions,
        is_active=True,
    )
    db.add(new_user)
    await db.flush()

    await record_audit_log(
        db,
        action=AuditAction.USER_CREATE,
        entity_type="User",
        entity_id=new_user.id,
        user=admin,
        new_values=model_to_dict(new_user),
        description=f"Yeni kullanıcı oluşturuldu: {new_user.username} ({new_user.role.value}, şubeler: {allowed_ids})",
    )
    await db.commit()
    refreshed = (
        await db.execute(
            select(User).options(selectinload(User.branch)).where(User.id == new_user.id)
        )
    ).scalar_one()
    return _to_user_read(refreshed, sorted(valid_ids))

@router.patch("/users/{user_id}/branches", response_model=UserRead)
async def update_user_branches(
    user_id: int,
    payload: UpdateUserBranchesRequest,
    admin: UsersManager,
    db: DBSession,
) -> UserRead:
    active_branches = await _get_active_branches(db)
    valid_ids = {b.id for b in active_branches}
    cleaned = sorted({bid for bid in payload.allowed_branch_ids if bid in valid_ids})
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="En az bir geçerli şube seçilmelidir.",
        )

    user = (
        await db.execute(
            select(User).options(selectinload(User.branch)).where(User.id == user_id)
        )
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kullanıcı bulunamadı.")

    old_allowed = resolve_user_allowed_branch_ids(user, sorted(valid_ids))
    user.allowed_branch_ids = cleaned
    if user.branch_id not in cleaned:
        user.branch_id = cleaned[0]

    await record_audit_log(
        db,
        action=AuditAction.USER_CREATE,
        entity_type="User",
        entity_id=user.id,
        user=admin,
        old_values={"allowed_branch_ids": old_allowed},
        new_values={"allowed_branch_ids": cleaned},
        description=f"{user.username} şube yetkileri güncellendi: {cleaned}",
    )
    await db.commit()
    refreshed = (
        await db.execute(
            select(User).options(selectinload(User.branch)).where(User.id == user.id)
        )
    ).scalar_one()
    return _to_user_read(refreshed, sorted(valid_ids))

@router.patch("/users/{user_id}/permissions", response_model=UserRead)
async def update_user_permissions(
    user_id: int,
    payload: UpdateUserPermissionsRequest,
    admin: UsersManager,
    db: DBSession,
) -> UserRead:
    active_branches = await _get_active_branches(db)
    valid_ids = {b.id for b in active_branches}

    user = (
        await db.execute(
            select(User).options(selectinload(User.branch)).where(User.id == user_id)
        )
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kullanıcı bulunamadı.")
    if user.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Yönetici (ADMIN) hesapları tüm ekran ve işlemlere tam yetkilidir.",
        )

    old_perms = resolve_user_permissions(user)
    user.permissions = payload.permissions
    new_perms = resolve_user_permissions(user)
    user.permissions = new_perms

    await record_audit_log(
        db,
        action=AuditAction.USER_CREATE,
        entity_type="User",
        entity_id=user.id,
        user=admin,
        old_values={"permissions": old_perms},
        new_values={"permissions": new_perms},
        description=f"{user.username} ekran/işlem yetki matrisi güncellendi.",
    )
    await db.commit()
    refreshed = (
        await db.execute(
            select(User).options(selectinload(User.branch)).where(User.id == user.id)
        )
    ).scalar_one()
    return _to_user_read(refreshed, sorted(valid_ids))
