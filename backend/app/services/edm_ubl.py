# Created by Vioniqa
from abc import ABC, abstractmethod
import base64
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
import io
import re
from typing import Optional
import uuid
from xml.sax.saxutils import escape as xml_escape
import zipfile

import httpx
from lxml import etree

from app.core.config import settings
from app.services.pricing import calculate_net_unit_cost, round_money

UBL_NS = {
    "inv": "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2",
    "cac": "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
    "cbc": "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
}

EKARTMAN_REGEX = re.compile(r"\b(\d{2})\s*[-/\[\]xX*]\s*(\d{2})(?:\s*[-/]\s*(\d{3}))?\b")
MODEL_CODE_REGEX = re.compile(r"\b([A-Z]{1,4}\d{3,5}[A-Z]{0,2})\b", re.IGNORECASE)
COLOR_CODE_REGEX = re.compile(r"\b([A-Z0-9]{2,5}/[A-Z0-9]{1,4}|C\d{1,3}|COL\.?\s*[A-Z0-9]+)\b", re.IGNORECASE)

DOC_PREFIX_REGEX = re.compile(r"^(?:\d{10,20}\s+)?(?:[A-Z]{1,4}\d{6,14}\s+)+", re.IGNORECASE)

UTS_UNO_REGEX = re.compile(r"\(UNO\)(\d{8,14})", re.IGNORECASE)

OPTICAL_BRAND_PREFIX_MAP: list[tuple[str, str]] = [
    ("RBR", "Ray-Ban"),
    ("RB", "Ray-Ban"),
    ("PR", "Prada"),
    ("PS", "Prada Linea Rossa"),
    ("DG", "Dolce & Gabbana"),
    ("VO", "Vogue"),
    ("AX", "Armani Exchange"),
    ("EA", "Emporio Armani"),
    ("AR", "Giorgio Armani"),
    ("VE", "Versace"),
    ("BE", "Burberry"),
    ("BV", "Bvlgari"),
    ("MK", "Michael Kors"),
    ("OO", "Oakley"),
    ("PO", "Persol"),
    ("MU", "Miu Miu"),
    ("TF", "Tiffany & Co."),
    ("GG", "Gucci"),
    ("SL", "Saint Laurent"),
]

CONTACT_LENS_BRAND_KEYWORDS: list[tuple[str, str]] = [
    ("ACUVUE", "Acuvue"),
    ("AIR OPTIX", "Alcon"),
    ("DAILIES", "Alcon"),
    ("TOTAL1", "Alcon"),
    ("PRECISION1", "Alcon"),
    ("BIOFINITY", "CooperVision"),
    ("CLARITI", "CooperVision"),
    ("MYDAY", "CooperVision"),
    ("SOFLENS", "Bausch + Lomb"),
    ("PUREVISION", "Bausch + Lomb"),
    ("BIOTRUE", "Bausch + Lomb"),
]

SKIP_LINE_NAME_PATTERNS = (
    "CL_VENDOR_",
    "KARGO",
    "NAKLIYE",
    "NAKLİYE",
    "HIZMET BEDELI",
    "HİZMET BEDELİ",
    "VADE FARKI",
    "KUR FARKI",
    "ESANTIYON",
    "EŞANTİYON",
    "PROMOSYON",
    "POSET",
    "POŞET",
    "AMBALAJ",
)
SKIP_SELLER_CODE_PREFIXES = ("BININ_", "PROMO_", "KARGO", "HIZMET", "SERVIS")

def fix_turkish_mojibake(text: Optional[str]) -> Optional[str]:
    if not text:
        return text
    s = text
    replacements = [
        ("G÷ZLİK", "GÖZLÜK"),
        ("GİNEŞ", "GÜNEŞ"),
        ("İMRANıYE", "ÜMRANİYE"),
        ("İMRANİYE", "ÜMRANİYE"),
        ("«˝narl˝", "Çınarlı"),
        ("÷", "Ö"),
        ("¸", "ü"),
        ("ˆ", "ö"),
        ("˛", "ş"),
        ("«", "Ç"),
        ("Á", "ç"),
        ("–", "Ğ"),
        ("˝", "ı"),
    ]
    for bad, good in replacements:
        s = s.replace(bad, good)
    s = re.sub(r"(?<=[A-ZÇĞÖŞÜ])ı(?=[A-ZÇĞÖŞÜ])", "İ", s)
    s = re.sub(r"(?<=[A-ZÇĞÖŞÜ])ı\b", "İ", s)
    s = re.sub(r"\bı(?=[A-ZÇĞÖŞÜ])", "İ", s)
    return s.strip()

def detect_optical_gender(text: str) -> Optional[str]:
    u = (fix_turkish_mojibake(text) or "").upper()
    if re.search(r"\b(KADIN|KADİN|BAYAN|WOMAN|WOMEN|FEMALE|LADY|LADIES)\b", u):
        return "Kadın"
    if re.search(r"\b(ERKEK|MEN|MAN|MALE|BAY)\b", u):
        return "Erkek"
    if re.search(r"\b(ÇOCUK|COCUK|KIDS|KID|JUNIOR|YOUTH|CHILD|CHILDREN)\b", u):
        return "Çocuk"
    if re.search(r"\b(UNISEX|UNİSEX|UNİSEKS|UNISEKS)\b", u):
        return "Unisex"
    return None

def detect_optical_category(
    text: str,
    seller_code: Optional[str] = None,
    profile_id: Optional[str] = None,
    has_uts: bool = False,
    supplier_name: Optional[str] = None,
) -> str:
    u = (fix_turkish_mojibake(text) or "").upper()
    s = (seller_code or "").strip().upper()
    prof = (profile_id or "").strip().upper()
    sup = (fix_turkish_mojibake(supplier_name) or "").upper()

    if (
        any(kw in u for kw, _ in CONTACT_LENS_BRAND_KEYWORDS)
        or re.search(r"\b(KONTAKT|CONTACT\s*LENS|ASTIGMA|TORIC|TORİK|MULTIFOCAL|LENS)\b", u)
        or s.startswith("CL")
    ):
        return "CONTACT_LENS"

    if (
        re.search(
            r"\b(CAM|ORGANİK|ORGANIK|PROGRESİF|PROGRESIF|BİFOKAL|BIFOKAL|POLİKARBON|POLIKARBON|SHMC|HMC|SUNCONTROL|PHOTOCHROMIC|PHOTOCROMIC|TRANSITIONS|ANTİREFLE|ANTIREFLE|BLUECONTROL|BLUE\s*CUT|ESSILOR|HOYA|ZEISS|SEIKO|RODENSTOCK|1\.50|1\.56|1\.60|1\.61|1\.67|1\.74)\b",
            u,
        )
        or "GÖZLÜK CAM" in sup
        or "GOZLUK CAM" in sup
        or "OPTİK CAM" in sup
        or "OPTIK CAM" in sup
    ):
        return "LENS"

    if re.search(
        r"\b(SOLÜSYON|SOLUSYON|SPREY|KILIF|MENDİL|MENDIL|ZİNCİR|ZINCIR|YEDEK\s*PARÇA|YEDEK\s*PARCA|BURUNLUK|VİDA|VIDA|AKSESUAR)\b",
        u,
    ):
        return "ACCESSORY"

    if re.search(r"\b(OPTİK|OPTIK|OPTICAL|ÇERÇEVE|CERCEVE|FRAME|RX)\b", u):
        return "OPTICAL_FRAME"

    if re.search(r"\b(GÜNEŞ|GUNES|SUN|SUNGLASS|POLARIZED|POLARİZE)\b", u):
        return "SUNGLASSES"

    if s and re.search(r"[0-9][VO]$", s):
        return "OPTICAL_FRAME"

    if prof == "ILAC_TIBBICIHAZ" and has_uts:
        return "CONTACT_LENS"
    return "SUNGLASSES"

