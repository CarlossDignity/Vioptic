"""user_allowed_branches

Revision ID: 0004
Revises: 0003
Create Date: 2026-11-28 15:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = [c["name"] for c in inspector.get_columns("users")]
    if "allowed_branch_ids" not in cols:
        op.add_column("users", sa.Column("allowed_branch_ids", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "allowed_branch_ids")
