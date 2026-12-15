# Created by Vioniqa
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.models.enums import (
    AuditAction,
    BarcodeType,
    InvoiceStatus,
    MarketplaceSyncStatus,
    ProductCategory,
    RoundingRule,
    SaleStatus,
    UserRole,
)

class Base(DeclarativeBase):
    pass

class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

class Branch(TimestampMixin, Base):
    __tablename__ = "branches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(24), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    users: Mapped[list["User"]] = relationship(back_populates="branch")
    patients: Mapped[list["Patient"]] = relationship(back_populates="branch")
    products: Mapped[list["Product"]] = relationship(back_populates="branch")
    purchase_invoices: Mapped[list["PurchaseInvoice"]] = relationship(back_populates="branch")
    sales_forms: Mapped[list["SalesForm"]] = relationship(back_populates="branch")

    def __repr__(self) -> str:
        return f"<Branch id={self.id} code={self.code!r} name={self.name!r}>"

class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    branch_id: Mapped[int] = mapped_column(
        ForeignKey("branches.id", ondelete="RESTRICT"),
        default=1,
        nullable=False,
        index=True,
    )
    allowed_branch_ids: Mapped[Optional[list[int]]] = mapped_column(JSON, nullable=True)
    permissions: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, name="user_role_enum", native_enum=False),
        default=UserRole.STAFF,
        nullable=False,
        index=True,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    token_version: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    last_login_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    branch: Mapped["Branch"] = relationship(back_populates="users")
    audit_logs: Mapped[list["AuditLog"]] = relationship(back_populates="user")
    sales_forms: Mapped[list["SalesForm"]] = relationship(
        back_populates="staff",
        foreign_keys="SalesForm.staff_id",
    )

    def __repr__(self) -> str:
        return f"<User id={self.id} username={self.username!r} role={self.role.value} branch_id={self.branch_id}>"

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    username_snapshot: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    action: Mapped[AuditAction] = mapped_column(
        SAEnum(AuditAction, name="audit_action_enum", native_enum=False, length=64),
        nullable=False,
        index=True,
    )
    entity_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    entity_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    old_values: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    new_values: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    diff: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    user_agent: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )

    user: Mapped[Optional["User"]] = relationship(back_populates="audit_logs")

    __table_args__ = (
        Index("ix_audit_logs_entity_lookup", "entity_type", "entity_id"),
        Index("ix_audit_logs_user_created", "user_id", "created_at"),
    )

    def __repr__(self) -> str:
        return (
            f"<AuditLog id={self.id} action={self.action.value} "
            f"entity={self.entity_type}:{self.entity_id}>"
        )

class Supplier(TimestampMixin, Base):
    __tablename__ = "suppliers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    vkn: Mapped[str] = mapped_column(String(11), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    tax_office: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    brand_links: Mapped[list["SupplierBrand"]] = relationship(
        back_populates="supplier",
        cascade="all, delete-orphan",
    )
    brands: Mapped[list["Brand"]] = relationship(
        secondary="supplier_brands",
        back_populates="suppliers",
        overlaps="brand_links,supplier_links",
    )
    products: Mapped[list["Product"]] = relationship(back_populates="supplier")
    purchase_invoices: Mapped[list["PurchaseInvoice"]] = relationship(back_populates="supplier")

    def __repr__(self) -> str:
        return f"<Supplier id={self.id} vkn={self.vkn!r} name={self.name!r}>"

class Brand(TimestampMixin, Base):
    __tablename__ = "brands"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    short_code: Mapped[str] = mapped_column(String(16), unique=True, index=True, nullable=False)
    profit_margin_percent: Mapped[Decimal] = mapped_column(
        Numeric(6, 2),
        default=Decimal("30.00"),
        nullable=False,
    )
    rounding_rule: Mapped[RoundingRule] = mapped_column(
        SAEnum(RoundingRule, name="rounding_rule_enum", native_enum=False),
        default=RoundingRule.NONE,
        nullable=False,
    )
    aliases: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    supplier_links: Mapped[list["SupplierBrand"]] = relationship(
        back_populates="brand",
        cascade="all, delete-orphan",
    )
    suppliers: Mapped[list["Supplier"]] = relationship(
        secondary="supplier_brands",
        back_populates="brands",
        overlaps="brand_links,supplier_links",
    )
    products: Mapped[list["Product"]] = relationship(back_populates="brand")
    sales_items: Mapped[list["SalesFormItem"]] = relationship(back_populates="brand")

    __table_args__ = (
        CheckConstraint("profit_margin_percent >= 0", name="ck_brands_profit_margin_non_negative"),
    )

    def __repr__(self) -> str:
        return f"<Brand id={self.id} short_code={self.short_code!r} name={self.name!r}>"

