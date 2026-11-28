from decimal import Decimal

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import get_db
from app.main import app
from app.models import AuditAction, Base
from app.seed import seed_database
from app.services.edm_ubl import SAMPLE_UBL_TR_XML


@pytest_asyncio.fixture
async def client():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    async with session_factory() as seed_sess:
        await seed_database(seed_sess)

    async def override_get_db():
        async with session_factory() as sess:
            yield sess

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()
    await engine.dispose()


async def _login(client: AsyncClient, username: str, password: str) -> str:
    res = await client.post(
        "/api/v1/auth/login/json",
        json={"username": username, "password": password},
    )
    assert res.status_code == 200
    return res.json()["access_token"]


@pytest.mark.asyncio
async def test_full_erp_end_to_end_workflow(client: AsyncClient):
    admin_token = await _login(client, "admin", "Admin123!")
    staff_token = await _login(client, "personel", "Personel123!")
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    staff_hdr = {"Authorization": f"Bearer {staff_token}"}

    # 1. Upload real UBL-TR XML -> auto-creates Supplier (VKN 6090123456) and missing Brand (Vogue)
    upload_res = await client.post(
        "/api/v1/invoices/upload-xml",
        headers=staff_hdr,
        files={"file": ("luxottica.xml", SAMPLE_UBL_TR_XML.encode("utf-8"), "application/xml")},
    )
    assert upload_res.status_code == 201, upload_res.text
    inv = upload_res.json()
    assert inv["status"] == "DRAFT"
    assert inv["supplier_vkn"] == "6090123456"
    assert inv["auto_created_supplier"] is True
    assert any("Vogue" in b for b in inv["auto_created_brands"])
    assert len(inv["items"]) == 3

    # Verify net cost math on Line 1: 3000 * 2 - 600 disc = 5400 + 1080 VAT = 6480 / 2 = 3240.00
    # Ray-Ban 20% margin -> 3240 * 1.20 = 3888 -> NEAREST_10 -> 3890.00
    line1 = inv["items"][0]
    assert Decimal(line1["net_cost_price"]) == Decimal("3240.00")
    assert Decimal(line1["suggested_sale_price"]) == Decimal("3890.00")
    assert line1["parsed_model_code"] == "RB3025"
    assert line1["parsed_color_code"] == "001/58"
    assert line1["parsed_ekartman"] == "58-14-135"

    # 2. Duplicate ETTN must be blocked (409 Conflict)
    dup_res = await client.post(
        "/api/v1/invoices/upload-xml",
        headers=staff_hdr,
        files={"file": ("dup.xml", SAMPLE_UBL_TR_XML.encode("utf-8"), "application/xml")},
    )
    assert dup_res.status_code == 409

    # 3. Approve invoice with custom SKU + edited sale price on Line 1
    approve_res = await client.post(
        f"/api/v1/invoices/{inv['id']}/approve",
        headers=staff_hdr,
        json={
            "items": [
                {
                    "item_id": line1["id"],
                    "custom_sku": "RO-RB3025-GOLD",
                    "final_sale_price": "4000.00",
                }
            ]
        },
    )
    assert approve_res.status_code == 200, approve_res.text
    approved = approve_res.json()
    assert approved["status"] == "APPROVED"

    # 4. Verify products created in stock with independent EAN-13 barcodes
    prod_res = await client.get("/api/v1/products", headers=staff_hdr)
    assert prod_res.status_code == 200
    products = prod_res.json()
    assert len(products) == 3

    rb_prod = next(p for p in products if p["model_code"] == "RB3025")
    ex_prod = next(p for p in products if p["model_code"] == "AX4080S")
    assert rb_prod["stock_quantity"] == 2
    assert Decimal(rb_prod["sale_price"]) == Decimal("4000.00")
    assert rb_prod["is_manual_price"] is True
    assert rb_prod["custom_sku"] == "RO-RB3025-GOLD"
    assert len(rb_prod["barcode"]) == 13

    # 5. Thermal barcode label generation (70x10 & 80x12 ZPL)
    label_res = await client.get(
        f"/api/v1/products/{rb_prod['id']}/label?label_size=70x10",
        headers=staff_hdr,
    )
    assert label_res.status_code == 200
    label_data = label_res.json()
    assert "^XA" in label_data["zpl"]
    assert "RENK OPTIK" in label_data["zpl"]
    assert rb_prod["barcode"] in label_data["zpl"]

    # 6. Manual product entry & explicit price override
    manual_res = await client.post(
        "/api/v1/products",
        headers=staff_hdr,
        json={
            "brand_id": rb_prod["brand_id"],
            "model_code": "RB4165",
            "color_code": "601/8G",
            "ekartman": "55-16-145",
            "net_cost_price": "2500.00",
            "stock_quantity": 3,
        },
    )
    assert manual_res.status_code == 201
    manual_prod = manual_res.json()
    assert Decimal(manual_prod["sale_price"]) == Decimal("3000.00")  # 2500 * 1.20

    override_res = await client.post(
        f"/api/v1/products/{manual_prod['id']}/price-override",
        headers=staff_hdr,
        json={"sale_price": "3250.00", "reason": "Sezon vitrin etiketi"},
    )
    assert override_res.status_code == 200
    assert override_res.json()["is_manual_price"] is True
    assert Decimal(override_res.json()["sale_price"]) == Decimal("3250.00")

    # 7. POS Digital Sales Form: split Cash + Card across 2 brands
    # rb_prod: 4000.00, ex_prod: 3510.00 -> total 7510.00
    ex_price = Decimal(ex_prod["sale_price"])
    total_sale = Decimal("4000.00") + ex_price
    cash_part = Decimal("3000.00")
    card_part = total_sale - cash_part

    sale_res = await client.post(
        "/api/v1/sales",
        headers=staff_hdr,
        json={
            "customer_name": "Mehmet Kaya",
            "customer_phone": "05331112233",
            "prescription_notes": "Uzak Sağ -1.25 / Sol -1.00 Mavi Işık Filtreli",
            "cash_amount": str(cash_part),
            "card_amount": str(card_part),
            "items": [
                {"product_id": rb_prod["id"], "quantity": 1},
                {"product_id": ex_prod["id"], "quantity": 1},
            ],
        },
    )
    assert sale_res.status_code == 201, sale_res.text
    sale = sale_res.json()
    assert sale["form_no"].startswith("RO-")

    # Verify stock deducted atomically
    lookup_rb = await client.get(f"/api/v1/products/by-barcode/{rb_prod['barcode']}", headers=staff_hdr)
    assert lookup_rb.status_code == 200
    assert lookup_rb.json()["stock_quantity"] == 1

    # 8. Admin Dashboard & Cash Ledgers (STAFF must get 403, ADMIN gets exact totals)
    assert (await client.get("/api/v1/dashboard/daily-brand-ledger", headers=staff_hdr)).status_code == 403
    assert (await client.get("/api/v1/dashboard/monthly-cash-ledger", headers=staff_hdr)).status_code == 403

    daily_res = await client.get("/api/v1/dashboard/daily-brand-ledger", headers=admin_hdr)
    assert daily_res.status_code == 200
    daily = daily_res.json()
    assert daily["total_units"] == 2
    assert Decimal(daily["grand_total"]) == total_sale
    assert Decimal(daily["total_cash"]) == cash_part
    assert Decimal(daily["total_card"]) == card_part

    monthly_res = await client.get("/api/v1/dashboard/monthly-cash-ledger?days=30", headers=admin_hdr)
    assert monthly_res.status_code == 200
    monthly = monthly_res.json()
    assert len(monthly["rows"]) == 30
    assert monthly["total_transactions"] == 1
    assert Decimal(monthly["grand_total"]) == total_sale

    # 9. Cancel sale -> stock restored & daily ledger returns to 0
    cancel_res = await client.post(
        f"/api/v1/sales/{sale['id']}/cancel",
        headers=staff_hdr,
        json={"reason": "Müşteri model değişikliği"},
    )
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "CANCELLED"

    lookup_rb_after = await client.get(f"/api/v1/products/by-barcode/{rb_prod['barcode']}", headers=staff_hdr)
    assert lookup_rb_after.json()["stock_quantity"] == 2

    daily_after = (await client.get("/api/v1/dashboard/daily-brand-ledger", headers=admin_hdr)).json()
    assert Decimal(daily_after["grand_total"]) == Decimal("0.00")

    # 10. AuditLog captured all critical actions
    audit_res = await client.get("/api/v1/audit-logs?limit=100", headers=admin_hdr)
    actions = {item["action"] for item in audit_res.json()["items"]}
    expected = {
        AuditAction.LOGIN.value,
        AuditAction.INVOICE_IMPORT.value,
        AuditAction.INVOICE_APPROVE.value,
        AuditAction.PRODUCT_CREATE.value,
        AuditAction.PRICE_OVERRIDE.value,
        AuditAction.SALE_CREATE.value,
        AuditAction.SALE_CANCEL.value,
    }
    assert expected.issubset(actions)
