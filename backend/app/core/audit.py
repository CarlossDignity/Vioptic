from collections.abc import Callable
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from functools import wraps
from typing import Any

from fastapi import Request
from sqlalchemy import inspect as sa_inspect
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.middleware.base import BaseHTTPMiddleware

from app.models.enums import AuditAction
from app.models.models import AuditLog, User

SENSITIVE_FIELDS = frozenset({"hashed_password", "password", "raw_xml"})


@dataclass
class RequestAuditContext:
    ip_address: str | None = None
    user_agent: str | None = None


_audit_request_ctx: ContextVar[RequestAuditContext] = ContextVar(
    "audit_request_ctx",
    default=RequestAuditContext(),
)


def get_audit_request_context() -> RequestAuditContext:
    return _audit_request_ctx.get()


class AuditContextMiddleware(BaseHTTPMiddleware):
    """Captures client IP and User-Agent into ContextVar for automatic AuditLog enrichment."""

    async def dispatch(self, request: Request, call_next):
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            ip_address = forwarded_for.split(",")[0].strip()
        elif request.client:
            ip_address = request.client.host
        else:
            ip_address = None

        user_agent = request.headers.get("user-agent")
        token = _audit_request_ctx.set(
            RequestAuditContext(
                ip_address=ip_address,
                user_agent=user_agent[:512] if user_agent else None,
            )
        )
        try:
            return await call_next(request)
        finally:
            _audit_request_ctx.reset(token)


def to_json_safe(value: Any) -> Any:
    """Recursively convert Python / SQLAlchemy values to JSON-serializable primitives."""
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, dict):
        return {
            str(k): to_json_safe(v)
            for k, v in value.items()
            if str(k) not in SENSITIVE_FIELDS
        }
    if isinstance(value, (list, tuple, set)):
        return [to_json_safe(v) for v in value]
    return str(value)


def model_to_dict(instance: Any, exclude: set[str] | None = None) -> dict[str, Any]:
    """Serialize a SQLAlchemy ORM instance's column attributes to a JSON-safe dict."""
    excluded = set(SENSITIVE_FIELDS) | (exclude or set())
    mapper = sa_inspect(instance).mapper
    result: dict[str, Any] = {}
    for col in mapper.column_attrs:
        key = col.key
        if key in excluded:
            continue
        result[key] = to_json_safe(getattr(instance, key, None))
    return result


def compute_diff(
    old_values: dict[str, Any] | None,
    new_values: dict[str, Any] | None,
) -> dict[str, dict[str, Any]] | None:
    """Compute a field-level diff `{field: {'old': ..., 'new': ...}}`."""
    safe_old = to_json_safe(old_values) if old_values is not None else None
    safe_new = to_json_safe(new_values) if new_values is not None else None

    if safe_old is None and safe_new is None:
        return None
    if safe_old is None:
        return {k: {"old": None, "new": v} for k, v in safe_new.items()}
    if safe_new is None:
        return {k: {"old": v, "new": None} for k, v in safe_old.items()}

    diff: dict[str, dict[str, Any]] = {}
    all_keys = set(safe_old.keys()) | set(safe_new.keys())
    for key in sorted(all_keys):
        old_val = safe_old.get(key)
        new_val = safe_new.get(key)
        if old_val != new_val:
            diff[key] = {"old": old_val, "new": new_val}
    return diff or None


async def record_audit_log(
    db: AsyncSession,
    *,
    action: AuditAction,
    entity_type: str,
    entity_id: str | int | None = None,
    user: User | None = None,
    user_id: int | None = None,
    username_snapshot: str | None = None,
    old_values: dict[str, Any] | None = None,
    new_values: dict[str, Any] | None = None,
    description: str | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> AuditLog:
    """Persist an AuditLog entry inside the active SQLAlchemy session."""
    ctx = get_audit_request_context()
    resolved_user_id = user.id if user is not None else user_id
    resolved_username = user.username if user is not None else username_snapshot

    safe_old = to_json_safe(old_values) if old_values is not None else None
    safe_new = to_json_safe(new_values) if new_values is not None else None
    diff = compute_diff(safe_old, safe_new)

    entry = AuditLog(
        user_id=resolved_user_id,
        username_snapshot=resolved_username,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        old_values=safe_old,
        new_values=safe_new,
        diff=diff,
        ip_address=ip_address or ctx.ip_address,
        user_agent=user_agent or ctx.user_agent,
        description=description,
    )
    db.add(entry)
    await db.flush()
    return entry


def audit_action(
    action: AuditAction,
    entity_type: str,
    *,
    entity_id_getter: Callable[[Any], str | int | None] | None = None,
    new_values_getter: Callable[[Any], dict[str, Any] | None] | None = None,
    description: str | None = None,
):
    """
    Decorator for FastAPI endpoints or async service functions that automatically
    records an AuditLog entry upon successful execution.

    Expects `db: AsyncSession` and optionally `current_user: User` in keyword arguments.
    """

    def decorator(func: Callable):
        @wraps(func)
        async def wrapper(*args, **kwargs):
            result = await func(*args, **kwargs)
            db: AsyncSession | None = kwargs.get("db")
            user: User | None = kwargs.get("current_user")

            if db is not None:
                entity_id = None
                if entity_id_getter is not None:
                    entity_id = entity_id_getter(result)
                elif hasattr(result, "id"):
                    entity_id = getattr(result, "id")
                elif isinstance(result, dict) and "id" in result:
                    entity_id = result["id"]

                new_values = None
                if new_values_getter is not None:
                    new_values = new_values_getter(result)
                elif hasattr(result, "model_dump"):
                    new_values = result.model_dump()

                await record_audit_log(
                    db,
                    action=action,
                    entity_type=entity_type,
                    entity_id=entity_id,
                    user=user,
                    new_values=new_values,
                    description=description,
                )
                await db.commit()
            return result

        return wrapper

    return decorator
