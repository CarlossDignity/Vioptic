from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.audit import AuditContextMiddleware
from app.core.config import settings
from app.core.database import engine
from app.schemas.common import HealthResponse


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Startup hooks (DB migrations are managed via Alembic)
    yield
    await engine.dispose()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "Renk Optik — EDM Bilişim UBL-TR e-Fatura entegrasyonlu "
        "Optik Stok, Barkod, Dijital Müşteri Satış Formu (POS) ve Kasa Defteri ERP API"
    ),
    lifespan=lifespan,
)

# Middleware: capture IP / User-Agent for AuditLog
app.add_middleware(AuditContextMiddleware)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api/v1")


@app.get("/health", response_model=HealthResponse, tags=["System"])
async def health_check() -> HealthResponse:
    return HealthResponse(
        status="ok",
        app_name=settings.APP_NAME,
        store_name=settings.STORE_NAME,
        version=settings.APP_VERSION,
        environment=settings.ENVIRONMENT,
    )
