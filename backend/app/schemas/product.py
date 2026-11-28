from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import BarcodeType, MarketplaceSyncStatus, ProductCategory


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
    net_cost_price: Decimal = Field(default=Decimal("0.00"), ge=0)
    vat_rate: Decimal = Field(default=Decimal("20.00"), ge=0, le=100)
    sale_price: Optional[Decimal] = Field(default=None, ge=0)
    stock_quantity: int = Field(default=1, ge=0)
    is_manual_price: bool = False

    # Phase 2 E-Commerce optional attributes
    gtin: Optional[str] = None
    gender: Optional[str] = None
    frame_material: Optional[str] = None
    frame_shape: Optional[str] = None
    lens_color: Optional[str] = None
    lens_feature: Optional[str] = None
    description: Optional[str] = None
    image_urls: Optional[list[str]] = None
    marketplace_attributes: Optional[dict[str, Any]] = None


class ProductBulkCreateRequest(BaseModel):
    items: list[ProductCreate] = Field(..., min_length=1, max_length=500)


class ProductUpdate(BaseModel):
    custom_sku: Optional[str] = Field(default=None, max_length=64)
    brand_id: Optional[int] = None
    supplier_id: Optional[int] = None
    category: Optional[ProductCategory] = None
    name: Optional[str] = Field(default=None, max_length=255)
    model_code: Optional[str] = Field(default=None, min_length=1, max_length=80)
    color_code: Optional[str] = None
    ekartman: Optional[str] = None
    net_cost_price: Optional[Decimal] = Field(default=None, ge=0)
    vat_rate: Optional[Decimal] = Field(default=None, ge=0, le=100)
    sale_price: Optional[Decimal] = Field(default=None, ge=0)
    stock_quantity: Optional[int] = Field(default=None, ge=0)
    is_manual_price: Optional[bool] = None
    is_active: Optional[bool] = None
    gtin: Optional[str] = None
    gender: Optional[str] = None
    frame_material: Optional[str] = None
    frame_shape: Optional[str] = None
    lens_color: Optional[str] = None
    lens_feature: Optional[str] = None
    description: Optional[str] = None


class PriceOverrideRequest(BaseModel):
    sale_price: Decimal = Field(..., ge=0)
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
