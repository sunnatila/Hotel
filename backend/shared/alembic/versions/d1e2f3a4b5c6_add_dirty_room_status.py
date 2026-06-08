"""add dirty room status

Revision ID: d1e2f3a4b5c6
Revises: 80c3a2b1b0d8
Create Date: 2026-05-22 13:00:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d1e2f3a4b5c6"
down_revision: str | None = "80c3a2b1b0d8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # The SQLAlchemy Enum stores member *names*, so the DB value is 'DIRTY'.
    # Used by housekeeping to distinguish a vacated-but-uncleaned room
    # ('DIRTY') from one actively being cleaned ('CLEANING').
    op.execute("ALTER TYPE room_status ADD VALUE IF NOT EXISTS 'DIRTY'")


def downgrade() -> None:
    # PostgreSQL does not support removing a value from an enum type.
    pass
