"""patients_and_branch_names

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-25 09:20:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Rename branches to Atakum Şube (1) and Meydan Şube (2)
    op.execute("UPDATE branches SET name = 'Atakum Şube', code = 'ATAKUM' WHERE id = 1")
    op.execute("UPDATE branches SET name = 'Meydan Şube', code = 'MEYDAN' WHERE id = 2")
    op.execute("UPDATE users SET full_name = 'Atakum Şube Personeli' WHERE username = 'personel'")
    op.execute("UPDATE users SET full_name = 'Meydan Şube Personeli' WHERE username = 'personel2'")

    op.create_table(
        "patients",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("branch_id", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("first_name", sa.String(length=80), nullable=False),
        sa.Column("last_name", sa.String(length=80), nullable=False),
        sa.Column("phone", sa.String(length=30), nullable=True),
        sa.Column("address", sa.String(length=255), nullable=True),
        sa.Column("has_glasses_rx", sa.Boolean(), server_default=sa.text("0"), nullable=False),
        sa.Column("has_lens_rx", sa.Boolean(), server_default=sa.text("0"), nullable=False),
        sa.Column("prescription_data", sa.JSON(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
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
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_patients_branch_id", "patients", ["branch_id"], unique=False)
    op.create_index("ix_patients_first_name", "patients", ["first_name"], unique=False)
    op.create_index("ix_patients_last_name", "patients", ["last_name"], unique=False)
    op.create_index("ix_patients_phone", "patients", ["phone"], unique=False)

    with op.batch_alter_table("sales_forms") as batch_op:
        batch_op.add_column(sa.Column("patient_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("customer_address", sa.String(length=255), nullable=True))
        batch_op.create_index("ix_sales_forms_patient_id", ["patient_id"], unique=False)
        batch_op.create_foreign_key(
            "fk_sales_forms_patient_id_patients",
            "patients",
            ["patient_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("sales_forms") as batch_op:
        batch_op.drop_constraint("fk_sales_forms_patient_id_patients", type_="foreignkey")
        batch_op.drop_index("ix_sales_forms_patient_id")
        batch_op.drop_column("customer_address")
        batch_op.drop_column("patient_id")

    op.drop_index("ix_patients_phone", table_name="patients")
    op.drop_index("ix_patients_last_name", table_name="patients")
    op.drop_index("ix_patients_first_name", table_name="patients")
    op.drop_index("ix_patients_branch_id", table_name="patients")
    op.drop_table("patients")
