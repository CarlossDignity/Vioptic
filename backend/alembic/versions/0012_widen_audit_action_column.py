# Created by Vioniqa
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0012"
down_revision: Union[str, None] = "0011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    dialect = op.get_bind().dialect.name
    if dialect == "postgresql":
        op.execute("ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_action_enum")
        op.execute("ALTER TABLE audit_logs ALTER COLUMN action TYPE VARCHAR(64)")
    else:
        with op.batch_alter_table("audit_logs") as batch_op:
            batch_op.alter_column(
                "action",
                existing_type=sa.String(length=17),
                type_=sa.String(length=64),
                existing_nullable=False,
            )


def downgrade() -> None:
    dialect = op.get_bind().dialect.name
    if dialect == "postgresql":
        op.execute("ALTER TABLE audit_logs ALTER COLUMN action TYPE VARCHAR(64)")
    else:
        with op.batch_alter_table("audit_logs") as batch_op:
            batch_op.alter_column(
                "action",
                existing_type=sa.String(length=64),
                type_=sa.String(length=17),
                existing_nullable=False,
            )
