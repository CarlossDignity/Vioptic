# Created by Vioniqa
from datetime import datetime, timezone
from decimal import Decimal
import re
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select, update
from sqlalchemy.orm import selectinload

from app.core.audit import model_to_dict, record_audit_log
from app.core.deps import (
    AdminUser,
    DBSession,
    require_permission,
    resolve_user_allowed_branch_ids,
    resolve_user_permissions,
)
from app.models.enums import AuditAction, BarcodeType, InvoiceStatus, ProductCategory, RoundingRule, UserRole
from app.models.models import (
    Branch,
    Brand,
    Product,
    PurchaseInvoice,
    PurchaseInvoiceItem,
    Supplier,
    SupplierBrand,
    User,
)
from app.schemas.invoice import (
    EDMFetchRequest,
    EDMImportUUIDsRequest,
    EDMInvoicePreviewItem,
    EDMPreviewHtmlRequest,
    EDMStatusRead,
    InvoiceApproveRequest,
    InvoiceHtmlPreviewRead,
    PurchaseInvoiceItemRead,
    PurchaseInvoiceRead,
)
from app.api.endpoints.edm import resolve_edm_client
from app.services.barcode import generate_barcode
from app.services.edm_ubl import (
    EDMSoapClient,
    SAMPLE_UBL_TR_XML,
    parse_ubl_tr_invoice,
    render_ubl_tr_to_html,
)
from app.services.pricing import calculate_suggested_sale_price, round_money

InvoiceViewer = Annotated[User, Depends(require_permission("invoices", "view"))]
InvoiceImporter = Annotated[User, Depends(require_permission("invoices", "import"))]
InvoiceApprover = Annotated[User, Depends(require_permission("invoices", "approve"))]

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
        supplier_phone=invoice.supplier.phone if invoice.supplier else None,
        supplier_tax_office=invoice.supplier.tax_office if invoice.supplier else None,
        supplier_address=invoice.supplier.address if invoice.supplier else None,
        supplier_is_registered=bool(invoice.supplier.is_active) if invoice.supplier else False,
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
                parsed_gender=item.parsed_gender,
                parsed_category=item.parsed_category,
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

async def _match_existing_brand(
    db: DBSession,
    raw_item_name: str,
    seller_code: Optional[str],
    brand_hint: Optional[str],
    supplier: Supplier,
    all_brands: list[Brand],
) -> Optional[Brand]:
    linked_ids = set(
        (
            await db.execute(
                select(SupplierBrand.brand_id).where(SupplierBrand.supplier_id == supplier.id)
            )
        ).scalars().all()
    )
    ordered_brands = [b for b in all_brands if b.id in linked_ids] + [
        b for b in all_brands if b.id not in linked_ids
    ]

    hint_upper = (brand_hint or "").strip().upper()
    haystack = f"{raw_item_name or ''} {seller_code or ''} {hint_upper}".upper()

    if hint_upper:
        for brand in ordered_brands:
            tokens = {brand.name.upper(), brand.short_code.upper()} | {
                str(a).upper() for a in (brand.aliases or [])
            }
            if hint_upper in tokens:
                return brand

    for brand in ordered_brands:
        candidates = [brand.name.upper()] + [str(a).upper() for a in (brand.aliases or [])]
        for token in candidates:
            if len(token) >= 2 and re.search(rf"(?<![A-Z0-9]){re.escape(token)}(?![A-Z0-9])", haystack):
                return brand

    return None