class SupplierBrand(Base):
    __tablename__ = "supplier_brands"

    supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id", ondelete="CASCADE"),
        primary_key=True,
    )
    brand_id: Mapped[int] = mapped_column(
        ForeignKey("brands.id", ondelete="CASCADE"),
        primary_key=True,
    )
    supplier_brand_code: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    supplier: Mapped["Supplier"] = relationship(
        back_populates="brand_links",
        overlaps="brands,suppliers",
    )
    brand: Mapped["Brand"] = relationship(
        back_populates="supplier_links",
        overlaps="brands,suppliers",
    )

class Product(TimestampMixin, Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    barcode: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    barcode_type: Mapped[BarcodeType] = mapped_column(
        SAEnum(BarcodeType, name="barcode_type_enum", native_enum=False),
        default=BarcodeType.EAN13,
        nullable=False,
    )
    custom_sku: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)

    branch_id: Mapped[int] = mapped_column(
        ForeignKey("branches.id", ondelete="RESTRICT"),
        default=1,
        index=True,
        nullable=False,
    )
    brand_id: Mapped[int] = mapped_column(
        ForeignKey("brands.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    supplier_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("suppliers.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )

    category: Mapped[ProductCategory] = mapped_column(
        SAEnum(ProductCategory, name="product_category_enum", native_enum=False),
        default=ProductCategory.SUNGLASSES,
        nullable=False,
        index=True,
    )
    name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    model_code: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    color_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    ekartman: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)

    net_cost_price: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )
    vat_rate: Mapped[Decimal] = mapped_column(
        Numeric(5, 2),
        default=Decimal("20.00"),
        nullable=False,
    )
    sale_price: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )
    stock_quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_manual_price: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    gtin: Mapped[Optional[str]] = mapped_column(String(32), index=True, nullable=True)
    gender: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    frame_material: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    frame_shape: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    lens_color: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    lens_feature: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    image_urls: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)

    woocommerce_product_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    woocommerce_sync_status: Mapped[MarketplaceSyncStatus] = mapped_column(
        SAEnum(MarketplaceSyncStatus, name="wc_sync_status_enum", native_enum=False),
        default=MarketplaceSyncStatus.NOT_SYNCED,
        nullable=False,
    )
    woocommerce_last_synced_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    trendyol_product_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    trendyol_barcode: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    trendyol_category_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    trendyol_brand_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    trendyol_sync_status: Mapped[MarketplaceSyncStatus] = mapped_column(
        SAEnum(MarketplaceSyncStatus, name="trendyol_sync_status_enum", native_enum=False),
        default=MarketplaceSyncStatus.NOT_SYNCED,
        nullable=False,
    )
    trendyol_last_synced_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    marketplace_attributes: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)

    branch: Mapped["Branch"] = relationship(back_populates="products")
    brand: Mapped["Brand"] = relationship(back_populates="products")
    supplier: Mapped[Optional["Supplier"]] = relationship(back_populates="products")
    invoice_items: Mapped[list["PurchaseInvoiceItem"]] = relationship(back_populates="product")
    sales_items: Mapped[list["SalesFormItem"]] = relationship(back_populates="product")

    __table_args__ = (
        CheckConstraint("net_cost_price >= 0", name="ck_products_net_cost_non_negative"),
        CheckConstraint("sale_price >= 0", name="ck_products_sale_price_non_negative"),
        CheckConstraint("stock_quantity >= 0", name="ck_products_stock_non_negative"),
        UniqueConstraint("branch_id", "custom_sku", name="uq_products_branch_custom_sku"),
        Index("ix_products_brand_model_color", "brand_id", "model_code", "color_code"),
    )

    def __repr__(self) -> str:
        return (
            f"<Product id={self.id} barcode={self.barcode!r} "
            f"model={self.model_code!r} stock={self.stock_quantity}>"
        )

