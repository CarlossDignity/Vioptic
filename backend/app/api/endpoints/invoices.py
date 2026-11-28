from datetime import datetime, timezone
from decimal import Decimal
import re
from typing import Optional

from fastapi import APIRouter, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.audit import model_to_dict, record_audit_log
from app.core.deps import DBSession, StaffOrAdminUser
from app.models.enums import AuditAction, BarcodeType, InvoiceStatus, RoundingRule
from app.models.models import (
    Brand,
    Product,
    PurchaseInvoice,
    PurchaseInvoiceItem,
    Supplier,
    SupplierBrand,
)
from app.schemas.invoice import (
    EDMFetchRequest,
    InvoiceApproveRequest,
    PurchaseInvoiceItemRead,
    PurchaseInvoiceRead,
)
from app.services.barcode import generate_barcode
from app.services.edm_ubl import (
    EDMSoapClient,
    SAMPLE_UBL_TR_XML,
    parse_ubl_tr_invoice,
)
from app.services.pricing import calculate_suggested_sale_price, round_money

router = APIRouter(prefix="/invoices", tags=["EDM e-Fatura (UBL-TR)"])


def _to_read(
    invoice: PurchaseInvoice,
    *,
    auto_created_supplier: bool = False,
    auto_created_brands: list[str] | None = None,
) -> PurchaseInvoiceRead:
    return PurchaseInvoiceRead(
        id=invoice.id,
        branch_id=invoice.branch_id,
        branch_name=invoice.branch.name if invoice.branch else f"Şube {invoice.branch_id}",
        invoice_uuid=invoice.invoice_uuid,
        invoice_number=invoice.invoice_number,
        supplier_id=invoice.supplier_id,
        supplier_name=invoice.supplier.name if invoice.supplier else None,
        supplier_vkn=invoice.supplier.vkn if invoice.supplier else None,
        invoice_date=invoice.invoice_date,
        currency_code=invoice.currency_code,
        subtotal_amount=invoice.subtotal_amount,
        discount_total=invoice.discount_total,
        tax_total=invoice.tax_total,
        total_amount=invoice.total_amount,
        status=invoice.status,
        source=invoice.source,
        notes=invoice.notes,
        approved_at=invoice.approved_at,
        created_at=invoice.created_at,
        auto_created_supplier=auto_created_supplier,
        auto_created_brands=auto_created_brands or [],
        items=[
            PurchaseInvoiceItemRead(
                id=item.id,
                line_number=item.line_number,
                product_id=item.product_id,
                brand_id=item.brand_id,
                brand_name=item.brand.name if item.brand else None,
                brand_short_code=item.brand.short_code if item.brand else None,
                raw_item_name=item.raw_item_name,
                seller_item_code=item.seller_item_code,
                parsed_model_code=item.parsed_model_code,
                parsed_color_code=item.parsed_color_code,
                parsed_ekartman=item.parsed_ekartman,
                custom_sku=item.custom_sku,
                quantity=item.quantity,
                unit_price_excl_vat=item.unit_price_excl_vat,
                discount_rate=item.discount_rate,
                discount_amount=item.discount_amount,
                vat_rate=item.vat_rate,
                vat_amount=item.vat_amount,
                net_cost_price=item.net_cost_price,
                suggested_sale_price=item.suggested_sale_price,
                final_sale_price=item.final_sale_price,
                line_total=item.line_total,
            )
            for item in invoice.items
        ],
    )


