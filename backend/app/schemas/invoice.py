# Created by Vioniqa
from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import InvoiceStatus

class PurchaseInvoiceItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    line_number: int
    product_id: Optional[int] = None
    brand_id: Optional[int] = None
    brand_name: Optional[str] = None
    brand_short_code: Optional[str] = None
    raw_item_name: str
    seller_item_code: Optional[str] = None
    parsed_model_code: Optional[str] = None
    parsed_color_code: Optional[str] = None
    parsed_ekartman: Optional[str] = None
    parsed_gender: Optional[str] = None
    parsed_category: Optional[str] = None
    custom_sku: Optional[str] = None
    quantity: int
    unit_price_excl_vat: Decimal
    discount_rate: Decimal
    discount_amount: Decimal
    vat_rate: Decimal
    vat_amount: Decimal
    net_cost_price: Decimal
    suggested_sale_price: Decimal
    final_sale_price: Decimal
    line_total: Decimal

class PurchaseInvoiceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    branch_id: int = 1
    branch_name: Optional[str] = None
    invoice_uuid: str
    invoice_number: str
    supplier_id: int
    supplier_name: Optional[str] = None
    supplier_vkn: Optional[str] = None
    supplier_phone: Optional[str] = None
    supplier_tax_office: Optional[str] = None
    supplier_address: Optional[str] = None
    supplier_is_registered: bool = True
    invoice_date: date
    currency_code: str
    subtotal_amount: Decimal
    discount_total: Decimal
    tax_total: Decimal
    total_amount: Decimal
    status: InvoiceStatus
    source: str
    notes: Optional[str] = None
    approved_at: Optional[datetime] = None
    created_at: datetime
    auto_created_supplier: bool = False
    auto_created_brands: list[str] = Field(default_factory=list)
    items: list[PurchaseInvoiceItemRead] = Field(default_factory=list)

class InvoiceApproveLineOverride(BaseModel):
    item_id: int
    skip: bool = False
    brand_id: Optional[int] = None
    parsed_model_code: Optional[str] = Field(default=None, max_length=80)
    parsed_color_code: Optional[str] = Field(default=None, max_length=50)
    parsed_ekartman: Optional[str] = Field(default=None, max_length=32)
    parsed_gender: Optional[str] = Field(default=None, max_length=20)
    parsed_category: Optional[str] = Field(default=None, max_length=30)
    custom_sku: Optional[str] = Field(default=None, max_length=64)
    final_sale_price: Optional[Decimal] = Field(default=None, ge=0, le=Decimal("9999999999.99"))

class InvoiceApproveRequest(BaseModel):
    items: list[InvoiceApproveLineOverride] = Field(default_factory=list)
    target_branch_id: Optional[int] = Field(default=None, ge=1)
    notes: Optional[str] = None

class EDMFetchRequest(BaseModel):
    start_date: date
    end_date: date
    direction: str = "IN"
    limit: int = Field(default=30, ge=1, le=100)


class EDMStatusRead(BaseModel):
    configured: bool
    environment: str
    endpoint: str
    username: str


class EDMInvoicePreviewItem(BaseModel):
    invoice_uuid: str
    invoice_number: str
    issue_date: str
    sender_vkn: str
    supplier_name: str
    customer_name: str
    payable_amount: Decimal
    currency_code: str
    direction: str
    profile_id: Optional[str] = None
    status: Optional[str] = None
    already_imported: bool = False


class EDMImportUUIDsRequest(BaseModel):
    uuids: list[str] = Field(..., min_length=1, max_length=30)
    direction: str = "IN"
    auto_approve: bool = False


class EDMPreviewHtmlRequest(BaseModel):
    invoice_uuid: str = Field(..., min_length=6, max_length=80)
    direction: str = "IN"


class InvoiceHtmlPreviewRead(BaseModel):
    invoice_number: Optional[str] = None
    invoice_uuid: Optional[str] = None
    html: str
