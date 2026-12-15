# Created by Vioniqa
from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import SaleStatus

MAX_MONEY = Decimal("9999999999.99")

class SalesFormItemCreate(BaseModel):
    product_id: int
    quantity: int = Field(default=1, ge=1, le=10000)
    unit_sale_price: Optional[Decimal] = Field(default=None, ge=0, le=MAX_MONEY)
    lens_info: Optional[str] = Field(default=None, max_length=255)
    lens_price: Decimal = Field(default=Decimal("0.00"), ge=0, le=MAX_MONEY)

class SalesFormCreate(BaseModel):
    patient_id: Optional[int] = None
    customer_name: str = Field(..., min_length=2, max_length=150)
    customer_phone: Optional[str] = Field(default=None, max_length=30)
    customer_address: Optional[str] = Field(default=None, max_length=255)
    has_glasses_rx: bool = False
    has_lens_rx: bool = False
    prescription_data: Optional[dict[str, Any]] = None
    prescription_notes: Optional[str] = None
    cash_amount: Decimal = Field(default=Decimal("0.00"), ge=0, le=MAX_MONEY)
    card_amount: Decimal = Field(default=Decimal("0.00"), ge=0, le=MAX_MONEY)
    items: list[SalesFormItemCreate] = Field(..., min_length=1)

class SalesFormCancelRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=300)

class SalesFormUpdate(BaseModel):
    customer_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    customer_phone: Optional[str] = Field(default=None, max_length=30)
    customer_address: Optional[str] = Field(default=None, max_length=255)
    prescription_notes: Optional[str] = None
    lens_info: Optional[str] = Field(default=None, max_length=255)
    lens_price: Optional[Decimal] = Field(default=None, ge=0, le=MAX_MONEY)
    cash_amount: Optional[Decimal] = Field(default=None, ge=0, le=MAX_MONEY)
    card_amount: Optional[Decimal] = Field(default=None, ge=0, le=MAX_MONEY)

class SalesFormItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    brand_id: int
    brand_name: Optional[str] = None
    product_name_snapshot: Optional[str] = None
    barcode_snapshot: Optional[str] = None
    lens_info: Optional[str] = None
    lens_price: Decimal = Decimal("0.00")
    quantity: int
    unit_sale_price: Decimal
    line_total: Decimal

class SalesFormRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    branch_id: int = 1
    branch_name: Optional[str] = None
    patient_id: Optional[int] = None
    form_no: str
    customer_name: str
    customer_phone: Optional[str] = None
    customer_address: Optional[str] = None
    prescription_notes: Optional[str] = None
    staff_id: int
    staff_name: Optional[str] = None
    cash_amount: Decimal
    card_amount: Decimal
    total_amount: Decimal
    status: SaleStatus
    cancel_reason: Optional[str] = None
    cancelled_at: Optional[datetime] = None
    created_at: datetime
    items: list[SalesFormItemRead] = Field(default_factory=list)
