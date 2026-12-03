# Created by Vioniqa
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0009"
down_revision: Union[str, None] = "0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "lens_options" not in tables:
        op.create_table(
            "lens_options",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("brand_name", sa.String(length=120), nullable=False),
            sa.Column("model_name", sa.String(length=160), nullable=False),
            sa.Column("index_code", sa.String(length=32), nullable=True),
            sa.Column("default_price", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_lens_options_brand_name", "lens_options", ["brand_name"])

    sale_item_cols = {c["name"] for c in inspector.get_columns("sales_form_items")}
    if "lens_info" not in sale_item_cols:
        op.add_column("sales_form_items", sa.Column("lens_info", sa.String(length=255), nullable=True))


def downgrade() -> None:
    op.drop_column("sales_form_items", "lens_info")
    op.drop_table("lens_options")