async def _find_or_create_brand(
    db: DBSession,
    raw_item_name: str,
    seller_code: Optional[str],
    brand_hint: Optional[str],
    supplier: Supplier,
    all_brands: list[Brand],
    auto_created_names: list[str],
) -> Brand:
    haystack = f"{raw_item_name or ''} {seller_code or ''}".upper()

    # 1. Exact/alias match against existing brands
    for brand in all_brands:
        candidates = [brand.name.upper()] + [str(a).upper() for a in (brand.aliases or [])]
        for token in candidates:
            if len(token) >= 2 and re.search(rf"(?<![A-Z0-9]){re.escape(token)}(?![A-Z0-9])", haystack):
                await _ensure_supplier_brand_link(db, supplier.id, brand.id)
                return brand

    # 2. Auto-create new brand from detected hint
    clean_name = (brand_hint or "GENEL MARKA").strip().title()
    clean_name = re.sub(r"\s+", " ", clean_name)[:120]

    # Check case-insensitive collision
    for brand in all_brands:
        if brand.name.lower() == clean_name.lower():
            await _ensure_supplier_brand_link(db, supplier.id, brand.id)
            return brand

    # Derive unique short_code
    letters = re.sub(r"[^A-Z]", "", clean_name.upper())
    base_code = (letters[:3] if len(letters) >= 3 else (letters or "MRK"))
    existing_codes = {b.short_code.upper() for b in all_brands}
    short_code = base_code
    counter = 1
    while short_code in existing_codes:
        short_code = f"{base_code[:2]}{counter}"
        counter += 1

    new_brand = Brand(
        name=clean_name,
        short_code=short_code,
        profit_margin_percent=Decimal("30.00"),
        rounding_rule=RoundingRule.NEAREST_10,
        aliases=[clean_name.upper(), short_code],
    )
    db.add(new_brand)
    await db.flush()
    all_brands.append(new_brand)
    auto_created_names.append(f"{new_brand.name} [{new_brand.short_code}]")
    await _ensure_supplier_brand_link(db, supplier.id, new_brand.id)
    return new_brand


async def _ensure_supplier_brand_link(db: DBSession, supplier_id: int, brand_id: int) -> None:
    exists = (
        await db.execute(
            select(SupplierBrand).where(
                SupplierBrand.supplier_id == supplier_id,
                SupplierBrand.brand_id == brand_id,
            )
        )
    ).scalar_one_or_none()
    if exists is None:
        db.add(SupplierBrand(supplier_id=supplier_id, brand_id=brand_id))
        await db.flush()


async def _import_xml_content(
    db: DBSession,
    raw_xml: str,
    user,
    source: str = "XML_UPLOAD",
) -> PurchaseInvoiceRead:
    try:
        parsed = parse_ubl_tr_invoice(raw_xml)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    # Duplicate ETTN protection
    dup = (
        await db.execute(
            select(PurchaseInvoice).where(PurchaseInvoice.invoice_uuid == parsed.invoice_uuid)
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Bu e-Fatura (ETTN: {parsed.invoice_uuid}, No: {dup.invoice_number}) "
                f"daha önce sisteme aktarılmış (Durum: {dup.status.value})."
            ),
        )

    # Supplier lookup by VKN -> auto-create if missing
    auto_created_supplier = False
    supplier = (
        await db.execute(select(Supplier).where(Supplier.vkn == parsed.supplier.vkn))
    ).scalar_one_or_none()
    if supplier is None:
        supplier = Supplier(
            vkn=parsed.supplier.vkn,
            name=parsed.supplier.name,
            tax_office=parsed.supplier.tax_office,
            phone=parsed.supplier.phone,
            email=parsed.supplier.email,
            address=parsed.supplier.address,
            notes="UBL-TR XML içe aktarım sırasında VKN üzerinden otomatik oluşturuldu.",
        )
        db.add(supplier)
        await db.flush()
        auto_created_supplier = True
        await record_audit_log(
            db,
            action=AuditAction.SUPPLIER_CREATE,
            entity_type="Supplier",
            entity_id=supplier.id,
            user=user,
            new_values=model_to_dict(supplier),
            description=f"e-Fatura XML üzerinden yeni tedarikçi oluşturuldu: {supplier.name} (VKN: {supplier.vkn})",
        )

    all_brands = list((await db.execute(select(Brand))).scalars().all())
    auto_created_brands: list[str] = []

    invoice = PurchaseInvoice(
        branch_id=user.branch_id,
        invoice_uuid=parsed.invoice_uuid,
        invoice_number=parsed.invoice_number,
        supplier_id=supplier.id,
        invoice_date=parsed.invoice_date,
        currency_code=parsed.currency_code,
        subtotal_amount=parsed.subtotal_amount,
        discount_total=parsed.discount_total,
        tax_total=parsed.tax_total,
        total_amount=parsed.total_amount,
        status=InvoiceStatus.DRAFT,
        source=source,
        raw_xml=raw_xml,
        imported_by_id=user.id,
    )
    db.add(invoice)
    await db.flush()

    for line in parsed.items:
        brand = await _find_or_create_brand(
            db,
            raw_item_name=line.raw_item_name,
            seller_code=line.seller_item_code,
            brand_hint=line.detected_brand_hint,
            supplier=supplier,
            all_brands=all_brands,
            auto_created_names=auto_created_brands,
        )
        suggested = calculate_suggested_sale_price(
            line.net_cost_price,
            brand.profit_margin_percent,
            brand.rounding_rule,
        )
        inv_item = PurchaseInvoiceItem(
            invoice_id=invoice.id,
            line_number=line.line_number,
            brand_id=brand.id,
            raw_item_name=line.raw_item_name,
            seller_item_code=line.seller_item_code,
            parsed_model_code=line.parsed_model_code,
            parsed_color_code=line.parsed_color_code,
            parsed_ekartman=line.parsed_ekartman,
            quantity=line.quantity,
            unit_price_excl_vat=line.unit_price_excl_vat,
            discount_rate=line.discount_rate,
            discount_amount=line.discount_amount,
            vat_rate=line.vat_rate,
            vat_amount=line.vat_amount,
            net_cost_price=line.net_cost_price,
            suggested_sale_price=suggested,
            final_sale_price=suggested,
            line_total=line.line_total,
        )
        db.add(inv_item)

    await record_audit_log(
        db,
        action=AuditAction.INVOICE_IMPORT,
        entity_type="PurchaseInvoice",
        entity_id=invoice.id,
        user=user,
        new_values={
            "invoice_uuid": invoice.invoice_uuid,
            "invoice_number": invoice.invoice_number,
            "supplier_vkn": supplier.vkn,
            "total_amount": invoice.total_amount,
            "line_count": len(parsed.items),
            "auto_created_supplier": auto_created_supplier,
            "auto_created_brands": auto_created_brands,
        },
        description=f"UBL-TR e-Fatura taslak olarak aktarıldı: {invoice.invoice_number} ({supplier.name})",
    )
    await db.commit()

    loaded = (
        await db.execute(
            select(PurchaseInvoice)
            .options(
                selectinload(PurchaseInvoice.branch),
                selectinload(PurchaseInvoice.supplier),
                selectinload(PurchaseInvoice.items).selectinload(PurchaseInvoiceItem.brand),
            )
            .where(PurchaseInvoice.id == invoice.id)
        )
    ).scalar_one()
    return _to_read(
        loaded,
        auto_created_supplier=auto_created_supplier,
        auto_created_brands=auto_created_brands,
    )


