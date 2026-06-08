"""Tests for payload sanitization — sensitive data must never be broadcast."""

from app.sanitizer import sanitize_payload


def test_passport_is_removed():
    clean = sanitize_payload(
        {"guest_name": "Alice", "passport": "AA1234567", "room_number": 204}
    )
    assert "passport" not in clean
    assert clean["guest_name"] == "Alice"
    assert clean["room_number"] == 204


def test_passport_removed_when_nested():
    clean = sanitize_payload(
        {"event": "x", "guest": {"name": "Bob", "passport": "BB7654321"}}
    )
    assert "passport" not in clean["guest"]
    assert clean["guest"]["name"] == "Bob"


def test_passport_removed_inside_a_list():
    clean = sanitize_payload(
        {"guests": [{"passport": "P1"}, {"passport": "P2", "name": "Carol"}]}
    )
    assert all("passport" not in entry for entry in clean["guests"])


def test_bill_details_removed_but_total_kept():
    clean = sanitize_payload(
        {
            "total": "100.00",
            "subtotal": "90.00",
            "tax": "10.00",
            "discount": "0.00",
            "items": [{"name": "Burger"}],
        }
    )
    assert "subtotal" not in clean
    assert "tax" not in clean
    assert "discount" not in clean
    assert "items" not in clean
    assert clean["total"] == "100.00"  # headline figure is kept


def test_internal_ids_removed_primary_id_kept():
    clean = sanitize_payload(
        {
            "room_id": "r1",
            "order_id": "o1",
            "guest_id": "g1",
            "stay_id": "s1",
            "invoice_id": "i1",
        }
    )
    assert "guest_id" not in clean
    assert "stay_id" not in clean
    assert "invoice_id" not in clean
    # Primary entity ids stay so the UI can correlate the event.
    assert clean["room_id"] == "r1"
    assert clean["order_id"] == "o1"