class PurchaseInvoice(TimestampMixin, Base):
    __tablename__ = "purchase_invoices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    branch_id: Mapped[int] = mapped_column(
        ForeignKey("branches.id", ondelete="RESTRICT"),
        default=1,
        index=True,
        nullable=False,
    )
    invoice_uuid: Mapped[str] = mapped_column(
        String(64),
        unique=True,
        index=True,
        nullable=False,
    )
    invoice_number: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    invoice_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    currency_code: Mapped[str] = mapped_column(String(10), default="TRY", nullable=False)

    subtotal_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    discount_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    tax_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)

    status: Mapped[InvoiceStatus] = mapped_column(
        SAEnum(InvoiceStatus, name="invoice_status_enum", native_enum=False),
        default=InvoiceStatus.DRAFT,
        nullable=False,
        index=True,
    )
    source: Mapped[str] = mapped_column(String(32), default="XML_UPLOAD", nullable=False)
    raw_xml: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    imported_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    approved_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    branch: Mapped["Branch"] = relationship(back_populates="purchase_invoices")
    supplier: Mapped["Supplier"] = relationship(back_populates="purchase_invoices")
    items: Mapped[list["PurchaseInvoiceItem"]] = relationship(
        back_populates="invoice",
        cascade="all, delete-orphan",
        order_by="PurchaseInvoiceItem.line_number",
    )
    imported_by: Mapped[Optional["User"]] = relationship(foreign_keys=[imported_by_id])
    approved_by: Mapped[Optional["User"]] = relationship(foreign_keys=[approved_by_id])

    def __repr__(self) -> str:
        return (
            f"<PurchaseInvoice id={self.id} number={self.invoice_number!r} "
            f"ettn={self.invoice_uuid!r} status={self.status.value}>"
        )

class PurchaseInvoiceItem(Base):
    __tablename__ = "purchase_invoice_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    invoice_id: Mapped[int] = mapped_column(
        ForeignKey("purchase_invoices.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    line_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    brand_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("brands.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )

    raw_item_name: Mapped[str] = mapped_column(String(500), nullable=False)
    seller_item_code: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    parsed_model_code: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    parsed_color_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    parsed_ekartman: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    parsed_gender: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    parsed_category: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    custom_sku: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    quantity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit_price_excl_vat: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    discount_rate: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal("0.00"), nullable=False)
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("20.00"), nullable=False)
    vat_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)

    net_cost_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    suggested_sale_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    final_sale_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    invoice: Mapped["PurchaseInvoice"] = relationship(back_populates="items")
    product: Mapped[Optional["Product"]] = relationship(back_populates="invoice_items")
    brand: Mapped[Optional["Brand"]] = relationship()

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_purchase_invoice_items_qty_positive"),
        UniqueConstraint("invoice_id", "line_number", name="uq_invoice_line_number"),
    )

class Patient(TimestampMixin, Base):
    __tablename__ = "patients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    branch_id: Mapped[int] = mapped_column(
        ForeignKey("branches.id", ondelete="RESTRICT"),
        default=1,
        index=True,
        nullable=False,
    )
    first_name: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    last_name: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(30), index=True, nullable=True)
    address: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    has_glasses_rx: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    has_lens_rx: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    prescription_data: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    branch: Mapped["Branch"] = relationship(back_populates="patients")
    sales_forms: Mapped[list["SalesForm"]] = relationship(back_populates="patient")

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

