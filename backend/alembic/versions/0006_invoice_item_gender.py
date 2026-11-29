"""invoice_item_gender

Revision ID: 0006
Revises: 0005
Create Date: 2026-11-28 17:42:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0006"
down_revision: Union[str, None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = [c["name"] for c in inspector.get_columns("purchase_invoice_items")]
    if "parsed_gender" not in cols:
        op.add_column(
            "purchase_invoice_items",
            sa.Column("parsed_gender", sa.String(length=20), nullable=True),
        )


def downgrade() -> None:
    op.drop_column("purchase_invoice_items", "parsed_gender")
