# Created by Vioniqa
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.config import settings
from app.core.deps import AdminUser, DBSession
from app.models.enums import AuditAction
from app.models.models import EdmConfig
from app.schemas.edm import EdmConfigRead, EdmConfigUpdate, EdmTestResult
from app.services.edm_ubl import (
    EDM_LIVE_WSDL_URL,
    EDM_TEST_WSDL_URL,
    EDMSoapClient,
)
from app.services.marketplace import validate_safe_external_url

router = APIRouter(prefix="/edm-settings", tags=["EDM e-Fatura Ayarları"])


async def _get_or_create_edm_row(db: AsyncSession) -> EdmConfig:
    row = (
        await db.execute(select(EdmConfig).order_by(EdmConfig.id.asc()))
    ).scalars().first()
    if row is None:
        row = EdmConfig(
            environment="LIVE",
            wsdl_url=EDM_LIVE_WSDL_URL,
        )
        db.add(row)
        await db.flush()
    return row


async def resolve_edm_client(db: AsyncSession) -> tuple[EDMSoapClient, str]:
    row = (
        await db.execute(select(EdmConfig).order_by(EdmConfig.id.asc()))
    ).scalars().first()

    if row is not None and (row.username or "").strip() and (row.password or "").strip():
        default_url = EDM_TEST_WSDL_URL if row.environment == "TEST" else EDM_LIVE_WSDL_URL
        wsdl = (row.wsdl_url or "").strip() or default_url
        return (
            EDMSoapClient(
                wsdl_url=wsdl,
                username=row.username,
                password=row.password,
            ),
            "DATABASE",
        )

    env_client = EDMSoapClient()
    if env_client.is_configured:
        return env_client, "ENV"

    if row is not None:
        default_url = EDM_TEST_WSDL_URL if row.environment == "TEST" else EDM_LIVE_WSDL_URL
        wsdl = (row.wsdl_url or "").strip() or default_url
        return (
            EDMSoapClient(
                wsdl_url=wsdl,
                username=row.username or "",
                password=row.password or "",
            ),
            "NONE",
        )
    return env_client, "NONE"


def _to_read(row: EdmConfig | None, client: EDMSoapClient, source: str) -> EdmConfigRead:
    if source == "ENV":
        return EdmConfigRead(
            environment="TEST" if client.environment == "TEST" else "LIVE",
            wsdl_url=client.wsdl_url,
            username=client.username,
            has_password=bool(client.password),
            is_configured=client.is_configured,
            config_source="ENV",
            last_test_at=row.last_test_at if row else None,
            last_test_ok=row.last_test_ok if row else None,
            last_error=row.last_error if row else None,
        )
    env_val = (row.environment if row else "LIVE")
    if env_val not in ("LIVE", "TEST"):
        env_val = "LIVE"
    default_url = EDM_TEST_WSDL_URL if env_val == "TEST" else EDM_LIVE_WSDL_URL
    wsdl = ((row.wsdl_url if row else None) or "").strip() or default_url
    username = ((row.username if row else None) or "").strip()
    has_pwd = bool((row.password if row else None) and (row.password or "").strip())
    return EdmConfigRead(
        environment=env_val,
        wsdl_url=wsdl,
        username=username,
        has_password=has_pwd,
        is_configured=bool(wsdl and username and has_pwd),
        config_source="DATABASE" if (wsdl and username and has_pwd) else "NONE",
        last_test_at=row.last_test_at if row else None,
        last_test_ok=row.last_test_ok if row else None,
        last_error=row.last_error if row else None,
    )


@router.get("", response_model=EdmConfigRead)
async def get_edm_settings(
    _admin: AdminUser,
    db: DBSession,
) -> EdmConfigRead:
    row = (
        await db.execute(select(EdmConfig).order_by(EdmConfig.id.asc()))
    ).scalars().first()
    client, source = await resolve_edm_client(db)
    return _to_read(row, client, source)


@router.put("", response_model=EdmConfigRead)
async def update_edm_settings(
    payload: EdmConfigUpdate,
    admin: AdminUser,
    db: DBSession,
) -> EdmConfigRead:
    row = await _get_or_create_edm_row(db)
    old_snap = {
        "environment": row.environment,
        "wsdl_url": row.wsdl_url,
        "username": row.username,
        "has_password": bool(row.password),
    }

    if payload.environment is not None:
        row.environment = payload.environment
        if payload.wsdl_url is None:
            row.wsdl_url = (
                EDM_TEST_WSDL_URL if payload.environment == "TEST" else EDM_LIVE_WSDL_URL
            )

    if payload.wsdl_url is not None:
        cleaned_url = payload.wsdl_url.strip()
        if cleaned_url.lower().endswith("?wsdl"):
            cleaned_url = cleaned_url[:-5]
        if cleaned_url:
            try:
                validate_safe_external_url(cleaned_url)
            except ValueError as exc:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=str(exc),
                ) from exc
            row.wsdl_url = cleaned_url
            if payload.environment is None:
                row.environment = "TEST" if "test." in cleaned_url.lower() else "LIVE"
        else:
            row.wsdl_url = (
                EDM_TEST_WSDL_URL if row.environment == "TEST" else EDM_LIVE_WSDL_URL
            )

    if payload.username is not None:
        row.username = payload.username.strip() or None

    if payload.clear_password:
        row.password = None
    elif payload.password is not None and payload.password.strip():
        row.password = payload.password.strip()

    row.last_error = None
    await db.flush()

    await record_audit_log(
        db,
        action=AuditAction.EDM_SETTINGS_UPDATE,
        entity_type="EdmConfig",
        entity_id=row.id,
        user=admin,
        old_values=old_snap,
        new_values={
            "environment": row.environment,
            "wsdl_url": row.wsdl_url,
            "username": row.username,
            "has_password": bool(row.password),
        },
        description=f"EDM e-Fatura entegrasyon ayarları güncellendi ({row.environment})",
    )
    await db.commit()

    client, source = await resolve_edm_client(db)
    return _to_read(row, client, source)


@router.post("/test", response_model=EdmTestResult)
async def test_edm_settings(
    _admin: AdminUser,
    db: DBSession,
) -> EdmTestResult:
    row = await _get_or_create_edm_row(db)
    client, _source = await resolve_edm_client(db)
    now_utc = datetime.now(timezone.utc)
    row.last_test_at = now_utc

    if not client.is_configured:
        msg = "EDM bağlantı bilgileri eksik. Önce kullanıcı adı ve şifreyi kaydedin."
        row.last_test_ok = False
        row.last_error = msg
        await db.commit()
        return EdmTestResult(
            ok=False,
            message=msg,
            environment=client.environment,
            endpoint=client.wsdl_url,
        )

    try:
        validate_safe_external_url(client.wsdl_url)
        ok, msg = await client.test_connection()
        row.last_test_ok = ok
        row.last_error = None if ok else msg
    except Exception as exc:
        ok = False
        msg = str(exc) or "EDM bağlantısı başarısız oldu."
        row.last_test_ok = False
        row.last_error = msg[:500]

    await db.commit()
    return EdmTestResult(
        ok=ok,
        message=msg,
        environment=client.environment,
        endpoint=client.wsdl_url,
    )