def should_skip_invoice_line(
    raw_name: str,
    seller_code: Optional[str],
    unit_price: Decimal,
    line_ext: Decimal,
) -> bool:
    if unit_price <= Decimal("0.00") and line_ext <= Decimal("0.00"):
        return True
    upper_name = (raw_name or "").upper()
    if any(pat in upper_name for pat in SKIP_LINE_NAME_PATTERNS):
        return True
    upper_seller = (seller_code or "").upper()
    if any(upper_seller.startswith(pref) for pref in SKIP_SELLER_CODE_PREFIXES):
        return True
    return False

@dataclass
class ParsedSupplier:
    vkn: str
    name: str
    tax_office: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None

@dataclass
class ParsedInvoiceLine:
    line_number: int
    raw_item_name: str
    seller_item_code: Optional[str]
    detected_brand_hint: Optional[str]
    parsed_model_code: str
    parsed_color_code: Optional[str]
    parsed_ekartman: Optional[str]
    quantity: int
    unit_price_excl_vat: Decimal
    discount_rate: Decimal
    discount_amount: Decimal
    vat_rate: Decimal
    vat_amount: Decimal
    net_cost_price: Decimal
    line_total: Decimal
    custom_sku: Optional[str] = None
    parsed_gender: Optional[str] = None
    parsed_category: str = "SUNGLASSES"

@dataclass
class ParsedUBLInvoice:
    invoice_uuid: str
    invoice_number: str
    invoice_date: date
    currency_code: str
    supplier: ParsedSupplier
    subtotal_amount: Decimal
    discount_total: Decimal
    tax_total: Decimal
    total_amount: Decimal
    items: list[ParsedInvoiceLine] = field(default_factory=list)
    skipped_lines_count: int = 0
    detected_branch_code: Optional[str] = None


def _match_branch_code_from_text(raw_text: str) -> Optional[str]:
    if not raw_text:
        return None
    normalized = (fix_turkish_mojibake(raw_text) or raw_text).upper()
    normalized = (
        normalized.replace("İ", "I")
        .replace("Ğ", "G")
        .replace("Ş", "S")
        .replace("Ü", "U")
        .replace("Ö", "O")
        .replace("Ç", "C")
    )
    has_atakum = bool(re.search(r"\b(ATAKUM|ALPARSLAN|55200)\b", normalized))
    has_meydan = bool(
        re.search(r"\b(MEYDAN|MEYDANI|KAPTANAGA|ORTAKLAR|ILKADIM|55000|55030)\b", normalized)
    )
    if has_atakum and not has_meydan:
        return "ATAKUM"
    if has_meydan and not has_atakum:
        return "MEYDAN"
    if has_atakum:
        return "ATAKUM"
    if has_meydan:
        return "MEYDAN"
    return None


def detect_invoice_branch_code(root: etree._Element) -> Optional[str]:
    for xpath in ("./cac:Delivery", "./cac:AccountingCustomerParty"):
        nodes = root.xpath(xpath, namespaces=UBL_NS)
        if not nodes:
            continue
        combined = " ".join(
            t.strip() for n in nodes for t in n.itertext() if t and t.strip()
        )
        matched = _match_branch_code_from_text(combined)
        if matched:
            return matched
    return None

def _text(node: etree._Element | None, xpath: str) -> Optional[str]:
    if node is None:
        return None
    val = node.xpath(f"string({xpath})", namespaces=UBL_NS)
    cleaned = val.strip() if isinstance(val, str) else ""
    return cleaned or None

def _decimal(node: etree._Element | None, xpath: str, default: str = "0.00") -> Decimal:
    raw = _text(node, xpath)
    if not raw:
        return Decimal(default)
    normalized = raw.replace(",", ".")
    try:
        return Decimal(normalized)
    except InvalidOperation:
        return Decimal(default)

