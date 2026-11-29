# Created by Vioniqa
from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel

class BrandDailyLedgerRow(BaseModel):
    brand_id: int
    brand_name: str
    brand_short_code: str
    units_sold: int
    cash_total: Decimal
    card_total: Decimal
    grand_total: Decimal

class DailyBrandLedgerResponse(BaseModel):
    target_date: date
    rows: list[BrandDailyLedgerRow]
    total_units: int
    total_cash: Decimal
    total_card: Decimal
    grand_total: Decimal

class MonthlyLedgerDayRow(BaseModel):
    sale_date: date
    transaction_count: int
    cash_total: Decimal
    card_total: Decimal
    daily_total: Decimal

class MonthlyCashLedgerResponse(BaseModel):
    start_date: date
    end_date: date
    rows: list[MonthlyLedgerDayRow]
    total_transactions: int
    total_cash: Decimal
    total_card: Decimal
    grand_total: Decimal

class MonthlyHistoryRow(BaseModel):
    year: int
    month: int
    month_key: str
    transaction_count: int
    cash_total: Decimal
    card_total: Decimal
    grand_total: Decimal

class MonthlyHistoryResponse(BaseModel):
    rows: list[MonthlyHistoryRow]
    grand_total: Decimal
    total_transactions: int

class BrandStockBreakdownRow(BaseModel):
    brand_id: int
    brand_name: str
    brand_short_code: str
    sunglasses_units: int
    optical_units: int
    other_units: int
    total_units: int
    model_count: int

class RecentPatientItem(BaseModel):
    id: int
    full_name: str
    phone: Optional[str] = None
    address: Optional[str] = None
    branch_id: int
    branch_name: str
    has_glasses_rx: bool
    has_lens_rx: bool
    created_at: datetime

class ExecutiveOverviewResponse(BaseModel):
    sunglasses_units: int
    optical_units: int
    other_units: int
    total_stock_units: int
    brand_stock: list[BrandStockBreakdownRow]
    recent_patients: list[RecentPatientItem]

class DashboardSummaryResponse(BaseModel):
    total_products: int
    total_stock_units: int
    low_stock_count: int
    total_brands: int
    total_suppliers: int
    draft_invoices_count: int
    today_cash: Decimal
    today_card: Decimal
    today_total: Decimal
    today_sales_count: int
