"""add queued and assigned maintenance statuses

Revision ID: e5f6a7b8c9d0
Revises: c3d4e5f6a7b8
Create Date: 2026-05-22 14:00:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "e5f6a7b8c9d0"
down_revision: str | None = "c3d4e5f6a7b8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # The SQLAlchemy Enum stores member *names*, so DB values are uppercase.
    # Maintenance requests flow queued -> assigned -> in_progress -> resolved.
    op.execute("ALTER TYPE maint_status ADD VALUE IF NOT EXISTS 'QUEUED'")
    op.execute("ALTER TYPE maint_status ADD VALUE IF NOT EXISTS 'ASSIGNED'")


def downgrade() -> None:
    # PostgreSQL does not support removing a value from an enum type.
    pass
