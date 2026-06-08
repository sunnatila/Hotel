"""Test the refresh-token flow: refresh issues a new token, logout revokes it."""


async def test_refresh_issues_a_new_working_token(client):
    login = await client.post(
        "/api/auth/login", json={"username": "admin", "password": "admin123"}
    )
    refresh_token = login.json()["refresh_token"]

    refreshed = await client.post(
        "/api/auth/refresh", json={"refresh_token": refresh_token}
    )
    assert refreshed.status_code == 200
    new_access_token = refreshed.json()["access_token"]
    assert refreshed.json()["expires_in"] == 3600

    # The freshly issued token works on a protected endpoint.
    me = await client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {new_access_token}"}
    )
    assert me.status_code == 200


async def test_logout_invalidates_the_refresh_token(client):
    login = await client.post(
        "/api/auth/login", json={"username": "manager", "password": "pass123"}
    )
    refresh_token = login.json()["refresh_token"]

    logout = await client.post(
        "/api/auth/logout", json={"refresh_token": refresh_token}
    )
    assert logout.status_code == 200

    # After logout the refresh token can no longer be used.
    after = await client.post(
        "/api/auth/refresh", json={"refresh_token": refresh_token}
    )
    assert after.status_code == 401


async def test_unknown_refresh_token_rejected(client):
    response = await client.post(
        "/api/auth/refresh", json={"refresh_token": "this-token-was-never-issued"}
    )
    assert response.status_code == 401
