# Created by Vioniqa
from datetime import datetime
from decimal import Decimal
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

MarketplacePlatform = Literal["WOOCOMMERCE", "TRENDYOL"]


class MarketplaceConfigRead(BaseModel):
    platform: MarketplacePlatform
    is_enabled: bool
    auto_sync_on_stock_change: bool
    auto_create_as_draft: bool
    store_url: Optional[str] = None
    seller_id: Optional[str] = None
    api_key_masked: Optional[str] = None
    has_api_key: bool = False
    has_api_secret: bool = False
    has_webhook_secret: bool = False
    price_markup_percent: Decimal = Decimal("0.00")
    sync_branch_ids: list[int] = Field(default_factory=list)
    last_test_at: Optional[datetime] = None
    last_sync_at: Optional[datetime] = None
    last_error: Optional[str] = None
    is_configured: bool = False


class MarketplaceConfigUpdate(BaseModel):
    is_enabled: Optional[bool] = None
    auto_sync_on_stock_change: Optional[bool] = None
    auto_create_as_draft: Optional[bool] = None
    store_url: Optional[str] = None
    seller_id: Optional[str] = None
    api_key: Optional[str] = None
    api_secret: Optional[str] = None
    webhook_secret: Optional[str] = None
    price_markup_percent: Optional[Decimal] = Field(default=None, ge=Decimal("0"), le=Decimal("300"))
    sync_branch_ids: Optional[list[int]] = None


class MarketplaceSyncLogRead(BaseModel):
    id: int
    platform: str
    action: str
    status: str
    items_processed: int
    items_succeeded: int
    items_failed: int
    message: str
    details: Optional[dict[str, Any]] = None
    created_at: datetime


class MarketplaceTestResult(BaseModel):
    platform: MarketplacePlatform
    ok: bool
    message: str
    details: Optional[dict[str, Any]] = None


class MarketplaceSyncResult(BaseModel):
    platform: MarketplacePlatform
    dry_run: bool
    status: str
    items_processed: int
    items_succeeded: int
    items_failed: int
    message: str
    preview: list[dict[str, Any]] = Field(default_factory=list)
