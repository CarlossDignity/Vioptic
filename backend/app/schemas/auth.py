# Created by Vioniqa
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.enums import UserRole

class LoginRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=50)
    password: str = Field(..., min_length=4, max_length=128)
    branch_id: Optional[int] = Field(default=None, ge=1)

class SwitchBranchRequest(BaseModel):
    branch_id: int = Field(..., ge=1)

class UpdateUserBranchesRequest(BaseModel):
    allowed_branch_ids: list[int] = Field(..., min_length=1)

class UpdateUserPermissionsRequest(BaseModel):
    permissions: dict[str, dict[str, bool]]

class UserActiveUpdate(BaseModel):
    is_active: bool

class ResetPasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=8, max_length=128)

class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=4, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)

class PublicBranchItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str

class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: EmailStr
    full_name: str
    role: UserRole
    branch_id: int = 1
    branch_name: Optional[str] = None
    allowed_branch_ids: list[int] = Field(default_factory=lambda: [1])
    permissions: dict[str, dict[str, bool]] = Field(default_factory=dict)
    is_active: bool
    last_login_at: Optional[datetime] = None
    created_at: datetime

class UserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)
    role: UserRole = UserRole.STAFF
    branch_id: int = Field(default=1, ge=1)
    allowed_branch_ids: Optional[list[int]] = None
    permissions: Optional[dict[str, dict[str, bool]]] = None

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    user: UserRead
