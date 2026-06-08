"""menu_items: add image_url + description, populate with curated photos.

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-05-23 20:15:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b2c3d4e5f6a7"
down_revision: str | None = "a1b2c3d4e5f6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


# Curated Unsplash photos for the demo menu (royalty-free, hot-linkable).
# Matched by item NAME so the migration is order-independent.
IMAGE_BY_NAME = {
    # Drinks
    "House Wine": "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?auto=format&fit=crop&w=600&q=70",
    "Cappuccino": "https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=600&q=70",
    "Espresso": "https://images.unsplash.com/photo-1510707577719-ae7c14805e3a?auto=format&fit=crop&w=600&q=70",
    "Latte": "https://images.unsplash.com/photo-1561882468-9110e03e0f78?auto=format&fit=crop&w=600&q=70",
    "Green Tea": "https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=600&q=70",
    "Fresh Orange Juice": "https://images.unsplash.com/photo-1613478223719-2ab802602423?auto=format&fit=crop&w=600&q=70",
    "Mineral Water": "https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?auto=format&fit=crop&w=600&q=70",
    "Beer": "https://images.unsplash.com/photo-1535958636474-b021ee887b13?auto=format&fit=crop&w=600&q=70",
    # Food
    "Caesar Salad": "https://images.unsplash.com/photo-1550304943-4f24f54ddde9?auto=format&fit=crop&w=600&q=70",
    "Club Sandwich": "https://images.unsplash.com/photo-1567234669003-dce7a7a88821?auto=format&fit=crop&w=600&q=70",
    "Margherita Pizza": "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=600&q=70",
    "Grilled Salmon": "https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=600&q=70",
    "Beef Steak": "https://images.unsplash.com/photo-1546964124-0cce460f38ef?auto=format&fit=crop&w=600&q=70",
    "Pasta Carbonara": "https://images.unsplash.com/photo-1612874742237-6526221588e3?auto=format&fit=crop&w=600&q=70",
    # Snacks
    "Cheese Plate": "https://images.unsplash.com/photo-1452195100486-9cc805987862?auto=format&fit=crop&w=600&q=70",
    "Mixed Nuts": "https://images.unsplash.com/photo-1599909533730-3c69eaa97208?auto=format&fit=crop&w=600&q=70",
    "Chocolate Cake": "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=70",
    "Ice Cream": "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?auto=format&fit=crop&w=600&q=70",
    "French Fries": "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=600&q=70",
}

DESCRIPTION_BY_NAME = {
    "House Wine": "Glass of our chef-recommended red or white.",
    "Cappuccino": "Double-shot espresso with steamed milk foam.",
    "Espresso": "Strong, single-origin pull. Best after dinner.",
    "Latte": "Smooth espresso with velvety steamed milk.",
    "Green Tea": "Loose-leaf sencha, served hot.",
    "Fresh Orange Juice": "Squeezed to order from Valencian oranges.",
    "Mineral Water": "Still or sparkling, 500 ml bottle.",
    "Beer": "Local lager or imported craft selection.",
    "Caesar Salad": "Romaine, parmesan, anchovy dressing, croutons.",
    "Club Sandwich": "Triple-decker chicken, bacon, lettuce, tomato.",
    "Margherita Pizza": "Wood-fired, San Marzano tomato, buffalo mozzarella.",
    "Grilled Salmon": "Atlantic fillet with lemon-dill butter.",
    "Beef Steak": "200g ribeye, grilled to your preference.",
    "Pasta Carbonara": "Spaghetti, guanciale, egg yolk, pecorino.",
    "Cheese Plate": "Selection of three artisan cheeses with crackers.",
    "Mixed Nuts": "Roasted almonds, cashews, pistachios.",
    "Chocolate Cake": "Dark Belgian chocolate, raspberry coulis.",
    "Ice Cream": "Vanilla, chocolate or strawberry — 3 scoops.",
    "French Fries": "Hand-cut Belgian-style, sea salt.",
}


def upgrade() -> None:
    op.add_column("menu_items", sa.Column("image_url", sa.Text(), nullable=True))
    op.add_column("menu_items", sa.Column("description", sa.Text(), nullable=True))

    # Populate existing rows where the NAME matches our curated list.
    conn = op.get_bind()
    for name, url in IMAGE_BY_NAME.items():
        conn.execute(
            sa.text("UPDATE menu_items SET image_url = :url WHERE name = :name"),
            {"url": url, "name": name},
        )
    for name, desc in DESCRIPTION_BY_NAME.items():
        conn.execute(
            sa.text("UPDATE menu_items SET description = :d WHERE name = :name"),
            {"d": desc, "name": name},
        )


def downgrade() -> None:
    op.drop_column("menu_items", "description")
    op.drop_column("menu_items", "image_url")
