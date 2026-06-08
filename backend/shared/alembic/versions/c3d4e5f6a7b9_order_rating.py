"""orders: add rating + rating_comment columns for post-delivery feedback.

Revision ID: c3d4e5f6a7b9
Revises: b2c3d4e5f6a7
Create Date: 2026-05-24 08:30:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "c3d4e5f6a7b9"
down_revision: str | None = "b2c3d4e5f6a7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("orders", sa.Column("rating", sa.Integer(), nullable=True))
    op.add_column("orders", sa.Column("rating_comment", sa.Text(), nullable=True))
    # Guard the rating range at the DB level so a bad client can't store 99.
    op.create_check_constraint(
        "ck_orders_rating_range",
        "orders",
        "rating IS NULL OR (rating BETWEEN 1 AND 5)",
    )


def downgrade() -> None:
    op.drop_constraint("ck_orders_rating_range", "orders", type_="check")
    op.drop_column("orders", "rating_comment")
    op.drop_column("orders", "rating")