def _learn_brand_alias(brand: Brand, seller_code: Optional[str], raw_item_name: str) -> None:
    aliases = [str(a).upper() for a in (brand.aliases or [])]
    candidates: list[str] = []
    if seller_code:
        clean = seller_code.strip().upper()
        m = re.match(r"^0?([A-Z]{2,4})[\s0-9]", clean)
        if m:
            pref = m.group(1)
            if len(pref) >= 2 and pref not in {"BIN", "OTH", "CL", "SKU"}:
                candidates.append(pref)
    if not candidates and raw_item_name:
        first_word = re.split(r"[\s\-_/]+", raw_item_name.strip().upper())[0]
        if len(first_word) >= 3 and first_word.isalpha() and first_word not in {
            "METAL", "ACETATE", "MOLDED", "KADIN", "ERKEK", "UNISEX", "GUNES", "GÜNEŞ", "OPTIK", "OPTİK"
        }:
            candidates.append(first_word)

    changed = False
    for tok in candidates:
        if tok not in aliases:
            aliases.append(tok)
            changed = True
    if changed:
        brand.aliases = aliases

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
    auto_approve: bool = False,
) -> PurchaseInvoiceRead:
    try:
        parsed = parse_ubl_tr_invoice(raw_xml)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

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
            is_active=False,
            notes="Kayıtsız tedarikçi taslağı — fatura onaylandığında aktif tedarikçi olur.",
        )
        db.add(supplier)
        await db.flush()
        auto_created_supplier = True

    all_brands = list((await db.execute(select(Brand))).scalars().all())
    auto_created_brands: list[str] = []

    target_branch_id = user.branch_id
    if parsed.detected_branch_code:
        detected_branch = (
            await db.execute(
                select(Branch).where(
                    Branch.code == parsed.detected_branch_code,
                    Branch.is_active.is_(True),
                )
            )
        ).scalar_one_or_none()
        if detected_branch is not None:
            allowed_ids = resolve_user_allowed_branch_ids(user)
            if user.role == UserRole.ADMIN or detected_branch.id in allowed_ids:
                target_branch_id = detected_branch.id

    invoice = PurchaseInvoice(
        branch_id=target_branch_id,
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
        notes=(
            f"{parsed.skipped_lines_count} adet 0 TL / sistem satırı otomatik filtrelendi."
            if parsed.skipped_lines_count > 0
            else None
        ),
        raw_xml=raw_xml,
        imported_by_id=user.id,
    )
    db.add(invoice)
    await db.flush()

    for line in parsed.items:
        brand = await _match_existing_brand(
            db,
            raw_item_name=line.raw_item_name,
            seller_code=line.seller_item_code,
            brand_hint=line.detected_brand_hint,
            supplier=supplier,
            all_brands=all_brands,
        )
        if brand is not None:
            suggested = calculate_suggested_sale_price(
                line.net_cost_price,
                brand.profit_margin_percent,
                brand.rounding_rule,
            )
        else:
            suggested = calculate_suggested_sale_price(
                line.net_cost_price,
                Decimal("30.00"),
                RoundingRule.NEAREST_10,
            )
        inv_item = PurchaseInvoiceItem(
            invoice_id=invoice.id,
            line_number=line.line_number,
            brand_id=brand.id if brand is not None else None,
            raw_item_name=line.raw_item_name,
            seller_item_code=line.seller_item_code,
            parsed_model_code=line.parsed_model_code,
            parsed_color_code=line.parsed_color_code,
            parsed_ekartman=line.parsed_ekartman,
            parsed_gender=line.parsed_gender,
            parsed_category=line.parsed_category,
            custom_sku=line.custom_sku,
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

    if auto_approve and source == "EDM_API" and supplier.is_active:
        loaded_check = (
            await db.execute(
                select(PurchaseInvoice)
                .options(selectinload(PurchaseInvoice.items))
                .where(PurchaseInvoice.id == invoice.id)
            )
        ).scalar_one()
        if len(loaded_check.items) > 0 and all(it.brand_id is not None for it in loaded_check.items):
            return await approve_invoice_to_stock(
                invoice_id=invoice.id,
                payload=InvoiceApproveRequest(
                    items=[],
                    target_branch_id=invoice.branch_id,
                    notes="EDM API %100 eşleşme ile otomatik stoğa alındı.",
                ),
                user=user,
                db=db,
            )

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
    user: InvoiceViewer,
    db: DBSession,
) -> list[PurchaseInvoiceRead]:
    stmt = (
        select(PurchaseInvoice)
        .options(
            selectinload(PurchaseInvoice.branch),
            selectinload(PurchaseInvoice.supplier),
            selectinload(PurchaseInvoice.items).selectinload(PurchaseInvoiceItem.brand),
        )
        .order_by(PurchaseInvoice.created_at.desc(), PurchaseInvoice.id.desc())
    )
    if user.role != UserRole.ADMIN:
        allowed_ids = resolve_user_allowed_branch_ids(user)
        stmt = stmt.where(PurchaseInvoice.branch_id.in_(allowed_ids))
    rows = (await db.execute(stmt)).scalars().all()
    return [_to_read(inv) for inv in rows]

