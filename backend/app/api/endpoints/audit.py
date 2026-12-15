# Created by Vioniqa
from datetime import datetime
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select

from app.core.deps import DBSession, require_permission
from app.models.enums import AuditAction, UserRole
from app.models.models import AuditLog, User
from app.schemas.audit import AuditLogListResponse, AuditLogRead

AuditViewer = Annotated[User, Depends(require_permission("audit", "view"))]

router = APIRouter(prefix="/audit-logs", tags=["Audit Logs"])

@router.get("", response_model=AuditLogListResponse)
async def list_audit_logs(
    viewer: AuditViewer,
    db: DBSession,
    action: Optional[AuditAction] = Query(default=None),
    user_id: Optional[int] = Query(default=None),
    entity_type: Optional[str] = Query(default=None),
    entity_id: Optional[str] = Query(default=None),
    date_from: Optional[datetime] = Query(default=None),
    date_to: Optional[datetime] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> AuditLogListResponse:
    filters = []
    if viewer.role != UserRole.ADMIN:
        filters.append(AuditLog.user_id == viewer.id)
    elif user_id is not None:
        filters.append(AuditLog.user_id == user_id)
    if action is not None:
        filters.append(AuditLog.action == action)
    if entity_type:
        filters.append(AuditLog.entity_type == entity_type)
    if entity_id:
        filters.append(AuditLog.entity_id == entity_id)
    if date_from is not None:
        filters.append(AuditLog.created_at >= date_from)
    if date_to is not None:
        filters.append(AuditLog.created_at <= date_to)

    count_stmt = select(func.count(AuditLog.id)).where(*filters)
    total = (await db.execute(count_stmt)).scalar_one()

    stmt = (
        select(AuditLog)
        .where(*filters)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(limit)
        .offset(offset)
    )
    rows = (await db.execute(stmt)).scalars().all()
    return AuditLogListResponse(
        total=total,
        items=[AuditLogRead.model_validate(row) for row in rows],
    )