def parse_optical_item_attributes(
    raw_name: str,
    seller_code: Optional[str] = None,
) -> tuple[Optional[str], str, Optional[str], Optional[str], str]:
    cleaned_name = fix_turkish_mojibake(raw_name) or ""
    cleaned_name = DOC_PREFIX_REGEX.sub("", cleaned_name).strip()
    upper_name = cleaned_name.upper()
    clean_seller = (seller_code or "").strip().upper()

    for kw, brand_name in CONTACT_LENS_BRAND_KEYWORDS:
        if kw in upper_name:
            model_part = cleaned_name.strip()[:80]
            return brand_name, model_part, None, None, cleaned_name

    brand_hint: Optional[str] = None
    model_code: Optional[str] = None
    color_code: Optional[str] = None
    ekartman: Optional[str] = None

    seller_no_zero = clean_seller[1:] if clean_seller.startswith("0") and len(clean_seller) > 2 else clean_seller
    for pref, brand_name in OPTICAL_BRAND_PREFIX_MAP:
        if seller_no_zero.startswith(pref):
            brand_hint = brand_name
            model_code = seller_no_zero
            break

    if clean_seller and clean_seller in upper_name:
        after = upper_name.split(clean_seller, 1)[1].strip()
        after = re.sub(r"\s+[A-Z]{2}$", "", after).strip()
        if after:
            parts = after.split()
            ek_full = re.search(r"\b(\d{2})\s*[-xX*]\s*(\d{2})(?:\s*[-]\s*(\d{3}))?\b", after)
            if ek_full:
                p1, p2, p3 = ek_full.group(1), ek_full.group(2), ek_full.group(3)
                ekartman = f"{p1}-{p2}-{p3}" if p3 else f"{p1}-{p2}"
                before_ek = after[: ek_full.start()].strip()
                if before_ek:
                    color_code = before_ek.split()[0]
            elif len(parts) >= 2 and re.fullmatch(r"\d{2}", parts[-1]):
                ekartman = parts[-1]
                color_code = " ".join(parts[:-1])
            elif len(parts) == 1 and re.fullmatch(r"[A-Z0-9/]{5,8}\d{2}", parts[0]):
                color_code = parts[0][:-2]
                ekartman = parts[0][-2:]
            elif len(parts) >= 1:
                color_code = parts[0]

    combined = f"{cleaned_name} {clean_seller}".strip()
    if not ekartman:
        ek_match = EKARTMAN_REGEX.search(combined)
        if ek_match:
            p1, p2, p3 = ek_match.group(1), ek_match.group(2), ek_match.group(3)
            ekartman = f"{p1}-{p2}-{p3}" if p3 else f"{p1}-{p2}"

    if not color_code:
        col_match = COLOR_CODE_REGEX.search(combined)
        if col_match:
            color_code = col_match.group(1).upper().replace(" ", "")

    if not model_code:
        mod_match = MODEL_CODE_REGEX.search(combined)
        if mod_match:
            model_code = mod_match.group(1).upper()
        elif seller_no_zero:
            model_code = seller_no_zero[:80]
        else:
            tokens = [t for t in re.split(r"[\s\-_/]+", cleaned_name) if len(t) >= 3]
            model_code = (tokens[1] if len(tokens) > 1 else (tokens[0] if tokens else "MODEL")).upper()[:80]

    if not brand_hint and model_code:
        for pref, brand_name in OPTICAL_BRAND_PREFIX_MAP:
            if model_code.startswith(pref):
                brand_hint = brand_name
                break

    if not brand_hint and cleaned_name:
        prefix = cleaned_name
        if model_code and model_code in upper_name:
            idx = upper_name.find(model_code)
            if idx > 0:
                prefix = cleaned_name[:idx].strip(" -/|,")
        prefix_clean = re.sub(
            r"\b(METAL|MOLDED|ACETATE|PLASTIC|INJECTED|KADIN|ERKEK|UNISEX|COCUK|ÇOCUK|SUN|GUNES|GÜNEŞ|OPTIK|OPTİK|GOZLUGU|GÖZLÜĞÜ|CERCEVE|ÇERÇEVE|ADET)\b",
            "",
            prefix,
            flags=re.IGNORECASE,
        ).strip(" -/|,")
        if prefix_clean:
            brand_hint = " ".join(prefix_clean.split()[:3])

    return brand_hint, model_code, color_code, ekartman, cleaned_name

