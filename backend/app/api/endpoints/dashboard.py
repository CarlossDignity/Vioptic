# Created by Vioniqa
import calendar
from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.core.deps import (
    DBSession,
    require_any_permission,
    require_permission,
    resolve_user_allowed_branch_ids,
    resolve_user_permissions,
)
from app.core.tz import (
    to_tr_dt,
    tr_date_range_bounds_utc,
    tr_day_bounds_utc,
    tr_today,
)
from app.models.enums import InvoiceStatus, ProductCategory, SaleStatus, UserRole
from app.models.models import (
    Brand,
    Patient,
    Product,
    PurchaseInvoice,
    SalesForm,
    SalesFormItem,
    Supplier,
    User,
)
from app.schemas.dashboard import (
    BrandDailyLedgerRow,
    BrandStockBreakdownRow,
    DailyBrandLedgerResponse,
    DashboardSummaryResponse,
    ExecutiveOverviewResponse,
    MonthlyCashLedgerResponse,
    MonthlyHistoryResponse,
    MonthlyHistoryRow,
    MonthlyLedgerDayRow,
    RecentPatientItem,
)
from app.services.pricing import round_money

DashboardViewer = Annotated[
    User,
    Depends(require_any_permission(("executive_summary", "view"), ("cash_ledger", "view"))),
]
ExecutiveViewer = Annotated[
    User,
    Depends(require_permission("executive_summary", "view")),
]

router = APIRouter(prefix="/dashboard", tags=["Admin Dashboard & Kasa Defteri"])


def _resolve_branch_scope(user: User, branch_id: Optional[int]) -> list[int] | None:
    perms = resolve_user_permissions(user)
    can_view_all = user.role == UserRole.ADMIN or perms.get("executive_summary", {}).get("view", False)
    allowed = resolve_user_allowed_branch_ids(user)
    if branch_id is not None:
        if not can_view_all and branch_id not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bu şubenin verilerini görüntüleme yetkiniz bulunmamaktadır.",
            )
        return [branch_id]
    if can_view_all:
        return None
    return allowed


@router.get("/summary", response_model=DashboardSummaryResponse)
async def get_dashboard_summary(
    user: DashboardViewer,
    db: DBSession,
    branch_id: Optional[int] = Query(default=None, ge=1),
) -> DashboardSummaryResponse:
    scoped_branches = _resolve_branch_scope(user, branch_id)
    today = tr_today()
    day_start, day_end = tr_day_bounds_utc(today)

    prod_filters = [Product.is_active.is_(True)]
    inv_filters = [PurchaseInvoice.status == InvoiceStatus.DRAFT]
    sale_filters = [
        SalesForm.status == SaleStatus.COMPLETED,
        SalesForm.created_at >= day_start,
        SalesForm.created_at < day_end,
    ]
    if scoped_branches is not None:
        prod_filters.append(Product.branch_id.in_(scoped_branches))
        inv_filters.append(PurchaseInvoice.branch_id.in_(scoped_branches))
        sale_filters.append(SalesForm.branch_id.in_(scoped_branches))

    total_products = (await db.execute(select(func.count(Product.id)).where(*prod_filters))).scalar_one()
    total_stock = (
        await db.execute(select(func.coalesce(func.sum(Product.stock_quantity), 0)).where(*prod_filters))
    ).scalar_one()
    low_stock = (
        await db.execute(
            select(func.count(Product.id)).where(*prod_filters, Product.stock_quantity <= 2)
        )
    ).scalar_one()
    total_brands = (await db.execute(select(func.count(Brand.id)))).scalar_one()
    total_suppliers = (await db.execute(select(func.count(Supplier.id)))).scalar_one()
    draft_invoices = (
        await db.execute(select(func.count(PurchaseInvoice.id)).where(*inv_filters))
    ).scalar_one()

    today_sales = (await db.execute(select(SalesForm).where(*sale_filters))).scalars().all()

    today_cash = round_money(sum((s.cash_amount for s in today_sales), Decimal("0.00")))
    today_card = round_money(sum((s.card_amount for s in today_sales), Decimal("0.00")))
    today_total = round_money(sum((s.total_amount for s in today_sales), Decimal("0.00")))

    return DashboardSummaryResponse(
        total_products=total_products,
        total_stock_units=int(total_stock),
        low_stock_count=low_stock,
        total_brands=total_brands,
        total_suppliers=total_suppliers,
        draft_invoices_count=draft_invoices,
        today_cash=today_cash,
        today_card=today_card,
        today_total=today_total,
        today_sales_count=len(today_sales),
    )

