# Created by Vioniqa
from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

class SupplierBase(BaseModel):
    vkn: str = Field(..., min_length=10, max_length=11)
    name: str = Field(..., min_length=2, max_length=255)
    tax_office: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None

class SupplierCreate(SupplierBase):
    brand_ids: list[int] = Field(default_factory=list)

class SupplierUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    tax_office: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None

class SupplierRead(SupplierBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    is_active: bool
    brand_ids: list[int] = Field(default_factory=list)
    last_invoice_date: Optional[date] = None
    created_at: datetime
