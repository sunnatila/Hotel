"""rooms: add image_url + backfill curated photos by room type.

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b9
Create Date: 2026-05-24 10:30:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d4e5f6a7b8c9"
down_revision: str | None = "c3d4e5f6a7b9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


# Curated Unsplash photos, one per room TYPE. Reception picks "the suite
# one" by sight rather than scanning numbers. Each URL is hot-linkable
# (?w=600 keeps the tablet payload small).
IMAGE_BY_TYPE = {
    "SINGLE": "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=600&q=70",
    "DOUBLE": "https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=600&q=70",
    "TWIN": "https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=600&q=70",
    "SUITE": "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=600&q=70",
    "DELUXE": "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=70",
    "FAMILY": "https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=600&q=70",
}


def upgrade() -> None:
    op.add_column("rooms", sa.Column("image_url", sa.Text(), nullable=True))
    # Backfill existing rooms with the matching type photo.
    conn = op.get_bind()
    for room_type, url in IMAGE_BY_TYPE.items():
        conn.execute(
            sa.text("UPDATE rooms SET image_url = :url WHERE type = :t"),
            {"url": url, "t": room_type},
        )


def downgrade() -> None:
    op.drop_column("rooms", "image_url")
