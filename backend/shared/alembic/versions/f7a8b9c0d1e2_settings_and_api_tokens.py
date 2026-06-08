"""system_settings + api_tokens tables (+ default settings seed).

Revision ID: f7a8b9c0d1e2
Revises: e5f6a7b8c9d0
Create Date: 2026-05-23 10:30:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "f7a8b9c0d1e2"
down_revision: str | None = "e5f6a7b8c9d0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


DEFAULT_SETTINGS = {
    "hotel.name": "GrandStay Hotel",
    "hotel.address": "10 Amir Temur Avenue, Tashkent",
    "hotel.phone": "+998 71 200 0000",
    "hotel.timezone": "Asia/Tashkent",
    "billing.tax_rate": "0.12",
    "billing.currency": "UZS",
    "billing.late_checkout_fee_percentage": "0.5",
    "checkin.default_time": "14:00",
    "checkout.default_time": "12:00",
    "wifi.ssid": "GrandStay-Guest",
    "wifi.password": "welcome2024",
    "notifications.sound_kitchen": True,
    "notifications.browser_push": True,
    "notifications.email_critical": "manager@grandstay.local",
    "backup.auto_enabled": False,
    "backup.auto_schedule": "0 3 * * *",
}


def upgrade() -> None:
    op.create_table(
        "system_settings",
        sa.Column("key", sa.String(length=100), nullable=False),
        sa.Column(
            "value",
            sa.dialects.postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("updated_by", sa.UUID(), nullable=True),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("key"),
    )

    op.create_table(
        "api_tokens",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("token_hash", sa.Text(), nullable=False),
        sa.Column(
            "scopes",
            sa.dialects.postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column("created_by", sa.UUID(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash"),
    )

    # Seed default rows. Each value is a Python literal (str/bool); SQLAlchemy
    # serialises it into the JSONB column on insert.
    settings_table = sa.table(
        "system_settings",
        sa.column("key", sa.String),
        sa.column("value", sa.dialects.postgresql.JSONB(astext_type=sa.Text())),
    )
    op.bulk_insert(
        settings_table,
        [{"key": k, "value": v} for k, v in DEFAULT_SETTINGS.items()],
    )


def downgrade() -> None:
    op.drop_table("api_tokens")
    op.drop_table("system_settings")
