"""Test that role-protected endpoints enforce their required roles."""

import uuid


async def _token(client, username: str, password: str) -> str:
    response = await client.post(
        "/api/auth/login", json={"username": username, "password": password}
    )
    return response.json()["access_token"]


async def test_non_admin_cannot_create_user(client):
    token = await _token(client, "receptionist", "pass123")
    response = await client.post(
        "/api/auth/users",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "username": "should-be-blocked",
            "password": "secret123",
            "full_name": "Blocked User",
            "role": "kitchen",
        },
    )
    assert response.status_code == 403


async def test_admin_can_create_user(client):
    token = await _token(client, "admin", "admin123")
    response = await client.post(
        "/api/auth/users",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "username": f"created-{uuid.uuid4().hex[:8]}",
            "password": "secret123",
            "full_name": "Created User",
            "role": "kitchen",
        },
    )
    assert response.status_code == 201
    assert response.json()["role"] == "kitchen"


async def test_manager_can_list_users(client):
    token = await _token(client, "manager", "pass123")
    response = await client.get(
        "/api/auth/users", headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 200
    # At least the six seeded users are present.
    assert len(response.json()) >= 6


async def test_unauthenticated_request_rejected(client):
    response = await client.get("/api/auth/users")
    assert response.status_code in (401, 403)
