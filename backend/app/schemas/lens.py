# Created by Vioniqa
from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class LensOptionCreate(BaseModel):
    brand_name: str = Field(..., min_length=1, max_length=120)
    model_name: str = Field(..., min_length=1, max_length=160)
    index_code: Optional[str] = Field(default=None, max_length=32)
    default_price: Decimal = Field(default=Decimal("0.00"), ge=0)


class LensOptionUpdate(BaseModel):
    brand_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    model_name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    index_code: Optional[str] = Field(default=None, max_length=32)
    default_price: Optional[Decimal] = Field(default=None, ge=0)
    is_active: Optional[bool] = None


class LensOptionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    brand_name: str
    model_name: str
    index_code: Optional[str] = None
    default_price: Decimal
    is_active: bool
    created_at: datetime