def parse_ubl_tr_invoice(xml_content: bytes | str) -> ParsedUBLInvoice:
    raw_bytes = xml_content.encode("utf-8") if isinstance(xml_content, str) else xml_content
    try:
        parser = etree.XMLParser(resolve_entities=False, no_network=True, recover=False)
        root = etree.fromstring(raw_bytes, parser=parser)
    except etree.XMLSyntaxError as exc:
        raise ValueError(f"Geçersiz UBL-TR XML formatı: {exc}") from exc

    invoice_uuid = _text(root, "./cbc:UUID")
    invoice_number = _text(root, "./cbc:ID")
    issue_date_str = _text(root, "./cbc:IssueDate")
    profile_id = _text(root, "./cbc:ProfileID")
    currency_code = _text(root, "./cbc:DocumentCurrencyCode") or "TRY"

    if not invoice_uuid:
        raise ValueError("XML içinde zorunlu ETTN (cbc:UUID) bulunamadı.")
    if not invoice_number:
        raise ValueError("XML içinde fatura numarası (cbc:ID) bulunamadı.")

    try:
        invoice_date = date.fromisoformat(issue_date_str[:10]) if issue_date_str else date.today()
    except ValueError:
        invoice_date = date.today()

    party_nodes = root.xpath("./cac:AccountingSupplierParty/cac:Party", namespaces=UBL_NS)
    party = party_nodes[0] if party_nodes else None
    if party is None:
        raise ValueError("XML içinde tedarikçi bilgisi (AccountingSupplierParty) bulunamadı.")

    vkn = (
        _text(party, "./cac:PartyIdentification/cbc:ID[@schemeID='VKN']")
        or _text(party, "./cac:PartyIdentification/cbc:ID[@schemeID='TCKN']")
        or _text(party, "./cac:PartyIdentification/cbc:ID")
    )
    if not vkn:
        raise ValueError("Tedarikçi VKN/TCKN bilgisi XML içinde bulunamadı.")

    supplier_name = _text(party, "./cac:PartyName/cbc:Name")
    if not supplier_name:
        first_name = _text(party, "./cac:Person/cbc:FirstName") or ""
        family_name = _text(party, "./cac:Person/cbc:FamilyName") or ""
        supplier_name = f"{first_name} {family_name}".strip() or f"Tedarikçi {vkn}"

    street = _text(party, "./cac:PostalAddress/cbc:StreetName")
    district = _text(party, "./cac:PostalAddress/cbc:CitySubdivisionName")
    city = _text(party, "./cac:PostalAddress/cbc:CityName")
    address = ", ".join(p for p in [street, district, city] if p) or None

    supplier = ParsedSupplier(
        vkn=vkn.strip()[:11],
        name=(fix_turkish_mojibake(supplier_name.strip()) or supplier_name.strip())[:255],
        tax_office=(fix_turkish_mojibake(_text(party, "./cac:PartyTaxScheme/cac:TaxScheme/cbc:Name")) or "")[:120] or None,
        phone=(_text(party, "./cac:Contact/cbc:Telephone") or "")[:30] or None,
        email=(_text(party, "./cac:Contact/cbc:ElectronicMail") or "")[:255] or None,
        address=fix_turkish_mojibake(address),
    )

    lmt_nodes = root.xpath("./cac:LegalMonetaryTotal", namespaces=UBL_NS)
    lmt = lmt_nodes[0] if lmt_nodes else None
    subtotal_amount = _decimal(lmt, "./cbc:LineExtensionAmount")
    discount_total = _decimal(lmt, "./cbc:AllowanceTotalAmount")
    tax_total = _decimal(root, "./cac:TaxTotal/cbc:TaxAmount")
    total_amount = _decimal(lmt, "./cbc:PayableAmount") or _decimal(lmt, "./cbc:TaxInclusiveAmount")
    invoice_default_vat_str = _text(root, "./cac:TaxTotal/cac:TaxSubtotal/cbc:Percent") or "20.00"

    line_nodes = root.xpath("./cac:InvoiceLine", namespaces=UBL_NS)
    if not line_nodes:
        raise ValueError("XML içinde fatura satırı (cac:InvoiceLine) bulunamadı.")

    def _line_sort_key(node: etree._Element) -> tuple[int, str]:
        raw_id = _text(node, "./cbc:ID") or ""
        return (int(raw_id), raw_id) if raw_id.isdigit() else (999999, raw_id)

    line_nodes = sorted(line_nodes, key=_line_sort_key)

    items: list[ParsedInvoiceLine] = []
    skipped_lines_count = 0
    for line in line_nodes:
        item_name = _text(line, "./cac:Item/cbc:Name") or ""
        item_desc = _text(line, "./cac:Item/cbc:Description") or ""
        xml_brand_name = _text(line, "./cac:Item/cbc:BrandName") or ""
        xml_model_name = _text(line, "./cac:Item/cbc:ModelName") or ""
        seller_code = _text(line, "./cac:Item/cac:SellersItemIdentification/cbc:ID")
        if item_desc and item_name:
            if item_name.lower() in item_desc.lower() or (
                seller_code and item_name.strip().lower() == seller_code.strip().lower()
            ):
                raw_name_orig = item_desc
            elif item_desc.lower() in item_name.lower():
                raw_name_orig = item_name
            else:
                raw_name_orig = f"{item_name} — {item_desc}"
        else:
            raw_name_orig = item_desc or item_name or f"Satır {len(items) + 1}"
        qty_dec = _decimal(line, "./cbc:InvoicedQuantity", "1")
        if qty_dec <= Decimal("0"):
            skipped_lines_count += 1
            continue
        quantity = max(int(qty_dec), 1)

        unit_price = _decimal(line, "./cac:Price/cbc:PriceAmount")
        line_ext = _decimal(line, "./cbc:LineExtensionAmount")
        if unit_price == Decimal("0.00") and line_ext > Decimal("0.00"):
            unit_price = round_money(line_ext / Decimal(quantity))

        if should_skip_invoice_line(raw_name_orig, seller_code, unit_price, line_ext):
            skipped_lines_count += 1
            continue

        discount_amount = Decimal("0.00")
        discount_rate = Decimal("0.00")
        for ac in line.xpath("./cac:AllowanceCharge", namespaces=UBL_NS):
            indicator = (_text(ac, "./cbc:ChargeIndicator") or "false").lower()
            if indicator == "false":
                discount_amount += _decimal(ac, "./cbc:Amount")

        gross_line = unit_price * Decimal(quantity)
        if discount_amount == Decimal("0.00") and gross_line > line_ext > Decimal("0.00"):
            discount_amount = round_money(gross_line - line_ext)

        if discount_amount > Decimal("0.00") and gross_line > Decimal("0.00"):
            eff_rate = (discount_amount / gross_line) * Decimal("100")
            discount_rate = min(round_money(eff_rate), Decimal("999.99"))

        vat_rate = min(
            max(_decimal(line, "./cac:TaxTotal/cac:TaxSubtotal/cbc:Percent", invoice_default_vat_str), Decimal("0.00")),
            Decimal("100.00"),
        )
        vat_amount_raw = _text(line, "./cac:TaxTotal/cbc:TaxAmount")
        vat_amount = _decimal(line, "./cac:TaxTotal/cbc:TaxAmount") if vat_amount_raw else None

        net_cost = calculate_net_unit_cost(
            unit_price_excl_vat=unit_price,
            quantity=quantity,
            discount_amount=discount_amount,
            vat_rate=vat_rate,
            vat_amount=vat_amount,
        )
        computed_vat = (
            round_money(vat_amount)
            if vat_amount is not None
            else round_money(max(unit_price * Decimal(quantity) - discount_amount, Decimal("0.00")) * vat_rate / Decimal("100"))
        )
        line_total = round_money(net_cost * Decimal(quantity))

        uts_raw = _text(line, "./cac:Item/cac:AdditionalItemIdentification/cbc:ID[@schemeID='TIBBICIHAZ']")
        custom_sku: Optional[str] = None
        if uts_raw:
            uno_match = UTS_UNO_REGEX.search(uts_raw)
            if uno_match:
                custom_sku = uno_match.group(1)

        brand_hint, model_code, color_code, ekartman, cleaned_name = parse_optical_item_attributes(
            raw_name_orig, seller_code
        )
        if xml_brand_name:
            brand_hint = (fix_turkish_mojibake(xml_brand_name) or xml_brand_name).strip()[:120]
        if xml_model_name and not model_code:
            model_code = xml_model_name.strip().upper()[:80]
        detected_gender = detect_optical_gender(cleaned_name)
        detected_category = detect_optical_category(
            cleaned_name,
            seller_code=seller_code,
            profile_id=profile_id,
            has_uts=bool(uts_raw),
            supplier_name=supplier.name,
        )

        items.append(
            ParsedInvoiceLine(
                line_number=len(items) + 1,
                raw_item_name=cleaned_name[:500],
                seller_item_code=seller_code[:120] if seller_code else None,
                detected_brand_hint=brand_hint,
                parsed_model_code=(model_code or f"LINE{len(items) + 1}")[:80],
                parsed_color_code=color_code[:50] if color_code else None,
                parsed_ekartman=ekartman[:32] if ekartman else None,
                quantity=quantity,
                unit_price_excl_vat=round_money(unit_price),
                discount_rate=discount_rate,
                discount_amount=round_money(discount_amount),
                vat_rate=round_money(vat_rate),
                vat_amount=computed_vat,
                net_cost_price=net_cost,
                line_total=line_total,
                custom_sku=custom_sku[:64] if custom_sku else None,
                parsed_gender=detected_gender[:20] if detected_gender else None,
                parsed_category=(detected_category or "SUNGLASSES")[:30],
            )
        )

    if total_amount == Decimal("0.00"):
        total_amount = round_money(sum((i.line_total for i in items), Decimal("0.00")))

    detected_branch_code = detect_invoice_branch_code(root)

    return ParsedUBLInvoice(
        invoice_uuid=invoice_uuid[:64],
        invoice_number=invoice_number[:64],
        invoice_date=invoice_date,
        currency_code=currency_code[:10],
        supplier=supplier,
        subtotal_amount=round_money(subtotal_amount),
        discount_total=round_money(discount_total),
        tax_total=round_money(tax_total),
        total_amount=round_money(total_amount),
        items=items,
        skipped_lines_count=skipped_lines_count,
        detected_branch_code=detected_branch_code,
    )

@dataclass
class EDMInvoiceHeader:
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


class EDMClientBase(ABC):

    @abstractmethod
    async def fetch_incoming_invoices(
        self,
        start_date: date,
        end_date: date,
    ) -> list[str]:
        raise NotImplementedError


EDM_LIVE_WSDL_URL = "https://portal2.edmbilisim.com.tr/EFaturaEDM/EFaturaEDM.svc"
EDM_TEST_WSDL_URL = "https://test.edmbilisim.com.tr/EFaturaEDM21ea/EFaturaEDM.svc"


