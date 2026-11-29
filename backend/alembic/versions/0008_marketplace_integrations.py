# Created by Vioniqa
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0008"
down_revision: Union[str, None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "marketplace_integrations" not in tables:
        op.create_table(
            "marketplace_integrations",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("platform", sa.String(length=32), nullable=False, unique=True),
            sa.Column("is_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("auto_sync_on_stock_change", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("auto_create_as_draft", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("store_url", sa.String(length=255), nullable=True),
            sa.Column("seller_id", sa.String(length=64), nullable=True),
            sa.Column("api_key", sa.String(length=255), nullable=True),
            sa.Column("api_secret", sa.String(length=255), nullable=True),
            sa.Column("webhook_secret", sa.String(length=128), nullable=True),
            sa.Column("price_markup_percent", sa.Numeric(6, 2), nullable=False, server_default="0.00"),
            sa.Column("sync_branch_ids", sa.JSON(), nullable=True),
            sa.Column("last_test_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_sync_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_error", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_marketplace_integrations_platform", "marketplace_integrations", ["platform"], unique=True)

    if "marketplace_sync_logs" not in tables:
        op.create_table(
            "marketplace_sync_logs",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("platform", sa.String(length=32), nullable=False),
            sa.Column("action", sa.String(length=40), nullable=False),
            sa.Column("status", sa.String(length=20), nullable=False),
            sa.Column("items_processed", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("items_succeeded", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("items_failed", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("details", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_marketplace_sync_logs_platform", "marketplace_sync_logs", ["platform"])


def downgrade() -> None:
    op.drop_table("marketplace_sync_logs")
    op.drop_table("marketplace_integrations")
