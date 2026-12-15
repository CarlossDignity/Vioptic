# Created by Vioniqa
from functools import lru_cache
from typing import List, Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_DEV_SECRET_KEY = "renk-optik-dev-secret-key-change-in-production-min-32-chars"
_KNOWN_WEAK_SECRETS = {
    DEFAULT_DEV_SECRET_KEY,
    "change-me-in-production-renk-optik-super-secret-key",
    "secret",
    "changeme",
}

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Renk Optik ERP API"
    APP_VERSION: str = "0.1.0"
    STORE_NAME: str = "Renk Optik"
    ENVIRONMENT: Literal["development", "staging", "production"] = "development"
    DEBUG: bool = True

    DATABASE_URL: str = "sqlite+aiosqlite:///./renk_optik.db"

    SECRET_KEY: str = DEFAULT_DEV_SECRET_KEY
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    EDM_SOAP_WSDL_URL: str = ""
    EDM_USERNAME: str = ""
    EDM_PASSWORD: str = ""

    SEED_ADMIN_PASSWORD: str = ""
    SEED_STAFF_PASSWORD: str = ""
    SEED_MELEK_PASSWORD: str = ""

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")

    @property
    def is_development(self) -> bool:
        return self.ENVIRONMENT == "development"

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"

    def validate_production_security(self) -> None:
        if self.is_development:
            return
        key = (self.SECRET_KEY or "").strip()
        if len(key) < 32 or key in _KNOWN_WEAK_SECRETS:
            raise RuntimeError(
                "GÜVENLİK HATASI: Canlı/staging ortamda güçlü ve en az "
                "32 karakterlik benzersiz bir SECRET_KEY tanımlanmalıdır."
            )
        if any(origin == "*" for origin in self.cors_origins_list):
            raise RuntimeError(
                "GÜVENLİK HATASI: Canlı/staging ortamda CORS_ORIGINS için '*' kullanılamaz."
            )

@lru_cache
def get_settings() -> Settings:
    return Settings()

settings = get_settings()