@router.get("", response_model=list[PurchaseInvoiceRead])
async def list_invoices(
    user: StaffOrAdminUser,
    db: DBSession,
) -> list[PurchaseInvoiceRead]:
    stmt = (
        select(PurchaseInvoice)
        .options(
            selectinload(PurchaseInvoice.branch),
            selectinload(PurchaseInvoice.supplier),
            selectinload(PurchaseInvoice.items).selectinload(PurchaseInvoiceItem.brand),
        )
        .where(PurchaseInvoice.branch_id == user.branch_id)
        .order_by(PurchaseInvoice.created_at.desc(), PurchaseInvoice.id.desc())
    )
    rows = (await db.execute(stmt)).scalars().all()
    return [_to_read(inv) for inv in rows]


@router.get("/{invoice_id}", response_model=PurchaseInvoiceRead)
async def get_invoice(
    invoice_id: int,
    user: StaffOrAdminUser,
    db: DBSession,
) -> PurchaseInvoiceRead:
    inv = (
        await db.execute(
            select(PurchaseInvoice)
            .options(
                selectinload(PurchaseInvoice.branch),
                selectinload(PurchaseInvoice.supplier),
                selectinload(PurchaseInvoice.items).selectinload(PurchaseInvoiceItem.brand),
            )
            .where(PurchaseInvoice.id == invoice_id)
        )
    ).scalar_one_or_none()
    if inv is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fatura bulunamadı.")
    if inv.branch_id != user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca kendi şubenizdeki faturaları görüntüleyebilirsiniz.",
        )
    return _to_read(inv)


@router.post("/upload-xml", response_model=PurchaseInvoiceRead, status_code=status.HTTP_201_CREATED)
async def upload_ubl_xml(
    file: UploadFile = File(...),
    user: StaffOrAdminUser = None,
    db: DBSession = None,
) -> PurchaseInvoiceRead:
    """Upload a local EDM Bilişim UBL-TR .xml e-Fatura file for preview."""
    content = await file.read()
    try:
        raw_xml = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raw_xml = content.decode("iso-8859-9", errors="replace")
    return await _import_xml_content(db, raw_xml, user, source="XML_UPLOAD")


