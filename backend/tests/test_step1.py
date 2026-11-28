from datetime import date
from decimal import Decimal

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.audit import compute_diff
from app.core.database import get_db
from app.main import app
from app.models import (
    AuditAction,
    AuditLog,
    Base,
    Brand,
    InvoiceStatus,
    MarketplaceSyncStatus,
    Product,
    PurchaseInvoice,
    PurchaseInvoiceItem,
    SalesForm,
    SalesFormItem,
    Supplier,
    SupplierBrand,
    User,
    UserRole,
)
from app.seed import seed_database


@pytest_asyncio.fixture
async def db_session():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as session:
        await seed_database(session)
        yield session

    await engine.dispose()


@pytest_asyncio.fixture
async def client(db_session: AsyncSession):
    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_seed_idempotency_and_initial_data(db_session: AsyncSession):
    # Re-running seed should create 0 duplicates
    counts = await seed_database(db_session)
    assert counts == {"users": 0, "brands": 0, "suppliers": 0, "supplier_brands": 0}

    users = (await db_session.execute(select(User))).scalars().all()
    roles = {u.username: u.role for u in users}
    assert roles == {"admin": UserRole.ADMIN, "personel": UserRole.STAFF}

    brands = (await db_session.execute(select(Brand))).scalars().all()
    brand_map = {b.short_code: (b.name, b.profit_margin_percent) for b in brands}
    assert brand_map["RB"] == ("Ray-Ban", Decimal("20.00"))
    assert brand_map["EX"] == ("Armani Exchange", Decimal("30.00"))


@pytest.mark.asyncio
async def test_domain_models_and_constraints(db_session: AsyncSession):
    brand_rb = (
        await db_session.execute(select(Brand).where(Brand.short_code == "RB"))
    ).scalar_one()
    supplier = (await db_session.execute(select(Supplier))).scalar_one()
    staff = (
        await db_session.execute(select(User).where(User.username == "personel"))
    ).scalar_one()

    # Create Product with Phase 2 WooCommerce & Trendyol fields
    product = Product(
        barcode="8690000000011",
        custom_sku="RB-3025-001",
        brand_id=brand_rb.id,
        supplier_id=supplier.id,
        model_code="RB3025",
        color_code="001/58",
        ekartman="58-14-135",
        net_cost_price=Decimal("3200.00"),
        sale_price=Decimal("3840.00"),
        stock_quantity=5,
        is_manual_price=False,
        gtin="805289602057",
        woocommerce_sync_status=MarketplaceSyncStatus.NOT_SYNCED,
        trendyol_sync_status=MarketplaceSyncStatus.NOT_SYNCED,
    )
    db_session.add(product)
    await db_session.flush()

    # PurchaseInvoice + PurchaseInvoiceItem
    inv = PurchaseInvoice(
        invoice_uuid="11111111-2222-3333-4444-555555555555",
        invoice_number="EDM2026000000001",
        supplier_id=supplier.id,
        invoice_date=date(2026, 11, 20),
        total_amount=Decimal("16000.00"),
        status=InvoiceStatus.DRAFT,
        raw_xml="<Invoice/>",
    )
    db_session.add(inv)
    await db_session.flush()

    inv_item = PurchaseInvoiceItem(
        invoice_id=inv.id,
        line_number=1,
        product_id=product.id,
        brand_id=brand_rb.id,
        raw_item_name="RAY-BAN RB3025 001/58 58-14-135",
        quantity=5,
        net_cost_price=Decimal("3200.00"),
        suggested_sale_price=Decimal("3840.00"),
        final_sale_price=Decimal("3840.00"),
        line_total=Decimal("16000.00"),
    )
    db_session.add(inv_item)

    # SalesForm + SalesFormItem
    sale = SalesForm(
        form_no="RO-2026-00001",
        customer_name="Ahmet Yılmaz",
        customer_phone="05320000000",
        prescription_notes="Sağ -1.25 / Sol -1.50 Antirefle",
        staff_id=staff.id,
        cash_amount=Decimal("1840.00"),
        card_amount=Decimal("2000.00"),
        total_amount=Decimal("3840.00"),
    )
    db_session.add(sale)
    await db_session.flush()

    sale_item = SalesFormItem(
        sales_form_id=sale.id,
        product_id=product.id,
        brand_id=brand_rb.id,
        quantity=1,
        unit_sale_price=Decimal("3840.00"),
        line_total=Decimal("3840.00"),
    )
    db_session.add(sale_item)
    await db_session.commit()

    # Duplicate ETTN must be blocked by unique constraint
    dup_inv = PurchaseInvoice(
        invoice_uuid="11111111-2222-3333-4444-555555555555",
        invoice_number="EDM2026000000002",
        supplier_id=supplier.id,
        invoice_date=date(2026, 11, 21),
        total_amount=Decimal("100.00"),
    )
    db_session.add(dup_inv)
    with pytest.raises(IntegrityError):
        await db_session.commit()
    await db_session.rollback()


@pytest.mark.asyncio
async def test_auth_rbac_and_audit_log(client: AsyncClient):
    # Health check
    health_res = await client.get("/health")
    assert health_res.status_code == 200
    assert health_res.json()["store_name"] == "Renk Optik"

    # Login as STAFF
    staff_login = await client.post(
        "/api/v1/auth/login/json",
        json={"username": "personel", "password": "Personel123!"},
    )
    assert staff_login.status_code == 200
    staff_token = staff_login.json()["access_token"]
    assert staff_login.json()["user"]["role"] == "STAFF"

    # STAFF can access /me
    me_res = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {staff_token}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["username"] == "personel"

    # STAFF is forbidden (403) from ADMIN-only endpoints
    forbidden_audit = await client.get(
        "/api/v1/audit-logs",
        headers={"Authorization": f"Bearer {staff_token}"},
    )
    assert forbidden_audit.status_code == 403

    forbidden_users = await client.get(
        "/api/v1/auth/users",
        headers={"Authorization": f"Bearer {staff_token}"},
    )
    assert forbidden_users.status_code == 403

    # Login as ADMIN
    admin_login = await client.post(
        "/api/v1/auth/login",
        data={"username": "admin", "password": "Admin123!"},
    )
    assert admin_login.status_code == 200
    admin_token = admin_login.json()["access_token"]

    # ADMIN can view AuditLogs and sees LOGIN entries + seed BRAND_RULE_UPDATE entries
    audit_res = await client.get(
        "/api/v1/audit-logs",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert audit_res.status_code == 200
    data = audit_res.json()
    actions = {item["action"] for item in data["items"]}
    assert AuditAction.LOGIN.value in actions
    assert AuditAction.BRAND_RULE_UPDATE.value in actions

    # Logout records LOGOUT audit event
    logout_res = await client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {staff_token}"},
    )
    assert logout_res.status_code == 200

    logout_audit = await client.get(
        "/api/v1/audit-logs?action=LOGOUT",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert logout_audit.status_code == 200
    assert logout_audit.json()["total"] == 1


def test_compute_diff_utility():
    diff = compute_diff(
        {"sale_price": Decimal("1000.00"), "is_manual_price": False, "stock_quantity": 5},
        {"sale_price": Decimal("1250.00"), "is_manual_price": True, "stock_quantity": 5},
    )
    assert diff == {
        "is_manual_price": {"old": False, "new": True},
        "sale_price": {"old": "1000.00", "new": "1250.00"},
    }
