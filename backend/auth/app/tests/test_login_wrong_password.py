"""Test that bad credentials are rejected."""


async def test_wrong_password_rejected(client):
    response = await client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "definitely-wrong"},
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid username or password"


async def test_unknown_username_rejected(client):
    response = await client.post(
        "/api/auth/login",
        json={"username": "ghost-user", "password": "whatever"},
    )
    assert response.status_code == 401