@router.get("/{invoice_id}", response_model=PurchaseInvoiceRead)
async def get_invoice(
    invoice_id: int,
    user: InvoiceViewer,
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
    if user.role != UserRole.ADMIN and inv.branch_id not in resolve_user_allowed_branch_ids(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca yetkili olduğunuz şubelerdeki faturaları görüntüleyebilirsiniz.",
        )
    return _to_read(inv)

MAX_XML_BYTES = 5 * 1024 * 1024

@router.post("/upload-xml", response_model=PurchaseInvoiceRead, status_code=status.HTTP_201_CREATED)
async def upload_ubl_xml(
    user: InvoiceImporter,
    db: DBSession,
    file: UploadFile = File(...),
) -> PurchaseInvoiceRead:
    if file.filename and not file.filename.lower().endswith(".xml"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Yalnızca .xml uzantılı UBL-TR e-Fatura dosyaları yüklenebilir.",
        )
    content = await file.read(MAX_XML_BYTES + 1)
    if len(content) > MAX_XML_BYTES:
        raise HTTPException(
            status_code=413,
            detail="XML dosyası en fazla 5 MB olabilir.",
        )
    try:
        raw_xml = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raw_xml = content.decode("iso-8859-9", errors="replace")
    return await _import_xml_content(db, raw_xml, user, source="XML_UPLOAD")

@router.post("/import-sample", response_model=PurchaseInvoiceRead, status_code=status.HTTP_201_CREATED)
async def import_sample_ubl_xml(
    user: InvoiceImporter,
    db: DBSession,
) -> PurchaseInvoiceRead:
    xml_data = SAMPLE_UBL_TR_XML
    if user.branch_id != 1:
        xml_data = xml_data.replace(
            "EDM2026000004821", f"EDM2026S{user.branch_id}004821"
        ).replace(
            "9f4c2b80-7a11-4e92-b830-202611230001",
            f"9f4c2b80-7a11-4e92-b830-20261123{user.branch_id:04d}",
        )
    return await _import_xml_content(db, xml_data, user, source="XML_UPLOAD")

@router.get("/edm/status", response_model=EDMStatusRead)
async def get_edm_status(
    _user: InvoiceViewer,
    db: DBSession,
) -> EDMStatusRead:
    client, _source = await resolve_edm_client(db)
    return EDMStatusRead(
        configured=client.is_configured,
        environment=client.environment,
        endpoint=client.wsdl_url,
        username=client.username,
    )


@router.post("/edm/preview", response_model=list[EDMInvoicePreviewItem])
async def preview_edm_invoices(
    payload: EDMFetchRequest,
    _user: InvoiceImporter,
    db: DBSession,
) -> list[EDMInvoicePreviewItem]:
    client, _source = await resolve_edm_client(db)
    try:
        headers = await client.list_invoice_headers(
            payload.start_date,
            payload.end_date,
            direction=payload.direction,
            limit=payload.limit,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    existing_uuids = set(
        (
            await db.execute(
                select(PurchaseInvoice.invoice_uuid).where(
                    PurchaseInvoice.invoice_uuid.in_([h.invoice_uuid for h in headers])
                )
            )
        ).scalars().all()
    ) if headers else set()

    return [
        EDMInvoicePreviewItem(
            invoice_uuid=h.invoice_uuid,
            invoice_number=h.invoice_number,
            issue_date=h.issue_date,
            sender_vkn=h.sender_vkn,
            supplier_name=h.supplier_name,
            customer_name=h.customer_name,
            payable_amount=h.payable_amount,
            currency_code=h.currency_code,
            direction=h.direction,
            profile_id=h.profile_id,
            status=h.status,
            already_imported=h.invoice_uuid in existing_uuids,
        )
        for h in headers
    ]


@router.post("/edm/preview-html", response_model=InvoiceHtmlPreviewRead)
async def preview_edm_invoice_html(
    payload: EDMPreviewHtmlRequest,
    _user: InvoiceImporter,
    db: DBSession,
) -> InvoiceHtmlPreviewRead:
    client, _source = await resolve_edm_client(db)
    try:
        html = await client.fetch_invoice_html_by_uuid(
            payload.invoice_uuid,
            direction=payload.direction,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    return InvoiceHtmlPreviewRead(invoice_uuid=payload.invoice_uuid, html=html)


@router.get("/{invoice_id}/html", response_model=InvoiceHtmlPreviewRead)
async def get_invoice_html_preview(
    invoice_id: int,
    user: InvoiceViewer,
    db: DBSession,
) -> InvoiceHtmlPreviewRead:
    inv = (
        await db.execute(select(PurchaseInvoice).where(PurchaseInvoice.id == invoice_id))
    ).scalar_one_or_none()
    if inv is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fatura bulunamadı.")
    if user.role != UserRole.ADMIN and inv.branch_id not in resolve_user_allowed_branch_ids(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca yetkili olduğunuz şubelerdeki faturaları görüntüleyebilirsiniz.",
        )
    if not inv.raw_xml:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bu fatura için ham XML kaydı bulunamadı.",
        )
    html = render_ubl_tr_to_html(inv.raw_xml)
    return InvoiceHtmlPreviewRead(
        invoice_number=inv.invoice_number,
        invoice_uuid=inv.invoice_uuid,
        html=html,
    )


@router.post("/edm/import-uuids", response_model=list[PurchaseInvoiceRead])
async def import_edm_invoices_by_uuids(
    payload: EDMImportUUIDsRequest,
    user: InvoiceImporter,
    db: DBSession,
) -> list[PurchaseInvoiceRead]:
    if payload.auto_approve and user.role != UserRole.ADMIN:
        if not resolve_user_permissions(user).get("invoices", {}).get("approve", False):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Otomatik stok onayı için fatura onay yetkisi gereklidir.",
            )
    client, _source = await resolve_edm_client(db)
    try:
        docs = await client.fetch_invoices_xml_by_uuids(
            payload.uuids,
            direction=payload.direction,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    imported: list[PurchaseInvoiceRead] = []
    for _inv_uuid, xml_doc in docs:
        try:
            imported.append(
                await _import_xml_content(
                    db,
                    xml_doc,
                    user,
                    source="EDM_API",
                    auto_approve=payload.auto_approve,
                )
            )
        except HTTPException as exc:
            if exc.status_code == status.HTTP_409_CONFLICT:
                continue
            raise
    return imported


@router.post("/edm/fetch", response_model=list[PurchaseInvoiceRead])
async def fetch_from_edm_soap(
    payload: EDMFetchRequest,
    user: InvoiceImporter,
    db: DBSession,
) -> list[PurchaseInvoiceRead]:
    client, _source = await resolve_edm_client(db)
    try:
        xml_docs = await client.fetch_incoming_invoices(
            payload.start_date,
            payload.end_date,
            limit=payload.limit,
        )
    except (RuntimeError, NotImplementedError) as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    imported: list[PurchaseInvoiceRead] = []
    for doc in xml_docs:
        try:
            imported.append(await _import_xml_content(db, doc, user, source="EDM_API", auto_approve=False))
        except HTTPException as exc:
            if exc.status_code == status.HTTP_409_CONFLICT:
                continue
            raise
    return imported

@router.post("/{invoice_id}/approve", response_model=PurchaseInvoiceRead)
async def approve_invoice_to_stock(
    invoice_id: int,
    payload: InvoiceApproveRequest,
    user: InvoiceApprover,
    db: DBSession,
) -> PurchaseInvoiceRead:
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
    allowed_ids = resolve_user_allowed_branch_ids(user)
    if user.role != UserRole.ADMIN and invoice.branch_id not in allowed_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Yalnızca yetkili olduğunuz şubelerdeki faturaları onaylayabilirsiniz.",
        )
    if invoice.status != InvoiceStatus.DRAFT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Sadece TASLAK (DRAFT) durumundaki faturalar onaylanabilir (Mevcut: {invoice.status.value}).",
        )

    target_branch_id = payload.target_branch_id or invoice.branch_id
    target_branch = (
        await db.execute(
            select(Branch).where(Branch.id == target_branch_id, Branch.is_active.is_(True))
        )
    ).scalar_one_or_none()
    if target_branch is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Geçerli bir hedef şube seçilmelidir.")
    if user.role != UserRole.ADMIN and target_branch_id not in allowed_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Seçilen hedef şubeye stok işleme yetkiniz bulunmamaktadır.",
        )

    now_utc = datetime.now(timezone.utc)
    claim_res = await db.execute(
        update(PurchaseInvoice)
        .where(
            PurchaseInvoice.id == invoice_id,
            PurchaseInvoice.status == InvoiceStatus.DRAFT,
        )
        .values(
            branch_id=target_branch_id,
            status=InvoiceStatus.APPROVED,
            approved_by_id=user.id,
            approved_at=now_utc,
        )
    )
    if (claim_res.rowcount or 0) != 1:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Fatura eşzamanlı olarak zaten onaylanmış.",
        )
    invoice.branch_id = target_branch_id

    override_map = {ov.item_id: ov for ov in payload.items}
    created_products = 0
    updated_products = 0

    if invoice.supplier is not None and not invoice.supplier.is_active:
        invoice.supplier.is_active = True

    for item in list(invoice.items):
        ov = override_map.get(item.id)
        if ov is not None and ov.skip:
            await db.delete(item)
            continue
        if ov is not None:
            if ov.brand_id is not None:
                item.brand_id = ov.brand_id
            if ov.parsed_model_code is not None:
                item.parsed_model_code = ov.parsed_model_code.strip().upper()[:80]
            if ov.parsed_color_code is not None:
                item.parsed_color_code = ov.parsed_color_code.strip()[:50] or None
            if ov.parsed_ekartman is not None:
                item.parsed_ekartman = ov.parsed_ekartman.strip()[:32] or None
            if ov.parsed_gender is not None:
                item.parsed_gender = ov.parsed_gender.strip()[:20] or None
            if ov.parsed_category is not None:
                item.parsed_category = ov.parsed_category.strip()[:30] or None
            if ov.custom_sku is not None:
                item.custom_sku = ov.custom_sku.strip()[:64] or None
            if ov.final_sale_price is not None:
                item.final_sale_price = round_money(ov.final_sale_price)

        brand = (await db.execute(select(Brand).where(Brand.id == item.brand_id))).scalar_one_or_none()
        if brand is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Satır {item.line_number} için geçerli bir marka seçilmelidir (veya satırı hariç tutun).",
            )

        await _ensure_supplier_brand_link(db, invoice.supplier_id, brand.id)
        _learn_brand_alias(brand, item.seller_item_code, item.raw_item_name)

        model_code = (item.parsed_model_code or f"LINE{item.line_number}").upper()[:80]
        existing_prod = (
            await db.execute(
                select(Product)
                .where(
                    Product.branch_id == target_branch_id,
                    Product.brand_id == brand.id,
                    Product.model_code == model_code,
                    Product.color_code == item.parsed_color_code,
                    Product.ekartman == item.parsed_ekartman,
                )
                .order_by(Product.id.asc())
            )
        ).scalars().first()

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
                sku_taken = (
                    await db.execute(
                        select(Product.id).where(
                            Product.branch_id == target_branch_id,
                            Product.custom_sku == item.custom_sku,
                            Product.id != existing_prod.id,
                        )
                    )
                ).scalars().first()
                if sku_taken is None:
                    existing_prod.custom_sku = item.custom_sku
            if item.parsed_gender and not existing_prod.gender:
                existing_prod.gender = item.parsed_gender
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
            barcode = None
            for _ in range(25):
                cand = generate_barcode(BarcodeType.EAN13, brand.short_code)
                exists = (await db.execute(select(Product.id).where(Product.barcode == cand))).scalar_one_or_none()
                if exists is None:
                    barcode = cand
                    break
            if not barcode:
                raise HTTPException(status_code=500, detail="Benzersiz barkod üretilemedi.")

            resolved_sku = item.custom_sku
            if resolved_sku:
                sku_taken = (
                    await db.execute(
                        select(Product.id).where(
                            Product.branch_id == target_branch_id,
                            Product.custom_sku == resolved_sku,
                        )
                    )
                ).scalars().first()
                if sku_taken is not None:
                    resolved_sku = f"{resolved_sku[:54]}-{barcode[-6:]}"

            display_name = " ".join(
                p for p in [brand.name, model_code, item.parsed_color_code, item.parsed_ekartman] if p
            )[:255]
            try:
                resolved_category = ProductCategory(item.parsed_category) if item.parsed_category else ProductCategory.SUNGLASSES
            except ValueError:
                resolved_category = ProductCategory.SUNGLASSES

            product = Product(
                branch_id=target_branch_id,
                barcode=barcode,
                barcode_type=BarcodeType.EAN13,
                custom_sku=resolved_sku,
                brand_id=brand.id,
                supplier_id=invoice.supplier_id,
                category=resolved_category,
                name=display_name,
                model_code=model_code,
                color_code=item.parsed_color_code,
                ekartman=item.parsed_ekartman,
                gender=item.parsed_gender,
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
    invoice.approved_at = now_utc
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
            f"Fatura onaylandı ve {target_branch.name} stoğuna alındı: {invoice.invoice_number} "
            f"(+{created_products} yeni ürün, {updated_products} stok güncelleme)"
        ),
    )
    await db.commit()

    from app.services.marketplace import trigger_auto_marketplace_sync

    synced_pids = [it.product_id for it in invoice.items if it.product_id]
    if synced_pids:
        await trigger_auto_marketplace_sync(db, synced_pids)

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