@router.get("/daily-brand-ledger", response_model=DailyBrandLedgerResponse)
async def get_daily_brand_ledger(
    user: DashboardViewer,
    db: DBSession,
    target_date: Optional[date] = Query(default=None),
    branch_id: Optional[int] = Query(default=None, ge=1),
) -> DailyBrandLedgerResponse:
    scoped_branches = _resolve_branch_scope(user, branch_id)
    day = target_date or tr_today()
    day_start, day_end = tr_day_bounds_utc(day)

    filters = [
        SalesForm.status == SaleStatus.COMPLETED,
        SalesForm.created_at >= day_start,
        SalesForm.created_at < day_end,
    ]
    if scoped_branches is not None:
        filters.append(SalesForm.branch_id.in_(scoped_branches))

    sales = (
        await db.execute(
            select(SalesForm)
            .options(selectinload(SalesForm.items).selectinload(SalesFormItem.brand))
            .where(*filters)
        )
    ).scalars().all()

    buckets: dict[int, dict] = {}
    for sale in sales:
        if sale.total_amount <= Decimal("0"):
            continue
        cash_ratio = sale.cash_amount / sale.total_amount
        card_ratio = sale.card_amount / sale.total_amount

        for item in sale.items:
            bid = item.brand_id
            if bid not in buckets:
                buckets[bid] = {
                    "brand_id": bid,
                    "brand_name": item.brand.name if item.brand else f"Marka #{bid}",
                    "brand_short_code": item.brand.short_code if item.brand else "-",
                    "units_sold": 0,
                    "cash_total": Decimal("0.00"),
                    "card_total": Decimal("0.00"),
                    "grand_total": Decimal("0.00"),
                }
            b = buckets[bid]
            b["units_sold"] += item.quantity
            b["cash_total"] += item.line_total * cash_ratio
            b["card_total"] += item.line_total * card_ratio
            b["grand_total"] += item.line_total

    rows = [
        BrandDailyLedgerRow(
            brand_id=b["brand_id"],
            brand_name=b["brand_name"],
            brand_short_code=b["brand_short_code"],
            units_sold=b["units_sold"],
            cash_total=round_money(b["cash_total"]),
            card_total=round_money(b["card_total"]),
            grand_total=round_money(b["grand_total"]),
        )
        for b in sorted(buckets.values(), key=lambda x: x["grand_total"], reverse=True)
    ]

    return DailyBrandLedgerResponse(
        target_date=day,
        rows=rows,
        total_units=sum(r.units_sold for r in rows),
        total_cash=round_money(sum((r.cash_total for r in rows), Decimal("0.00"))),
        total_card=round_money(sum((r.card_total for r in rows), Decimal("0.00"))),
        grand_total=round_money(sum((r.grand_total for r in rows), Decimal("0.00"))),
    )

