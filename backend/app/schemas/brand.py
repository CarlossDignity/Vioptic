# Created by Vioniqa
from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import RoundingRule

class BrandCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    short_code: str = Field(..., min_length=1, max_length=16)
    profit_margin_percent: Decimal = Field(default=Decimal("30.00"), ge=0, le=500)
    rounding_rule: RoundingRule = RoundingRule.NONE
    aliases: Optional[list[str]] = None

class BrandUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    short_code: Optional[str] = Field(default=None, min_length=1, max_length=16)
    profit_margin_percent: Optional[Decimal] = Field(default=None, ge=0, le=500)
    rounding_rule: Optional[RoundingRule] = None
    aliases: Optional[list[str]] = None
    is_active: Optional[bool] = None
    recalculate_product_prices: bool = False

class BrandRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    short_code: str
    profit_margin_percent: Decimal
    rounding_rule: RoundingRule
    aliases: Optional[list[str]] = None
    is_active: bool
    supplier_ids: list[int] = Field(default_factory=list)
    created_at: datetime
