"""Test that the login endpoint is rate limited (5 attempts / minute)."""

from app.rate_limit import limiter


async def test_rate_limit_kicks_in(client):
    # Rate limiting is disabled by default in tests — turn it on here.
    limiter.enabled = True

    statuses = []
    for _ in range(6):
        response = await client.post(
            "/api/auth/login", json={"username": "admin", "password": "admin123"}
        )
        statuses.append(response.status_code)

    # The first 5 attempts are allowed, the 6th is blocked with 429.
    assert statuses[:5] == [200, 200, 200, 200, 200]
    assert statuses[5] == 429