@router.post("/import-sample", response_model=PurchaseInvoiceRead, status_code=status.HTTP_201_CREATED)
async def import_sample_ubl_xml(
    user: StaffOrAdminUser,
    db: DBSession,
) -> PurchaseInvoiceRead:
    """Import a built-in realistic UBL-TR optical distributor invoice for immediate testing."""
    xml_data = SAMPLE_UBL_TR_XML
    if user.branch_id != 1:
        xml_data = xml_data.replace(
            "EDM2026000004821", f"EDM2026S{user.branch_id}004821"
        ).replace(
            "8e6d1c54-3b9a-4d2e-9c1f-202605140001",
            f"8e6d1c54-3b9a-4d2e-9c1f-20260514000{user.branch_id}",
        )
    return await _import_xml_content(db, xml_data, user, source="XML_UPLOAD")


@router.post("/edm/fetch", response_model=list[PurchaseInvoiceRead])
async def fetch_from_edm_soap(
    payload: EDMFetchRequest,
    user: StaffOrAdminUser,
    db: DBSession,
) -> list[PurchaseInvoiceRead]:
    """Pull incoming UBL-TR invoices from EDM Bilişim SOAP/WCF service."""
    client = EDMSoapClient()
    try:
        xml_docs = await client.fetch_incoming_invoices(payload.start_date, payload.end_date)
    except (RuntimeError, NotImplementedError) as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    imported: list[PurchaseInvoiceRead] = []
    for doc in xml_docs:
        imported.append(await _import_xml_content(db, doc, user, source="EDM_API"))
    return imported


