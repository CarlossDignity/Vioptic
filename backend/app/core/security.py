# Created by Vioniqa
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Any
from uuid import uuid4

import bcrypt
import jwt
from jwt import InvalidTokenError

from app.core.config import settings

def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    hashed = bcrypt.hashpw(plain_password.encode("utf-8"), salt)
    return hashed.decode("utf-8")

@lru_cache(maxsize=1)
def get_dummy_password_hash() -> str:
    return hash_password("vioniqa-timing-guard-placeholder")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except (ValueError, TypeError):
        return False

def create_access_token(
    subject: str | int,
    role: str,
    expires_delta: timedelta | None = None,
    expires_at: datetime | None = None,
    token_version: int = 1,
    extra_claims: dict[str, Any] | None = None,
) -> str:
    now = datetime.now(timezone.utc)
    max_expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    if expires_at is not None:
        candidate = expires_at if expires_at.tzinfo else expires_at.replace(tzinfo=timezone.utc)
        expire = min(candidate, max_expire)
    else:
        expire = max_expire
    payload: dict[str, Any] = {
        "sub": str(subject),
        "role": role,
        "tv": int(token_version),
        "iat": now,
        "exp": expire,
        "jti": str(uuid4()),
    }
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)

def decode_access_token(token: str) -> dict[str, Any]:
    return jwt.decode(
        token,
        settings.SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
    )

__all__ = [
    "hash_password",
    "get_dummy_password_hash",
    "verify_password",
    "create_access_token",
    "decode_access_token",
    "InvalidTokenError",
]
