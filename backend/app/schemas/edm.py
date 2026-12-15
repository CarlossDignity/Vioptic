# Created by Vioniqa
from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class EdmConfigRead(BaseModel):
    environment: Literal["LIVE", "TEST"] = "LIVE"
    wsdl_url: str = ""
    username: str = ""
    has_password: bool = False
    is_configured: bool = False
    config_source: Literal["DATABASE", "ENV", "NONE"] = "NONE"
    last_test_at: Optional[datetime] = None
    last_test_ok: Optional[bool] = None
    last_error: Optional[str] = None


class EdmConfigUpdate(BaseModel):
    environment: Optional[Literal["LIVE", "TEST"]] = None
    wsdl_url: Optional[str] = Field(default=None, max_length=500)
    username: Optional[str] = Field(default=None, max_length=255)
    password: Optional[str] = Field(default=None, max_length=500)
    clear_password: bool = False


class EdmTestResult(BaseModel):
    ok: bool
    message: str
    environment: str
    endpoint: str