@router.post("/{invoice_id}/approve", response_model=PurchaseInvoiceRead)
async def approve_invoice_to_stock(
    invoice_id: int,
    payload: InvoiceApproveRequest,
    user: StaffOrAdminUser,
    db: DBSession,
) -> PurchaseInvoiceRead:
    """
    Approve a DRAFT UBL-TR invoice:
    - Applies any preview edits (final_sale_price, custom_sku, brand, model/color/ekartman)
    - Matches existing Product (by brand + model + color + ekartman) or creates a new Product
      with an independent unique EAN-13 barcode
    - Increments stock_quantity atomically and records AuditLogs
    """
    invoice = (
        await db.execute(
            select(PurchaseInvoice)
            .options(
                selectinload(PurchaseInvoice.branch),
                selectinload(PurchaseInvoice.supplier),
                selectinload(PurchaseInvoice.items).selectinload(PurchaseInvoiceItem.brand),
            )
            .where(PurchaseInvoice.id == invoice_id)
        )
    ).scalar_one_or_none()
    if invoice is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fatura bulunamadı.")
    if invoice.branch_id != user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca kendi şubenizdeki faturaları onaylayabilirsiniz.",
        )
    if invoice.status != InvoiceStatus.DRAFT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Sadece TASLAK (DRAFT) durumundaki faturalar onaylanabilir (Mevcut: {invoice.status.value}).",
        )

    override_map = {ov.item_id: ov for ov in payload.items}
    created_products = 0
    updated_products = 0

    for item in invoice.items:
        ov = override_map.get(item.id)
        if ov is not None:
            if ov.brand_id is not None:
                item.brand_id = ov.brand_id
            if ov.parsed_model_code is not None:
                item.parsed_model_code = ov.parsed_model_code.strip().upper()
            if ov.parsed_color_code is not None:
                item.parsed_color_code = ov.parsed_color_code.strip() or None
            if ov.parsed_ekartman is not None:
                item.parsed_ekartman = ov.parsed_ekartman.strip() or None
            if ov.custom_sku is not None:
                item.custom_sku = ov.custom_sku.strip() or None
            if ov.final_sale_price is not None:
                item.final_sale_price = round_money(ov.final_sale_price)

        brand = (await db.execute(select(Brand).where(Brand.id == item.brand_id))).scalar_one_or_none()
        if brand is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Satır {item.line_number} için geçerli bir marka seçilmelidir.",
            )

        await _ensure_supplier_brand_link(db, invoice.supplier_id, brand.id)

        model_code = (item.parsed_model_code or f"LINE{item.line_number}").upper()
        # Try finding existing product with same brand + model + color + ekartman
        existing_prod = (
            await db.execute(
                select(Product).where(
                    Product.branch_id == user.branch_id,
                    Product.brand_id == brand.id,
                    Product.model_code == model_code,
                    Product.color_code == item.parsed_color_code,
                    Product.ekartman == item.parsed_ekartman,
                )
            )
        ).scalar_one_or_none()

        is_manual = item.final_sale_price != item.suggested_sale_price

        if existing_prod is not None:
            old_snap = model_to_dict(existing_prod)
            existing_prod.stock_quantity += item.quantity
            existing_prod.net_cost_price = item.net_cost_price
            existing_prod.supplier_id = invoice.supplier_id
            if not existing_prod.is_manual_price or is_manual:
                existing_prod.sale_price = item.final_sale_price
                existing_prod.is_manual_price = existing_prod.is_manual_price or is_manual
            if item.custom_sku and not existing_prod.custom_sku:
                existing_prod.custom_sku = item.custom_sku
            item.product_id = existing_prod.id
            updated_products += 1
            await record_audit_log(
                db,
                action=AuditAction.PRODUCT_UPDATE,
                entity_type="Product",
                entity_id=existing_prod.id,
                user=user,
                old_values=old_snap,
                new_values=model_to_dict(existing_prod),
                description=f"Fatura onayından stok arttırıldı (+{item.quantity}): {existing_prod.barcode}",
            )
        else:
            # Generate unique independent EAN-13 barcode
            barcode = None
            for _ in range(25):
                cand = generate_barcode(BarcodeType.EAN13, brand.short_code)
                exists = (await db.execute(select(Product.id).where(Product.barcode == cand))).scalar_one_or_none()
                if exists is None:
                    barcode = cand
                    break
            if not barcode:
                raise HTTPException(status_code=500, detail="Benzersiz barkod üretilemedi.")

            display_name = " ".join(
                p for p in [brand.name, model_code, item.parsed_color_code, item.parsed_ekartman] if p
            )
            product = Product(
                branch_id=user.branch_id,
                barcode=barcode,
                barcode_type=BarcodeType.EAN13,
                custom_sku=item.custom_sku,
                brand_id=brand.id,
                supplier_id=invoice.supplier_id,
                name=display_name,
                model_code=model_code,
                color_code=item.parsed_color_code,
                ekartman=item.parsed_ekartman,
                net_cost_price=item.net_cost_price,
                vat_rate=item.vat_rate,
                sale_price=item.final_sale_price,
                stock_quantity=item.quantity,
                is_manual_price=is_manual,
            )
            db.add(product)
            await db.flush()
            item.product_id = product.id
            created_products += 1
            await record_audit_log(
                db,
                action=AuditAction.PRODUCT_CREATE,
                entity_type="Product",
                entity_id=product.id,
                user=user,
                new_values=model_to_dict(product),
                description=f"Fatura {invoice.invoice_number} ile yeni ürün stoğa alındı: {product.barcode}",
            )

    invoice.status = InvoiceStatus.APPROVED
    invoice.approved_by_id = user.id
    invoice.approved_at = datetime.now(timezone.utc)
    if payload.notes:
        invoice.notes = payload.notes

    await record_audit_log(
        db,
        action=AuditAction.INVOICE_APPROVE,
        entity_type="PurchaseInvoice",
        entity_id=invoice.id,
        user=user,
        old_values={"status": InvoiceStatus.DRAFT.value},
        new_values={
            "status": InvoiceStatus.APPROVED.value,
            "created_products": created_products,
            "updated_products": updated_products,
        },
        description=(
            f"Fatura onaylandı ve stoğa alındı: {invoice.invoice_number} "
            f"(+{created_products} yeni ürün, {updated_products} stok güncelleme)"
        ),
    )
    await db.commit()

    refreshed = (
        await db.execute(
            select(PurchaseInvoice)
            .options(
                selectinload(PurchaseInvoice.branch),
                selectinload(PurchaseInvoice.supplier),
                selectinload(PurchaseInvoice.items).selectinload(PurchaseInvoiceItem.brand),
            )
            .where(PurchaseInvoice.id == invoice.id)
        )
    ).scalar_one()
    return _to_read(refreshed)