@router.get("/monthly-cash-ledger", response_model=MonthlyCashLedgerResponse)
async def get_monthly_cash_ledger(
    user: DashboardViewer,
    db: DBSession,
    year: Optional[int] = Query(default=None, ge=2020, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    days: int = Query(default=30, ge=1, le=365),
    end_date: Optional[date] = Query(default=None),
    branch_id: Optional[int] = Query(default=None, ge=1),
) -> MonthlyCashLedgerResponse:
    scoped_branches = _resolve_branch_scope(user, branch_id)
    if year is not None and month is not None:
        last_day_num = calendar.monthrange(year, month)[1]
        first_day = date(year, month, 1)
        last_day = date(year, month, last_day_num)
        total_days = last_day_num
    else:
        last_day = end_date or tr_today()
        first_day = last_day - timedelta(days=days - 1)
        total_days = days

    start_dt, end_dt = tr_date_range_bounds_utc(first_day, last_day)

    filters = [
        SalesForm.status == SaleStatus.COMPLETED,
        SalesForm.created_at >= start_dt,
        SalesForm.created_at < end_dt,
    ]
    if scoped_branches is not None:
        filters.append(SalesForm.branch_id.in_(scoped_branches))

    sales = (await db.execute(select(SalesForm).where(*filters))).scalars().all()

    by_day: dict[date, dict] = {}
    for offset in range(total_days):
        d = last_day - timedelta(days=offset)
        by_day[d] = {
            "count": 0,
            "cash": Decimal("0.00"),
            "card": Decimal("0.00"),
            "total": Decimal("0.00"),
        }

    for sale in sales:
        sale_day = to_tr_dt(sale.created_at).date()
        if sale_day in by_day:
            entry = by_day[sale_day]
            entry["count"] += 1
            entry["cash"] += sale.cash_amount
            entry["card"] += sale.card_amount
            entry["total"] += sale.total_amount

    rows = [
        MonthlyLedgerDayRow(
            sale_date=d,
            transaction_count=vals["count"],
            cash_total=round_money(vals["cash"]),
            card_total=round_money(vals["card"]),
            daily_total=round_money(vals["total"]),
        )
        for d, vals in sorted(by_day.items(), key=lambda kv: kv[0], reverse=True)
    ]

    return MonthlyCashLedgerResponse(
        start_date=first_day,
        end_date=last_day,
        rows=rows,
        total_transactions=sum(r.transaction_count for r in rows),
        total_cash=round_money(sum((r.cash_total for r in rows), Decimal("0.00"))),
        total_card=round_money(sum((r.card_total for r in rows), Decimal("0.00"))),
        grand_total=round_money(sum((r.daily_total for r in rows), Decimal("0.00"))),
    )

@router.get("/monthly-history", response_model=MonthlyHistoryResponse)
async def get_monthly_history(
    user: DashboardViewer,
    db: DBSession,
    months: int = Query(default=12, ge=1, le=36),
    branch_id: Optional[int] = Query(default=None, ge=1),
) -> MonthlyHistoryResponse:
    scoped_branches = _resolve_branch_scope(user, branch_id)
    today = tr_today()
    month_keys: list[tuple[int, int]] = []
    y, m = today.year, today.month
    for _ in range(months):
        month_keys.append((y, m))
        m -= 1
        if m == 0:
            m = 12
            y -= 1
    month_keys.reverse()

    first_y, first_m = month_keys[0]
    end_day_num = calendar.monthrange(today.year, today.month)[1]
    start_dt, end_dt = tr_date_range_bounds_utc(
        date(first_y, first_m, 1),
        date(today.year, today.month, end_day_num),
    )

    filters = [
        SalesForm.status == SaleStatus.COMPLETED,
        SalesForm.created_at >= start_dt,
        SalesForm.created_at < end_dt,
    ]
    if scoped_branches is not None:
        filters.append(SalesForm.branch_id.in_(scoped_branches))

    sales = (await db.execute(select(SalesForm).where(*filters))).scalars().all()

    buckets: dict[tuple[int, int], dict] = {
        (yr, mo): {
            "count": 0,
            "cash": Decimal("0.00"),
            "card": Decimal("0.00"),
            "total": Decimal("0.00"),
        }
        for yr, mo in month_keys
    }

    for sale in sales:
        sale_tr = to_tr_dt(sale.created_at)
        key = (sale_tr.year, sale_tr.month)
        if key in buckets:
            b = buckets[key]
            b["count"] += 1
            b["cash"] += sale.cash_amount
            b["card"] += sale.card_amount
            b["total"] += sale.total_amount

    rows = [
        MonthlyHistoryRow(
            year=yr,
            month=mo,
            month_key=f"{yr:04d}-{mo:02d}",
            transaction_count=buckets[(yr, mo)]["count"],
            cash_total=round_money(buckets[(yr, mo)]["cash"]),
            card_total=round_money(buckets[(yr, mo)]["card"]),
            grand_total=round_money(buckets[(yr, mo)]["total"]),
        )
        for yr, mo in month_keys
    ]

    return MonthlyHistoryResponse(
        rows=rows,
        grand_total=round_money(sum((r.grand_total for r in rows), Decimal("0.00"))),
        total_transactions=sum(r.transaction_count for r in rows),
    )

@router.get("/executive-overview", response_model=ExecutiveOverviewResponse)
async def get_executive_overview(
    user: ExecutiveViewer,
    db: DBSession,
    branch_id: Optional[int] = Query(default=None, ge=1),
) -> ExecutiveOverviewResponse:
    scoped_branches = _resolve_branch_scope(user, branch_id)
    prod_filters = [Product.is_active.is_(True)]
    patient_filters = []
    if scoped_branches is not None:
        prod_filters.append(Product.branch_id.in_(scoped_branches))
        patient_filters.append(Patient.branch_id.in_(scoped_branches))

    products = (
        await db.execute(
            select(Product).options(selectinload(Product.brand)).where(*prod_filters)
        )
    ).scalars().all()

    sun_total = 0
    opt_total = 0
    other_total = 0
    by_brand: dict[int, dict] = {}

    for p in products:
        qty = int(p.stock_quantity or 0)
        bid = p.brand_id
        if bid not in by_brand:
            by_brand[bid] = {
                "brand_id": bid,
                "brand_name": p.brand.name if p.brand else f"Marka #{bid}",
                "brand_short_code": p.brand.short_code if p.brand else "-",
                "sun": 0,
                "opt": 0,
                "other": 0,
                "models": 0,
            }
        entry = by_brand[bid]
        entry["models"] += 1
        if p.category == ProductCategory.SUNGLASSES:
            entry["sun"] += qty
            sun_total += qty
        elif p.category == ProductCategory.OPTICAL_FRAME:
            entry["opt"] += qty
            opt_total += qty
        else:
            entry["other"] += qty
            other_total += qty

    brand_rows = [
        BrandStockBreakdownRow(
            brand_id=b["brand_id"],
            brand_name=b["brand_name"],
            brand_short_code=b["brand_short_code"],
            sunglasses_units=b["sun"],
            optical_units=b["opt"],
            other_units=b["other"],
            total_units=b["sun"] + b["opt"] + b["other"],
            model_count=b["models"],
        )
        for b in sorted(
            by_brand.values(),
            key=lambda x: (x["sun"] + x["opt"] + x["other"], x["models"]),
            reverse=True,
        )
    ]

    patients = (
        await db.execute(
            select(Patient)
            .options(selectinload(Patient.branch))
            .where(*patient_filters)
            .order_by(Patient.created_at.desc(), Patient.id.desc())
            .limit(8)
        )
    ).scalars().all()

    recent_patients = [
        RecentPatientItem(
            id=pt.id,
            full_name=pt.full_name,
            phone=pt.phone,
            address=pt.address,
            branch_id=pt.branch_id,
            branch_name=pt.branch.name if pt.branch else ("Meydan Şube" if pt.branch_id == 2 else "Atakum Şube"),
            has_glasses_rx=pt.has_glasses_rx,
            has_lens_rx=pt.has_lens_rx,
            created_at=pt.created_at,
        )
        for pt in patients
    ]

    return ExecutiveOverviewResponse(
        sunglasses_units=sun_total,
        optical_units=opt_total,
        other_units=other_total,
        total_stock_units=sun_total + opt_total + other_total,
        brand_stock=brand_rows,
        recent_patients=recent_patients,
    )