class EDMSoapClient(EDMClientBase):

    def __init__(
        self,
        wsdl_url: str | None = None,
        username: str | None = None,
        password: str | None = None,
    ) -> None:
        raw_url = (wsdl_url if wsdl_url is not None else settings.EDM_SOAP_WSDL_URL or "").strip()
        if raw_url.lower().endswith("?wsdl"):
            raw_url = raw_url[:-5]
        self.wsdl_url = raw_url
        self.username = (username if username is not None else settings.EDM_USERNAME or "").strip()
        self.password = (password if password is not None else settings.EDM_PASSWORD or "").strip()

    @property
    def is_configured(self) -> bool:
        return bool(self.wsdl_url and self.username and self.password)

    @property
    def environment(self) -> str:
        return "TEST" if "test." in self.wsdl_url.lower() else "LIVE"

    def _require_configured(self) -> None:
        if not self.is_configured:
            raise RuntimeError(
                "EDM Bilişim SOAP API bilgileri tanımlı değil. Sistem → EDM ekranından bilgilerinizi girebilirsiniz."
            )

    def _build_request_header(self, session_id: str) -> str:
        now_iso = datetime.now(timezone(timedelta(hours=3))).isoformat()
        channel = "TEST" if self.environment == "TEST" else "VIOPTIC"
        return (
            '<REQUEST_HEADER xmlns="">'
            f"<SESSION_ID>{xml_escape(session_id)}</SESSION_ID>"
            f"<CLIENT_TXN_ID>{uuid.uuid4()}</CLIENT_TXN_ID>"
            f"<ACTION_DATE>{now_iso}</ACTION_DATE>"
            "<REASON>Vioptic ERP e-Fatura Entegrasyonu</REASON>"
            "<APPLICATION_NAME>Vioptic ERP</APPLICATION_NAME>"
            "<HOSTNAME>vioptic</HOSTNAME>"
            f"<CHANNEL_NAME>{channel}</CHANNEL_NAME>"
            "<COMPRESSED>N</COMPRESSED>"
            "</REQUEST_HEADER>"
        )

    async def _soap_post(
        self,
        client: httpx.AsyncClient,
        action: str,
        body_xml: str,
    ) -> etree._Element:
        envelope = (
            '<?xml version="1.0" encoding="utf-8"?>'
            '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/">'
            '<s:Body xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
            'xmlns:xsd="http://www.w3.org/2001/XMLSchema">'
            f"{body_xml}"
            "</s:Body>"
            "</s:Envelope>"
        )
        headers = {
            "Content-Type": "text/xml; charset=utf-8",
            "SoapAction": action,
        }
        try:
            resp = await client.post(self.wsdl_url, content=envelope.encode("utf-8"), headers=headers)
        except httpx.HTTPError as exc:
            raise RuntimeError(f"EDM sunucusuna bağlanılamadı: {exc}") from exc

        try:
            xml_parser = etree.XMLParser(resolve_entities=False, no_network=True)
            root = etree.fromstring(resp.content, parser=xml_parser)
        except etree.XMLSyntaxError as exc:
            raise RuntimeError(f"EDM yanıtı geçerli XML değil (HTTP {resp.status_code}).") from exc

        fault = (
            root.xpath('string(//*[local-name()="ERROR_LONG_DES"])').strip()
            or root.xpath('string(//*[local-name()="ERROR_SHORT_DES"])').strip()
            or root.xpath('string(//*[local-name()="faultstring"])').strip()
        )
        if resp.status_code >= 400 or fault:
            raise RuntimeError(fault or f"EDM servisi hata döndürdü (HTTP {resp.status_code}).")
        return root

    async def _login(self, client: httpx.AsyncClient) -> str:
        body = (
            '<LoginRequest xmlns="http://tempuri.org/">'
            f"{self._build_request_header('0')}"
            f'<USER_NAME xmlns="">{xml_escape(self.username)}</USER_NAME>'
            f'<PASSWORD xmlns="">{xml_escape(self.password)}</PASSWORD>'
            "</LoginRequest>"
        )
        root = await self._soap_post(client, "LoginRequest", body)
        session_id = root.xpath('string(//*[local-name()="SESSION_ID"])').strip()
        if not session_id:
            raise RuntimeError("EDM giriş başarılı görünse de SESSION_ID alınamadı.")
        return session_id

    async def _logout(self, client: httpx.AsyncClient, session_id: str) -> None:
        try:
            body = (
                '<LogoutRequest xmlns="http://tempuri.org/">'
                f"{self._build_request_header(session_id)}"
                "</LogoutRequest>"
            )
            await self._soap_post(client, "LogoutRequest", body)
        except Exception:
            pass

    async def test_connection(self) -> tuple[bool, str]:
        self._require_configured()
        async with httpx.AsyncClient(timeout=25.0) as client:
            session_id = await self._login(client)
            await self._logout(client, session_id)
        env_label = "Canlı Ortam" if self.environment == "LIVE" else "Test Ortamı"
        return True, f"EDM Bilişim ({env_label}) oturum testi başarılı."

    @staticmethod
    def _decode_text_content(b64_text: str, preferred_exts: tuple[str, ...] = (".xml",)) -> str:
        max_bytes = 10 * 1024 * 1024
        raw_bytes = base64.b64decode(b64_text.strip())
        if len(raw_bytes) > max_bytes:
            raise RuntimeError("EDM içerik boyutu 10 MB üst sınırını aşıyor.")
        if raw_bytes[:2] == b"PK":
            with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
                names = zf.namelist()
                chosen = next(
                    (n for n in names if any(n.lower().endswith(ext) for ext in preferred_exts)),
                    names[0] if names else None,
                )
                if not chosen:
                    raise RuntimeError("EDM ZIP içeriği boş.")
                info = zf.getinfo(chosen)
                if info.file_size > max_bytes:
                    raise RuntimeError("EDM ZIP içeriği 10 MB üst sınırını aşıyor.")
                with zf.open(chosen) as fh:
                    raw_bytes = fh.read(max_bytes + 1)
                if len(raw_bytes) > max_bytes:
                    raise RuntimeError("EDM ZIP içeriği 10 MB üst sınırını aşıyor.")
        try:
            return raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            return raw_bytes.decode("iso-8859-9", errors="replace")

    @staticmethod
    def _decode_invoice_content(b64_text: str) -> str:
        return EDMSoapClient._decode_text_content(b64_text, (".xml",))

    async def list_invoice_headers(
        self,
        start_date: date,
        end_date: date,
        *,
        direction: str = "IN",
        limit: int = 50,
    ) -> list[EDMInvoiceHeader]:
        self._require_configured()
        norm_dir = "OUT" if direction.upper() == "OUT" else "IN"
        if end_date < start_date:
            raise RuntimeError("Bitiş tarihi başlangıç tarihinden önce olamaz.")

        windows: list[tuple[date, date]] = []
        cursor = start_date
        while cursor <= end_date:
            win_end = min(cursor + timedelta(days=90), end_date)
            windows.append((cursor, win_end))
            cursor = win_end + timedelta(days=1)
        windows.reverse()

        seen_uuids: set[str] = set()
        results: list[EDMInvoiceHeader] = []

        async with httpx.AsyncClient(timeout=45.0) as client:
            session_id = await self._login(client)
            try:
                for win_start, win_end in windows:
                    remaining = max(1, limit - len(results))
                    body = (
                        '<GetInvoiceRequest xmlns="http://tempuri.org/">'
                        f"{self._build_request_header(session_id)}"
                        '<INVOICE_SEARCH_KEY xmlns="">'
                        f"<LIMIT>{remaining}</LIMIT>"
                        f"<START_DATE>{win_start.isoformat()}</START_DATE>"
                        f"<END_DATE>{win_end.isoformat()}</END_DATE>"
                        "<READ_INCLUDED>true</READ_INCLUDED>"
                        f"<DIRECTION>{norm_dir}</DIRECTION>"
                        "</INVOICE_SEARCH_KEY>"
                        '<HEADER_ONLY xmlns="">Y</HEADER_ONLY>'
                        '<INVOICE_CONTENT_TYPE xmlns="">XML</INVOICE_CONTENT_TYPE>'
                        "</GetInvoiceRequest>"
                    )
                    root = await self._soap_post(client, "GetInvoiceRequest", body)
                    for inv in root.xpath('//*[local-name()="INVOICE"]'):
                        inv_uuid = (inv.get("UUID") or "").strip()
                        if not inv_uuid or inv_uuid in seen_uuids:
                            continue
                        seen_uuids.add(inv_uuid)
                        inv_id = (inv.get("ID") or "").strip()
                        sender = inv.xpath('string(.//*[local-name()="SENDER"])').strip()
                        supplier = inv.xpath('string(.//*[local-name()="SUPPLIER"])').strip()
                        customer = inv.xpath('string(.//*[local-name()="CUSTOMER"])').strip()
                        issue_date = inv.xpath('string(.//*[local-name()="ISSUE_DATE"])').strip()
                        payable_raw = inv.xpath('string(.//*[local-name()="PAYABLE_AMOUNT"])').strip()
                        currency = inv.xpath('string(.//*[local-name()="PAYABLE_AMOUNT"]/@currencyID)').strip() or "TRY"
                        profile_id = inv.xpath('string(.//*[local-name()="PROFILEID"])').strip() or None
                        inv_status = inv.xpath('string(.//*[local-name()="STATUS"])').strip() or None
                        try:
                            payable = Decimal(payable_raw.replace(",", ".")) if payable_raw else Decimal("0.00")
                        except InvalidOperation:
                            payable = Decimal("0.00")
                        results.append(
                            EDMInvoiceHeader(
                                invoice_uuid=inv_uuid,
                                invoice_number=inv_id or inv_uuid[:16],
                                issue_date=issue_date,
                                sender_vkn=sender,
                                supplier_name=supplier or sender or "Bilinmeyen Tedarikçi",
                                customer_name=customer,
                                payable_amount=round_money(payable),
                                currency_code=currency,
                                direction=norm_dir,
                                profile_id=profile_id,
                                status=inv_status,
                            )
                        )
                        if len(results) >= limit:
                            break
                    if len(results) >= limit:
                        break
            finally:
                await self._logout(client, session_id)

        results.sort(key=lambda h: (h.issue_date or "", h.invoice_number), reverse=True)
        return results

    async def fetch_invoices_xml_by_uuids(
        self,
        uuids: list[str],
        *,
        direction: str = "IN",
    ) -> list[tuple[str, str]]:
        self._require_configured()
        norm_dir = "OUT" if direction.upper() == "OUT" else "IN"
        clean_uuids = [u.strip() for u in uuids if u and u.strip()]
        if not clean_uuids:
            return []

        docs: list[tuple[str, str]] = []
        async with httpx.AsyncClient(timeout=60.0) as client:
            session_id = await self._login(client)
            try:
                for inv_uuid in clean_uuids:
                    body = (
                        '<GetInvoiceRequest xmlns="http://tempuri.org/">'
                        f"{self._build_request_header(session_id)}"
                        '<INVOICE_SEARCH_KEY xmlns="">'
                        f"<UUID>{xml_escape(inv_uuid)}</UUID>"
                        "<READ_INCLUDED>true</READ_INCLUDED>"
                        f"<DIRECTION>{norm_dir}</DIRECTION>"
                        "</INVOICE_SEARCH_KEY>"
                        '<HEADER_ONLY xmlns="">N</HEADER_ONLY>'
                        '<INVOICE_CONTENT_TYPE xmlns="">XML</INVOICE_CONTENT_TYPE>'
                        "</GetInvoiceRequest>"
                    )
                    root = await self._soap_post(client, "GetInvoiceRequest", body)
                    content_nodes = root.xpath('//*[local-name()="CONTENT"]')
                    if not content_nodes or not (content_nodes[0].text or "").strip():
                        raise RuntimeError(f"EDM faturası için XML içeriği alınamadı (UUID: {inv_uuid}).")
                    xml_str = self._decode_invoice_content(content_nodes[0].text or "")
                    docs.append((inv_uuid, xml_str))
            finally:
                await self._logout(client, session_id)
        return docs

    async def fetch_invoice_html_by_uuid(
        self,
        invoice_uuid: str,
        *,
        direction: str = "IN",
    ) -> str:
        self._require_configured()
        norm_dir = "OUT" if direction.upper() == "OUT" else "IN"
        clean_uuid = invoice_uuid.strip()
        if not clean_uuid:
            raise RuntimeError("Fatura UUID boş olamaz.")

        async with httpx.AsyncClient(timeout=45.0) as client:
            session_id = await self._login(client)
            try:
                for content_type, exts in (("HTML", (".html", ".htm")), ("XML", (".xml",))):
                    try:
                        body = (
                            '<GetInvoiceRequest xmlns="http://tempuri.org/">'
                            f"{self._build_request_header(session_id)}"
                            '<INVOICE_SEARCH_KEY xmlns="">'
                            f"<UUID>{xml_escape(clean_uuid)}</UUID>"
                            "<READ_INCLUDED>true</READ_INCLUDED>"
                            f"<DIRECTION>{norm_dir}</DIRECTION>"
                            "</INVOICE_SEARCH_KEY>"
                            '<HEADER_ONLY xmlns="">N</HEADER_ONLY>'
                            f'<INVOICE_CONTENT_TYPE xmlns="">{content_type}</INVOICE_CONTENT_TYPE>'
                            "</GetInvoiceRequest>"
                        )
                        root = await self._soap_post(client, "GetInvoiceRequest", body)
                        content_nodes = root.xpath('//*[local-name()="CONTENT"]')
                        if not content_nodes or not (content_nodes[0].text or "").strip():
                            continue
                        decoded = self._decode_text_content(content_nodes[0].text or "", exts)
                        if content_type == "HTML" and (
                            "<html" in decoded.lower() or "<table" in decoded.lower() or "<body" in decoded.lower()
                        ):
                            return _sanitize_invoice_html(decoded)
                        if content_type == "XML":
                            return render_ubl_tr_to_html(decoded)
                    except Exception:
                        if content_type == "XML":
                            raise
                        continue
            finally:
                await self._logout(client, session_id)
        raise RuntimeError(f"Fatura HTML önizlemesi alınamadı (UUID: {clean_uuid}).")

    async def fetch_incoming_invoices(
        self,
        start_date: date,
        end_date: date,
        limit: int = 20,
    ) -> list[str]:
        headers = await self.list_invoice_headers(start_date, end_date, direction="IN", limit=limit)
        if not headers:
            return []
        docs = await self.fetch_invoices_xml_by_uuids([h.invoice_uuid for h in headers], direction="IN")
        return [xml_str for _, xml_str in docs]


