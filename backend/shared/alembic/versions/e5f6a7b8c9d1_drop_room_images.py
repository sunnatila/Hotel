"""rooms: drop image_url — reverted per user feedback (rasmlar ishlashga halaqit).

Revision ID: e5f6a7b8c9d1
Revises: d4e5f6a7b8c9
Create Date: 2026-05-24 11:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "e5f6a7b8c9d1"
down_revision: str | None = "d4e5f6a7b8c9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_column("rooms", "image_url")


def downgrade() -> None:
    op.add_column("rooms", sa.Column("image_url", sa.Text(), nullable=True))
