from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Renk Optik ERP API"
    APP_VERSION: str = "0.1.0"
    STORE_NAME: str = "Renk Optik"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # Database: SQLite default for local dev/testing, PostgreSQL via env in production
    DATABASE_URL: str = "sqlite+aiosqlite:///./renk_optik.db"

    # Security / JWT
    SECRET_KEY: str = "renk-optik-dev-secret-key-change-in-production-min-32-chars"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480  # 8 hours (full store shift)

    # CORS
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    # EDM Bilişim SOAP/WCF API (optional; XML upload works without credentials)
    EDM_SOAP_WSDL_URL: str = ""
    EDM_USERNAME: str = ""
    EDM_PASSWORD: str = ""

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