_INVOICE_CSP_META = (
    '<meta http-equiv="Content-Security-Policy" '
    'content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data:;" />'
)


def _sanitize_invoice_html(raw_html: str) -> str:
    cleaned = raw_html or ""
    cleaned = re.sub(
        r"<\s*(script|iframe|object|embed|applet|base|form)\b[^>]*>.*?<\s*/\s*\1\s*>",
        "",
        cleaned,
        flags=re.IGNORECASE | re.DOTALL,
    )
    cleaned = re.sub(
        r"<\s*(script|iframe|object|embed|applet|base|form)\b[^>]*/?>",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(
        r"<\s*meta\b[^>]*http-equiv\s*=\s*[\"']?\s*refresh\b[^>]*>",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(
        r"\s+on[a-z0-9_-]+\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(
        r"(href|src|action|xlink:href)\s*=\s*([\"'])\s*(?:javascript|vbscript):.*?\2",
        r"\1=\2#\2",
        cleaned,
        flags=re.IGNORECASE,
    )
    if re.search(r"<\s*head\b[^>]*>", cleaned, flags=re.IGNORECASE):
        cleaned = re.sub(
            r"(<\s*head\b[^>]*>)",
            rf"\1{_INVOICE_CSP_META}",
            cleaned,
            count=1,
            flags=re.IGNORECASE,
        )
    else:
        cleaned = f"{_INVOICE_CSP_META}{cleaned}"
    return cleaned


def _render_fallback_invoice_html(raw_xml: str) -> str:
    parsed = parse_ubl_tr_invoice(raw_xml)

    def esc(val: object) -> str:
        return xml_escape(str(val or ""))

    rows_html = []
    for line in parsed.items:
        rows_html.append(
            f"<tr>"
            f"<td class='c'>{line.line_number}</td>"
            f"<td><div class='b'>{esc(line.raw_item_name)}</div>"
            f"<div class='s'>{esc(line.seller_item_code or '')}</div></td>"
            f"<td class='r'>{line.quantity}</td>"
            f"<td class='r'>{line.unit_price_excl_vat:,.2f}</td>"
            f"<td class='r'>%{line.discount_rate:,.2f}</td>"
            f"<td class='r'>%{line.vat_rate:,.0f}</td>"
            f"<td class='r b'>{line.line_total:,.2f} {esc(parsed.currency_code)}</td>"
            f"</tr>"
        )
    return f"""<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>e-Fatura · {esc(parsed.invoice_number)}</title>
<style>
  body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; color: #171717; margin: 24px; background: #fff; font-size: 12.5px; }}
  .hdr {{ display: flex; justify-content: space-between; border-bottom: 2px solid #171717; padding-bottom: 12px; margin-bottom: 16px; }}
  .title {{ font-size: 18px; font-weight: 700; letter-spacing: 0.02em; }}
  .meta {{ text-align: right; font-family: monospace; font-size: 11.5px; line-height: 1.6; }}
  .box {{ border: 1px solid #d4d4d4; padding: 10px 12px; margin-bottom: 16px; background: #fafafa; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 8px; }}
  th, td {{ border: 1px solid #d4d4d4; padding: 7px 8px; vertical-align: top; }}
  th {{ background: #f3f4f6; text-align: left; font-size: 11px; text-transform: uppercase; }}
  .r {{ text-align: right; font-variant-numeric: tabular-nums; }}
  .c {{ text-align: center; }}
  .b {{ font-weight: 600; }}
  .s {{ font-size: 11px; color: #666; font-family: monospace; margin-top: 2px; }}
  .totals {{ margin-top: 16px; margin-left: auto; width: 320px; }}
  .totals td {{ border: 1px solid #d4d4d4; padding: 6px 10px; }}
  .grand {{ background: #171717; color: #fff; font-weight: 700; }}
</style>
</head>
<body>
  <div class="hdr">
    <div>
      <div class="title">e-FATURA</div>
      <div style="margin-top:4px;font-weight:600;">{esc(parsed.supplier.name)}</div>
      <div class="s">VKN: {esc(parsed.supplier.vkn)} {('· ' + esc(parsed.supplier.tax_office)) if parsed.supplier.tax_office else ''}</div>
      {f'<div class="s">{esc(parsed.supplier.address)}</div>' if parsed.supplier.address else ''}
    </div>
    <div class="meta">
      <div><strong>Fatura No:</strong> {esc(parsed.invoice_number)}</div>
      <div><strong>Tarih:</strong> {esc(parsed.invoice_date)}</div>
      <div><strong>ETTN:</strong> {esc(parsed.invoice_uuid)}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th class="c" style="width:36px;">#</th>
        <th>Mal / Hizmet</th>
        <th class="r" style="width:60px;">Miktar</th>
        <th class="r" style="width:95px;">Birim Fiyat</th>
        <th class="r" style="width:75px;">İskonto</th>
        <th class="r" style="width:55px;">KDV</th>
        <th class="r" style="width:115px;">Tutar</th>
      </tr>
    </thead>
    <tbody>{"".join(rows_html)}</tbody>
  </table>
  <table class="totals">
    <tr><td>Mal Hizmet Toplam</td><td class="r">{parsed.subtotal_amount:,.2f} {esc(parsed.currency_code)}</td></tr>
    <tr><td>Toplam İskonto</td><td class="r">{parsed.discount_total:,.2f} {esc(parsed.currency_code)}</td></tr>
    <tr><td>Hesaplanan KDV</td><td class="r">{parsed.tax_total:,.2f} {esc(parsed.currency_code)}</td></tr>
    <tr class="grand"><td>Ödenecek Tutar</td><td class="r">{parsed.total_amount:,.2f} {esc(parsed.currency_code)}</td></tr>
  </table>
</body>
</html>"""


def render_ubl_tr_to_html(raw_xml: str) -> str:
    if not raw_xml or not raw_xml.strip():
        raise ValueError("Fatura XML içeriği bulunamadı.")

    parser = etree.XMLParser(resolve_entities=False, no_network=True, recover=True)
    xml_doc = etree.fromstring(raw_xml.encode("utf-8"), parser=parser)

    for node in xml_doc.xpath('//*[local-name()="EmbeddedDocumentBinaryObject"]'):
        b64_val = (node.text or "").strip()
        if not b64_val:
            continue
        fname = (node.get("filename") or "").lower()
        mime = (node.get("mimeCode") or "").lower()
        try:
            decoded = base64.b64decode(b64_val)
        except Exception:
            continue
        if len(decoded) > 512 * 1024:
            continue
        head = decoded[:600].lower()
        is_xslt = (
            fname.endswith(".xslt")
            or fname.endswith(".xsl")
            or "xsl" in mime
            or b"xsl:stylesheet" in head
            or b"xsl:transform" in head
        )
        if not is_xslt:
            continue
        try:
            xslt_doc = etree.fromstring(decoded, parser=parser)
            transform = etree.XSLT(xslt_doc, access_control=etree.XSLTAccessControl.DENY_ALL)
            result = transform(xml_doc)
            html_out = str(result)
            if html_out and ("<html" in html_out.lower() or "<table" in html_out.lower()):
                return _sanitize_invoice_html(html_out)
        except Exception:
            continue

    return _sanitize_invoice_html(_render_fallback_invoice_html(raw_xml))

SAMPLE_UBL_TR_XML = """<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:UBLVersionID>2.1</cbc:UBLVersionID>
  <cbc:CustomizationID>TR1.2</cbc:CustomizationID>
  <cbc:ProfileID>TICARIFATURA</cbc:ProfileID>
  <cbc:ID>EDM2026000004821</cbc:ID>
  <cbc:UUID>9f4c2b80-7a11-4e92-b830-202611230001</cbc:UUID>
  <cbc:IssueDate>2026-11-23</cbc:IssueDate>
  <cbc:DocumentCurrencyCode>TRY</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyIdentification>
        <cbc:ID schemeID="VKN">6090123456</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyName>
        <cbc:Name>LUXOTTICA GOZLUK ENDUSTRI VE TICARET A.S.</cbc:Name>
      </cac:PartyName>
      <cac:PostalAddress>
        <cbc:StreetName>Cumhuriyet Mah. Optik Cad. No:12</cbc:StreetName>
        <cbc:CitySubdivisionName>Cigli</cbc:CitySubdivisionName>
        <cbc:CityName>Izmir</cbc:CityName>
      </cac:PostalAddress>
      <cac:PartyTaxScheme>
        <cac:TaxScheme>
          <cbc:Name>Buyuk Mukellefler VD</cbc:Name>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:Contact>
        <cbc:Telephone>+90 232 000 11 22</cbc:Telephone>
        <cbc:ElectronicMail>fatura@luxottica-ornek.com</cbc:ElectronicMail>
      </cac:Contact>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="TRY">3060.00</cbc:TaxAmount>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="TRY">17000.00</cbc:LineExtensionAmount>
    <cbc:AllowanceTotalAmount currencyID="TRY">1700.00</cbc:AllowanceTotalAmount>
    <cbc:TaxInclusiveAmount currencyID="TRY">18360.00</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="TRY">18360.00</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:InvoiceLine>
    <cbc:ID>1</cbc:ID>
    <cbc:InvoicedQuantity unitCode="C62">2</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="TRY">5400.00</cbc:LineExtensionAmount>
    <cac:AllowanceCharge>
      <cbc:ChargeIndicator>false</cbc:ChargeIndicator>
      <cbc:MultiplierFactorNumeric>0.10</cbc:MultiplierFactorNumeric>
      <cbc:Amount currencyID="TRY">600.00</cbc:Amount>
    </cac:AllowanceCharge>
    <cac:TaxTotal>
      <cbc:TaxAmount currencyID="TRY">1080.00</cbc:TaxAmount>
      <cac:TaxSubtotal>
        <cbc:Percent>20</cbc:Percent>
      </cac:TaxSubtotal>
    </cac:TaxTotal>
    <cac:Item>
      <cbc:Name>RAY-BAN RB3025 001/58 58-14-135 GUNES GOZLUGU</cbc:Name>
      <cac:SellersItemIdentification>
        <cbc:ID>0RB30250015858</cbc:ID>
      </cac:SellersItemIdentification>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="TRY">3000.00</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>
  <cac:InvoiceLine>
    <cbc:ID>2</cbc:ID>
    <cbc:InvoicedQuantity unitCode="C62">2</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="TRY">4500.00</cbc:LineExtensionAmount>
    <cac:AllowanceCharge>
      <cbc:ChargeIndicator>false</cbc:ChargeIndicator>
      <cbc:MultiplierFactorNumeric>0.10</cbc:MultiplierFactorNumeric>
      <cbc:Amount currencyID="TRY">500.00</cbc:Amount>
    </cac:AllowanceCharge>
    <cac:TaxTotal>
      <cbc:TaxAmount currencyID="TRY">900.00</cbc:TaxAmount>
      <cac:TaxSubtotal>
        <cbc:Percent>20</cbc:Percent>
      </cac:TaxSubtotal>
    </cac:TaxTotal>
    <cac:Item>
      <cbc:Name>ARMANI EXCHANGE AX4080S 8158/87 54-18-140 GUNES GOZLUGU</cbc:Name>
      <cac:SellersItemIdentification>
        <cbc:ID>0AX4080S815887</cbc:ID>
      </cac:SellersItemIdentification>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="TRY">2500.00</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>
  <cac:InvoiceLine>
    <cbc:ID>3</cbc:ID>
    <cbc:InvoicedQuantity unitCode="C62">2</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="TRY">5400.00</cbc:LineExtensionAmount>
    <cac:AllowanceCharge>
      <cbc:ChargeIndicator>false</cbc:ChargeIndicator>
      <cbc:MultiplierFactorNumeric>0.10</cbc:MultiplierFactorNumeric>
      <cbc:Amount currencyID="TRY">600.00</cbc:Amount>
    </cac:AllowanceCharge>
    <cac:TaxTotal>
      <cbc:TaxAmount currencyID="TRY">1080.00</cbc:TaxAmount>
      <cac:TaxSubtotal>
        <cbc:Percent>20</cbc:Percent>
      </cac:TaxSubtotal>
    </cac:TaxTotal>
    <cac:Item>
      <cbc:Name>VOGUE VO5211S W44/87 54-18-140 GUNES GOZLUGU</cbc:Name>
      <cac:SellersItemIdentification>
        <cbc:ID>0VO5211SW4487</cbc:ID>
      </cac:SellersItemIdentification>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="TRY">3000.00</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>
</Invoice>
"""
