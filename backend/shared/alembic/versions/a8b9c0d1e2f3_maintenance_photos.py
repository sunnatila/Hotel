"""maintenance_photos: per-request before/after photo metadata.

Bytes live in MinIO under `object_key`; this table only stores the pointer
plus enough metadata to render galleries and authorize deletes.

Revision ID: a8b9c0d1e2f3
Revises: e5f6a7b8c9d1
Create Date: 2026-05-29 12:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "a8b9c0d1e2f3"
down_revision: str | None = "e5f6a7b8c9d1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Use postgresql.ENUM so we control the `create_type` flag explicitly,
    # then create the type once and reference it from the column with
    # create_type=False to avoid the duplicate CREATE TYPE that
    # sa.Enum.create(..., checkfirst=True) misses under asyncpg.
    from sqlalchemy.dialects import postgresql

    photo_kind = postgresql.ENUM(
        "BEFORE", "AFTER", name="maint_photo_kind", create_type=False
    )
    photo_kind.create(op.get_bind(), checkfirst=True)

    op.create_table(
        "maintenance_photos",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("request_id", sa.UUID(), nullable=False),
        sa.Column("kind", photo_kind, nullable=False),
        sa.Column("object_key", sa.Text(), nullable=False),
        sa.Column("content_type", sa.String(length=128), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column(
            "uploaded_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("uploaded_by", sa.UUID(), nullable=True),
        sa.ForeignKeyConstraint(
            ["request_id"], ["maintenance_requests.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["uploaded_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("object_key"),
    )
    op.create_index(
        "ix_maintenance_photos_request_id",
        "maintenance_photos",
        ["request_id"],
    )
    op.create_index(
        "ix_maintenance_photos_kind",
        "maintenance_photos",
        ["kind"],
    )


def downgrade() -> None:
    from sqlalchemy.dialects import postgresql

    op.drop_index("ix_maintenance_photos_kind", table_name="maintenance_photos")
    op.drop_index("ix_maintenance_photos_request_id", table_name="maintenance_photos")
    op.drop_table("maintenance_photos")
    postgresql.ENUM(name="maint_photo_kind").drop(op.get_bind(), checkfirst=True)
