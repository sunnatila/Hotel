"""add received and delivering order statuses

Revision ID: c3d4e5f6a7b8
Revises: d1e2f3a4b5c6
Create Date: 2026-05-22 13:30:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c3d4e5f6a7b8"
down_revision: str | None = "d1e2f3a4b5c6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # The SQLAlchemy Enum stores member *names*, so DB values are uppercase.
    # Room-service orders flow received -> preparing -> delivering -> delivered.
    op.execute("ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'RECEIVED'")
    op.execute("ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DELIVERING'")


def downgrade() -> None:
    # PostgreSQL does not support removing a value from an enum type.
    pass