@router.delete("/{invoice_id}")
async def delete_invoice(
    invoice_id: int,
    admin: AdminUser,
    db: DBSession,
) -> dict[str, str]:
    invoice = (
        await db.execute(
            select(PurchaseInvoice)
            .options(selectinload(PurchaseInvoice.items))
            .where(PurchaseInvoice.id == invoice_id)
        )
    ).scalar_one_or_none()
    if invoice is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fatura bulunamadı.")
    if invoice.status == InvoiceStatus.APPROVED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Onaylanıp stoğa alınmış faturalar silinemez. (Yalnızca taslak faturalar silinebilir.)",
        )

    inv_no = invoice.invoice_number
    inv_uuid = invoice.invoice_uuid
    sup_id = invoice.supplier_id
    for item in list(invoice.items):
        await db.delete(item)
    await db.delete(invoice)
    await db.flush()

    sup = (await db.execute(select(Supplier).where(Supplier.id == sup_id))).scalar_one_or_none()
    if sup is not None and not sup.is_active:
        remaining_inv = (
            await db.execute(select(PurchaseInvoice.id).where(PurchaseInvoice.supplier_id == sup_id))
        ).first()
        remaining_prod = (
            await db.execute(select(Product.id).where(Product.supplier_id == sup_id))
        ).first()
        if remaining_inv is None and remaining_prod is None:
            await db.delete(sup)

    await record_audit_log(
        db,
        action=AuditAction.INVOICE_DELETE,
        entity_type="PurchaseInvoice",
        entity_id=invoice_id,
        user=admin,
        old_values={"invoice_number": inv_no, "invoice_uuid": inv_uuid},
        description=f"Taslak fatura silindi (ADMIN): {inv_no} (ETTN: {inv_uuid})",
    )
    await db.commit()
    return {"message": f"{inv_no} numaralı fatura silindi."}
