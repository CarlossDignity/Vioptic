# Created by Vioniqa
from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.sale import SalesFormRead

class PatientCreate(BaseModel):
    first_name: str = Field(..., min_length=1, max_length=80)
    last_name: str = Field(default="", max_length=80)
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=255)
    has_glasses_rx: bool = False
    has_lens_rx: bool = False
    prescription_data: Optional[dict[str, Any]] = None
    notes: Optional[str] = None

class PatientUpdate(BaseModel):
    first_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    last_name: Optional[str] = Field(default=None, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=255)
    has_glasses_rx: Optional[bool] = None
    has_lens_rx: Optional[bool] = None
    prescription_data: Optional[dict[str, Any]] = None
    notes: Optional[str] = None

class PatientRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    branch_id: int
    branch_name: Optional[str] = None
    first_name: str
    last_name: str
    full_name: str
    phone: Optional[str] = None
    address: Optional[str] = None
    has_glasses_rx: bool
    has_lens_rx: bool
    prescription_data: Optional[dict[str, Any]] = None
    notes: Optional[str] = None
    sales_count: int = 0
    total_spent: Decimal = Decimal("0.00")
    last_visit_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

class PatientDetailRead(PatientRead):
    sales: list[SalesFormRead] = Field(default_factory=list)
