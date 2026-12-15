"""add_branches_multi_location

Revision ID: 0002
Revises: 0001
Create Date: 2026-11-24 08:40:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "branches",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("code", sa.String(length=24), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("phone", sa.String(length=30), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
        sa.UniqueConstraint("name"),
    )
    op.create_index("ix_branches_code", "branches", ["code"], unique=True)
    op.create_index("ix_branches_name", "branches", ["name"], unique=True)

    # Seed default 2 branches before adding NOT NULL foreign keys
    branches_table = sa.table(
        "branches",
        sa.column("id", sa.Integer),
        sa.column("code", sa.String),
        sa.column("name", sa.String),
        sa.column("is_active", sa.Boolean),
    )
    op.bulk_insert(
        branches_table,
        [
            {"id": 1, "code": "SUBE1", "name": "Şube 1", "is_active": True},
            {"id": 2, "code": "SUBE2", "name": "Şube 2", "is_active": True},
        ],
    )
    if op.get_bind().dialect.name == "postgresql":
        op.execute(
            "SELECT setval(pg_get_serial_sequence('branches', 'id'), "
            "COALESCE((SELECT MAX(id) FROM branches), 1), true)"
        )

    for tbl in ("users", "products", "purchase_invoices", "sales_forms"):
        with op.batch_alter_table(tbl) as batch_op:
            batch_op.add_column(
                sa.Column("branch_id", sa.Integer(), server_default=sa.text("1"), nullable=False)
            )
            batch_op.create_index(f"ix_{tbl}_branch_id", ["branch_id"], unique=False)
            batch_op.create_foreign_key(
                f"fk_{tbl}_branch_id_branches",
                "branches",
                ["branch_id"],
                ["id"],
                ondelete="RESTRICT",
            )


def downgrade() -> None:
    for tbl in ("sales_forms", "purchase_invoices", "products", "users"):
        with op.batch_alter_table(tbl) as batch_op:
            batch_op.drop_constraint(f"fk_{tbl}_branch_id_branches", type_="foreignkey")
            batch_op.drop_index(f"ix_{tbl}_branch_id")
            batch_op.drop_column("branch_id")

    op.drop_index("ix_branches_name", table_name="branches")
    op.drop_index("ix_branches_code", table_name="branches")
    op.drop_table("branches")
