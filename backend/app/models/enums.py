from enum import Enum


class UserRole(str, Enum):
    ADMIN = "ADMIN"
    STAFF = "STAFF"


class AuditAction(str, Enum):
    LOGIN = "LOGIN"
    LOGOUT = "LOGOUT"
    USER_CREATE = "USER_CREATE"
    USER_UPDATE = "USER_UPDATE"
    INVOICE_IMPORT = "INVOICE_IMPORT"
    INVOICE_APPROVE = "INVOICE_APPROVE"
    PRODUCT_CREATE = "PRODUCT_CREATE"
    PRODUCT_UPDATE = "PRODUCT_UPDATE"
    PRICE_OVERRIDE = "PRICE_OVERRIDE"
    SALE_CREATE = "SALE_CREATE"
    SALE_CANCEL = "SALE_CANCEL"
    BRAND_RULE_UPDATE = "BRAND_RULE_UPDATE"
    SUPPLIER_CREATE = "SUPPLIER_CREATE"
    SUPPLIER_UPDATE = "SUPPLIER_UPDATE"


class RoundingRule(str, Enum):
    NONE = "NONE"
    NEAREST_5 = "NEAREST_5"
    NEAREST_10 = "NEAREST_10"
    CEIL_5 = "CEIL_5"
    CEIL_10 = "CEIL_10"


class BarcodeType(str, Enum):
    EAN13 = "EAN13"
    CODE128 = "CODE128"


class ProductCategory(str, Enum):
    SUNGLASSES = "SUNGLASSES"
    OPTICAL_FRAME = "OPTICAL_FRAME"
    LENS = "LENS"
    CONTACT_LENS = "CONTACT_LENS"
    ACCESSORY = "ACCESSORY"


class InvoiceStatus(str, Enum):
    DRAFT = "DRAFT"
    APPROVED = "APPROVED"
    CANCELLED = "CANCELLED"


class SaleStatus(str, Enum):
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class MarketplaceSyncStatus(str, Enum):
    """Phase 2: WooCommerce & Trendyol synchronization status."""
    NOT_SYNCED = "NOT_SYNCED"
    PENDING = "PENDING"
    SYNCED = "SYNCED"
    FAILED = "FAILED"
