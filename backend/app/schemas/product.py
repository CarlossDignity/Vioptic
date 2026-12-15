# Created by Vioniqa
from datetime import datetime
from decimal import Decimal
import re
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import BarcodeType, MarketplaceSyncStatus, ProductCategory

MAX_MONEY = Decimal("9999999999.99")
_BARCODE_RE = re.compile(r"^[A-Za-z0-9\-_.]{1,32}$")

class ProductCreate(BaseModel):
    barcode: Optional[str] = Field(default=None, max_length=32)
    barcode_type: BarcodeType = BarcodeType.EAN13
    custom_sku: Optional[str] = Field(default=None, max_length=64)
    brand_id: int
    supplier_id: Optional[int] = None
    category: ProductCategory = ProductCategory.SUNGLASSES
    name: Optional[str] = Field(default=None, max_length=255)
    model_code: str = Field(..., min_length=1, max_length=80)
    color_code: Optional[str] = Field(default=None, max_length=50)
    ekartman: Optional[str] = Field(default=None, max_length=32)
    net_cost_price: Decimal = Field(default=Decimal("0.00"), ge=0, le=MAX_MONEY)
    vat_rate: Decimal = Field(default=Decimal("20.00"), ge=0, le=100)
    sale_price: Optional[Decimal] = Field(default=None, ge=0, le=MAX_MONEY)
    stock_quantity: int = Field(default=1, ge=0, le=1000000)
    is_manual_price: bool = False

    gtin: Optional[str] = Field(default=None, max_length=32)
    gender: Optional[str] = Field(default=None, max_length=20)
    frame_material: Optional[str] = Field(default=None, max_length=64)
    frame_shape: Optional[str] = Field(default=None, max_length=64)
    lens_color: Optional[str] = Field(default=None, max_length=64)
    lens_feature: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = None
    image_urls: Optional[list[str]] = None
    marketplace_attributes: Optional[dict[str, Any]] = None

    @field_validator("barcode")
    @classmethod
    def _validate_barcode(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            return None
        if not _BARCODE_RE.match(cleaned):
            raise ValueError("Barkod yalnızca harf, rakam ve '-', '_', '.' içerebilir.")
        return cleaned

    @field_validator("image_urls")
    @classmethod
    def _validate_image_urls(cls, v: Optional[list[str]]) -> Optional[list[str]]:
        if v is None:
            return None
        cleaned: list[str] = []
        for url in v:
            u = (url or "").strip()
            if not u:
                continue
            if not u.lower().startswith("https://"):
                raise ValueError("Ürün görsel URL'leri yalnızca https:// ile başlamalıdır.")
            cleaned.append(u)
        return cleaned

class ProductBulkCreateRequest(BaseModel):
    items: list[ProductCreate] = Field(..., min_length=1, max_length=500)

class ProductUpdate(BaseModel):
    custom_sku: Optional[str] = Field(default=None, max_length=64)
    brand_id: Optional[int] = None
    supplier_id: Optional[int] = None
    category: Optional[ProductCategory] = None
    name: Optional[str] = Field(default=None, max_length=255)
    model_code: Optional[str] = Field(default=None, min_length=1, max_length=80)
    color_code: Optional[str] = Field(default=None, max_length=50)
    ekartman: Optional[str] = Field(default=None, max_length=32)
    net_cost_price: Optional[Decimal] = Field(default=None, ge=0, le=MAX_MONEY)
    vat_rate: Optional[Decimal] = Field(default=None, ge=0, le=100)
    sale_price: Optional[Decimal] = Field(default=None, ge=0, le=MAX_MONEY)
    stock_quantity: Optional[int] = Field(default=None, ge=0, le=1000000)
    is_manual_price: Optional[bool] = None
    is_active: Optional[bool] = None
    gtin: Optional[str] = Field(default=None, max_length=32)
    gender: Optional[str] = Field(default=None, max_length=20)
    frame_material: Optional[str] = Field(default=None, max_length=64)
    frame_shape: Optional[str] = Field(default=None, max_length=64)
    lens_color: Optional[str] = Field(default=None, max_length=64)
    lens_feature: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = None

class PriceOverrideRequest(BaseModel):
    sale_price: Decimal = Field(..., ge=0, le=MAX_MONEY)
    reason: Optional[str] = Field(default=None, max_length=300)

class ProductRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    branch_id: int = 1
    branch_name: Optional[str] = None
    barcode: str
    barcode_type: BarcodeType
    custom_sku: Optional[str] = None
    brand_id: int
    brand_name: Optional[str] = None
    brand_short_code: Optional[str] = None
    supplier_id: Optional[int] = None
    supplier_name: Optional[str] = None
    category: ProductCategory
    name: Optional[str] = None
    model_code: str
    color_code: Optional[str] = None
    ekartman: Optional[str] = None
    net_cost_price: Decimal
    vat_rate: Decimal
    sale_price: Decimal
    stock_quantity: int
    is_manual_price: bool
    is_active: bool
    gtin: Optional[str] = None
    gender: Optional[str] = None
    woocommerce_sync_status: MarketplaceSyncStatus
    trendyol_sync_status: MarketplaceSyncStatus
    created_at: datetime
    updated_at: datetime

class BarcodeLabelResponse(BaseModel):
    product_id: int
    store_name: str
    brand_code: str
    brand_name: str
    model_code: str
    color_code: Optional[str] = None
    ekartman: Optional[str] = None
    barcode: str
    barcode_type: BarcodeType
    sale_price: Decimal
    label_size: str
    zpl: str