class SalesForm(TimestampMixin, Base):
    __tablename__ = "sales_forms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    branch_id: Mapped[int] = mapped_column(
        ForeignKey("branches.id", ondelete="RESTRICT"),
        default=1,
        index=True,
        nullable=False,
    )
    patient_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("patients.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    form_no: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    customer_name: Mapped[str] = mapped_column(String(150), index=True, nullable=False)
    customer_phone: Mapped[Optional[str]] = mapped_column(String(30), index=True, nullable=True)
    customer_address: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    prescription_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    staff_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )

    cash_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    card_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)

    status: Mapped[SaleStatus] = mapped_column(
        SAEnum(SaleStatus, name="sale_status_enum", native_enum=False),
        default=SaleStatus.COMPLETED,
        nullable=False,
        index=True,
    )
    cancelled_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancel_reason: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)

    branch: Mapped["Branch"] = relationship(back_populates="sales_forms")
    patient: Mapped[Optional["Patient"]] = relationship(back_populates="sales_forms")
    staff: Mapped["User"] = relationship(
        back_populates="sales_forms",
        foreign_keys=[staff_id],
    )
    cancelled_by: Mapped[Optional["User"]] = relationship(foreign_keys=[cancelled_by_id])
    items: Mapped[list["SalesFormItem"]] = relationship(
        back_populates="sales_form",
        cascade="all, delete-orphan",
        order_by="SalesFormItem.id",
    )

    __table_args__ = (
        CheckConstraint("cash_amount >= 0", name="ck_sales_forms_cash_non_negative"),
        CheckConstraint("card_amount >= 0", name="ck_sales_forms_card_non_negative"),
        CheckConstraint("total_amount >= 0", name="ck_sales_forms_total_non_negative"),
        Index("ix_sales_forms_created_status", "created_at", "status"),
    )

    def __repr__(self) -> str:
        return (
            f"<SalesForm id={self.id} form_no={self.form_no!r} "
            f"total={self.total_amount} status={self.status.value}>"
        )

class SalesFormItem(Base):
    __tablename__ = "sales_form_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sales_form_id: Mapped[int] = mapped_column(
        ForeignKey("sales_forms.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    brand_id: Mapped[int] = mapped_column(
        ForeignKey("brands.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    product_name_snapshot: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    barcode_snapshot: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    lens_info: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    lens_price: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        server_default="0.00",
        nullable=False,
    )

    quantity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit_sale_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    sales_form: Mapped["SalesForm"] = relationship(back_populates="items")
    product: Mapped["Product"] = relationship(back_populates="sales_items")
    brand: Mapped["Brand"] = relationship(back_populates="sales_items")

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_sales_form_items_qty_positive"),
        CheckConstraint("unit_sale_price >= 0", name="ck_sales_form_items_price_non_negative"),
        CheckConstraint("lens_price >= 0", name="ck_sales_form_items_lens_price_non_negative"),
    )


class MarketplaceIntegration(Base):
    __tablename__ = "marketplace_integrations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    platform: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    auto_sync_on_stock_change: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    auto_create_as_draft: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    store_url: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    seller_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    api_key: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    api_secret: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    webhook_secret: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)

    price_markup_percent: Mapped[Decimal] = mapped_column(
        Numeric(6, 2),
        default=Decimal("0.00"),
        nullable=False,
    )
    sync_branch_ids: Mapped[Optional[list[int]]] = mapped_column(JSON, nullable=True)

    last_test_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_sync_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class MarketplaceSyncLog(Base):
    __tablename__ = "marketplace_sync_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    platform: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    action: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    items_processed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    items_succeeded: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    items_failed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    details: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class LensOption(Base):
    __tablename__ = "lens_options"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    brand_name: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    model_name: Mapped[str] = mapped_column(String(160), nullable=False)
    index_code: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    default_price: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class MarketplaceProcessedOrder(Base):
    __tablename__ = "marketplace_processed_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    platform: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    external_order_id: Mapped[str] = mapped_column(String(128), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    __table_args__ = (
        UniqueConstraint("platform", "external_order_id", name="uq_marketplace_processed_order"),
    )


class EdmConfig(Base):
    __tablename__ = "edm_configs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    environment: Mapped[str] = mapped_column(String(16), default="LIVE", nullable=False)
    wsdl_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    username: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    password: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    last_test_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_test_ok: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
