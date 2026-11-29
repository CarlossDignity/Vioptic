"""invoice_item_category

Revision ID: 0007
Revises: 0006
Create Date: 2026-11-28 18:08:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0007"
down_revision: Union[str, None] = "0006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = [c["name"] for c in inspector.get_columns("purchase_invoice_items")]
    if "parsed_category" not in cols:
        op.add_column(
            "purchase_invoice_items",
            sa.Column("parsed_category", sa.String(length=30), nullable=True),
        )


def downgrade() -> None:
    op.drop_column("purchase_invoice_items", "parsed_category")
