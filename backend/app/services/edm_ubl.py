# Created by Vioniqa
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal, InvalidOperation
import re
from typing import Optional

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
) -> str:
    u = (fix_turkish_mojibake(text) or "").upper()
    s = (seller_code or "").strip().upper()
    prof = (profile_id or "").strip().upper()

    if (
        any(kw in u for kw, _ in CONTACT_LENS_BRAND_KEYWORDS)
        or re.search(r"\b(KONTAKT|CONTACT\s*LENS|ASTIGMA|TORIC|TORİK|MULTIFOCAL|LENS)\b", u)
        or s.startswith("CL")
        or (prof == "ILAC_TIBBICIHAZ" and has_uts)
    ):
        return "CONTACT_LENS"

    if re.search(
        r"\b(CAM|ORGANİK|ORGANIK|PROGRESİF|PROGRESIF|BİFOKAL|BIFOKAL|POLİKARBON|POLIKARBON|ESSILOR|HOYA|ZEISS|SEIKO|RODENSTOCK|1\.56|1\.60|1\.67|1\.74)\b",
        u,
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
        vkn=vkn.strip(),
        name=fix_turkish_mojibake(supplier_name.strip()) or supplier_name.strip(),
        tax_office=fix_turkish_mojibake(_text(party, "./cac:PartyTaxScheme/cac:TaxScheme/cbc:Name")),
        phone=_text(party, "./cac:Contact/cbc:Telephone"),
        email=_text(party, "./cac:Contact/cbc:ElectronicMail"),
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
        raw_name_orig = _text(line, "./cac:Item/cbc:Name") or f"Satır {len(items) + 1}"
        seller_code = _text(line, "./cac:Item/cac:SellersItemIdentification/cbc:ID")
        qty_dec = _decimal(line, "./cbc:InvoicedQuantity", "1")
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
                mult = _decimal(ac, "./cbc:MultiplierFactorNumeric")
                if mult > Decimal("0"):
                    discount_rate = round_money(mult * Decimal("100") if mult <= Decimal("1") else mult)

        if discount_amount == Decimal("0.00") and unit_price * Decimal(quantity) > line_ext > Decimal("0.00"):
            discount_amount = round_money(unit_price * Decimal(quantity) - line_ext)

        if discount_rate == Decimal("0.00") and discount_amount > Decimal("0.00") and unit_price > Decimal("0.00"):
            discount_rate = round_money((discount_amount / (unit_price * Decimal(quantity))) * Decimal("100"))

        vat_rate = _decimal(line, "./cac:TaxTotal/cac:TaxSubtotal/cbc:Percent", invoice_default_vat_str)
        vat_amount_raw = _text(line, "./cac:TaxTotal/cbc:TaxAmount")
        vat_amount = Decimal(vat_amount_raw.replace(",", ".")) if vat_amount_raw else None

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
        detected_gender = detect_optical_gender(cleaned_name)
        detected_category = detect_optical_category(
            cleaned_name,
            seller_code=seller_code,
            profile_id=profile_id,
            has_uts=bool(uts_raw),
        )

        items.append(
            ParsedInvoiceLine(
                line_number=len(items) + 1,
                raw_item_name=cleaned_name,
                seller_item_code=seller_code,
                detected_brand_hint=brand_hint,
                parsed_model_code=model_code,
                parsed_color_code=color_code,
                parsed_ekartman=ekartman,
                quantity=quantity,
                unit_price_excl_vat=round_money(unit_price),
                discount_rate=discount_rate,
                discount_amount=round_money(discount_amount),
                vat_rate=round_money(vat_rate),
                vat_amount=computed_vat,
                net_cost_price=net_cost,
                line_total=line_total,
                custom_sku=custom_sku,
                parsed_gender=detected_gender,
                parsed_category=detected_category,
            )
        )

    if total_amount == Decimal("0.00"):
        total_amount = round_money(sum((i.line_total for i in items), Decimal("0.00")))

    return ParsedUBLInvoice(
        invoice_uuid=invoice_uuid,
        invoice_number=invoice_number,
        invoice_date=invoice_date,
        currency_code=currency_code,
        supplier=supplier,
        subtotal_amount=round_money(subtotal_amount),
        discount_total=round_money(discount_total),
        tax_total=round_money(tax_total),
        total_amount=round_money(total_amount),
        items=items,
        skipped_lines_count=skipped_lines_count,
    )

class EDMClientBase(ABC):

    @abstractmethod
    async def fetch_incoming_invoices(
        self,
        start_date: date,
        end_date: date,
    ) -> list[str]:
        raise NotImplementedError

class EDMSoapClient(EDMClientBase):

    def __init__(
        self,
        wsdl_url: str | None = None,
        username: str | None = None,
        password: str | None = None,
    ) -> None:
        self.wsdl_url = wsdl_url or settings.EDM_SOAP_WSDL_URL
        self.username = username or settings.EDM_USERNAME
        self.password = password or settings.EDM_PASSWORD

    @property
    def is_configured(self) -> bool:
        return bool(self.wsdl_url and self.username and self.password)

    async def fetch_incoming_invoices(
        self,
        start_date: date,
        end_date: date,
    ) -> list[str]:
        if not self.is_configured:
            raise RuntimeError(
                "EDM Bilişim SOAP API bilgileri (.env -> EDM_SOAP_WSDL_URL, EDM_USERNAME, EDM_PASSWORD) "
                "tanımlı değil. Şimdilik lokal .xml dosya yükleme ekranını kullanabilirsiniz."
            )
        raise NotImplementedError(
            f"EDM SOAP çağrısı ({self.wsdl_url}, {start_date}..{end_date}) canlı kimlik doğrulama "
            "bilgileri ile etkinleştirilmeye hazır."
        )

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
