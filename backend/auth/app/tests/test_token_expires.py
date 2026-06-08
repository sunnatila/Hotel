"""Test that expired access tokens are rejected on protected endpoints."""

from datetime import timedelta

from hotelos_shared.auth import create_access_token
from hotelos_shared.models import User
from sqlalchemy import select


async def test_expired_token_rejected(client, db_session):
    admin = (
        (await db_session.execute(select(User).where(User.username == "admin")))
        .scalars()
        .first()
    )

    # A token that expired one second ago.
    expired_token = create_access_token(
        {"sub": str(admin.id)}, expires_delta=timedelta(seconds=-1)
    )
    response = await client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"}
    )
    assert response.status_code == 401


async def test_valid_token_accepted(client):
    login = await client.post(
        "/api/auth/login", json={"username": "admin", "password": "admin123"}
    )
    token = login.json()["access_token"]

    response = await client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 200
    assert response.json()["username"] == "admin"
