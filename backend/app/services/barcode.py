# Created by Vioniqa
import random
from decimal import Decimal

from app.core.config import settings
from app.models.enums import BarcodeType

def compute_ean13_check_digit(first_12: str) -> str:
    if len(first_12) != 12 or not first_12.isdigit():
        raise ValueError("EAN-13 prefix must be exactly 12 digits.")
    total = sum(
        int(ch) * (1 if idx % 2 == 0 else 3)
        for idx, ch in enumerate(first_12)
    )
    return str((10 - (total % 10)) % 10)

def generate_ean13_barcode(prefix: str = "200") -> str:
    body_len = 12 - len(prefix)
    random_body = "".join(str(random.randint(0, 9)) for _ in range(body_len))
    first_12 = f"{prefix}{random_body}"
    return f"{first_12}{compute_ean13_check_digit(first_12)}"

def generate_code128_barcode(brand_short_code: str, sequence_hint: int | None = None) -> str:
    code = (brand_short_code or "OPT").upper()[:4]
    suffix = f"{sequence_hint:06d}" if sequence_hint is not None else f"{random.randint(100000, 999999)}"
    return f"RO{code}{suffix}"

def generate_barcode(
    barcode_type: BarcodeType = BarcodeType.EAN13,
    brand_short_code: str = "RO",
) -> str:
    if barcode_type == BarcodeType.CODE128:
        return generate_code128_barcode(brand_short_code)
    return generate_ean13_barcode()

def _zpl_escape(text: str) -> str:
    replacements = {
        "İ": "I", "ı": "i", "Ğ": "G", "ğ": "g",
        "Ü": "U", "ü": "u", "Ş": "S", "ş": "s",
        "Ö": "O", "ö": "o", "Ç": "C", "ç": "c",
        "^": " ", "~": " ", "\r": " ", "\n": " ", "\t": " ",
    }
    out = text or ""
    for src, dst in replacements.items():
        out = out.replace(src, dst)
    return "".join(ch for ch in out if 32 <= ord(ch) <= 126)

def generate_optical_label_zpl(
    *,
    barcode: str,
    barcode_type: BarcodeType,
    brand_code: str,
    model_code: str,
    color_code: str | None,
    ekartman: str | None,
    sale_price: Decimal,
    label_size: str = "70x10",
    store_name: str | None = None,
) -> str:
    store = _zpl_escape((store_name or settings.STORE_NAME).upper())
    model_line = _zpl_escape(
        " ".join(part for part in [brand_code, model_code, color_code, ekartman] if part)
    )
    safe_barcode = _zpl_escape(barcode).replace(" ", "")
    price_str = f"{sale_price:,.2f} TL".replace(",", "X").replace(".", ",").replace("X", ".")
    is_large = label_size == "80x12"

    pw = 640 if is_large else 560
    ll = 96 if is_large else 80
    barcode_cmd = (
        "^BEN,32,Y,N"
        if barcode_type == BarcodeType.EAN13 and len(safe_barcode) == 13 and safe_barcode.isdigit()
        else "^BCN,32,Y,N,N"
    )

    x_right = 335 if is_large else 290
    y_model = 32 if is_large else 26
    y_price = 62 if is_large else 52

    lines = [
        "^XA",
        "^CI28",
        f"^PW{pw}",
        f"^LL{ll}",
        "^LH0,0",
        f"^FO14,8^A0N,18,18^FD{store}^FS",
        f"^FO14,{y_model}^A0N,16,16^FD{model_line[:32]}^FS",
        f"^FO14,{y_price}^A0N,22,22^FD{price_str}^FS",
        f"^FO{x_right},12^BY1,2,32{barcode_cmd}^FD{safe_barcode}^FS",
        "^XZ",
    ]
    return "\n".join(lines)
