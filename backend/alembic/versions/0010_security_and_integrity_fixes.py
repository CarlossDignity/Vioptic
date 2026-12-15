# Created by Vioniqa
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0010"
down_revision: Union[str, None] = "0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    user_cols = {c["name"] for c in inspector.get_columns("users")}
    if "token_version" not in user_cols:
        op.add_column(
            "users",
            sa.Column("token_version", sa.Integer(), server_default="1", nullable=False),
        )

    sale_item_cols = {c["name"] for c in inspector.get_columns("sales_form_items")}
    if "lens_price" not in sale_item_cols:
        op.add_column(
            "sales_form_items",
            sa.Column("lens_price", sa.Numeric(12, 2), server_default="0.00", nullable=False),
        )

    if "marketplace_processed_orders" not in tables:
        op.create_table(
            "marketplace_processed_orders",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("platform", sa.String(length=32), nullable=False),
            sa.Column("external_order_id", sa.String(length=128), nullable=False),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("CURRENT_TIMESTAMP"),
                nullable=False,
            ),
            sa.UniqueConstraint(
                "platform",
                "external_order_id",
                name="uq_marketplace_processed_order",
            ),
        )
        op.create_index(
            "ix_marketplace_processed_orders_platform",
            "marketplace_processed_orders",
            ["platform"],
            unique=False,
        )

    product_indexes = {idx["name"]: idx for idx in inspector.get_indexes("products")}
    custom_sku_idx = product_indexes.get("ix_products_custom_sku")
    if custom_sku_idx and custom_sku_idx.get("unique"):
        op.drop_index("ix_products_custom_sku", table_name="products")
        op.create_index("ix_products_custom_sku", "products", ["custom_sku"], unique=False)
    elif "ix_products_custom_sku" not in product_indexes:
        op.create_index("ix_products_custom_sku", "products", ["custom_sku"], unique=False)

    if "uq_products_branch_custom_sku" not in product_indexes:
        unique_constraints = {
            uc.get("name") for uc in inspector.get_unique_constraints("products")
        }
        if "uq_products_branch_custom_sku" not in unique_constraints:
            op.create_index(
                "uq_products_branch_custom_sku",
                "products",
                ["branch_id", "custom_sku"],
                unique=True,
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    product_indexes = {idx["name"] for idx in inspector.get_indexes("products")}
    if "uq_products_branch_custom_sku" in product_indexes:
        op.drop_index("uq_products_branch_custom_sku", table_name="products")
    if "ix_products_custom_sku" in product_indexes:
        op.drop_index("ix_products_custom_sku", table_name="products")
    op.create_index("ix_products_custom_sku", "products", ["custom_sku"], unique=True)

    tables = set(inspector.get_table_names())
    if "marketplace_processed_orders" in tables:
        op.drop_index(
            "ix_marketplace_processed_orders_platform",
            table_name="marketplace_processed_orders",
        )
        op.drop_table("marketplace_processed_orders")

    sale_item_cols = {c["name"] for c in inspector.get_columns("sales_form_items")}
    if "lens_price" in sale_item_cols:
        op.drop_column("sales_form_items", "lens_price")

    user_cols = {c["name"] for c in inspector.get_columns("users")}
    if "token_version" in user_cols:
        op.drop_column("users", "token_version")
