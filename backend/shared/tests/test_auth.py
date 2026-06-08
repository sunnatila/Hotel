"""Unit tests for password hashing and JWT token handling."""

from datetime import timedelta

from fastapi import HTTPException

from hotelos_shared.auth import (
    create_access_token,
    decode_token,
    hash_password,
    verify_password,
)


def test_password_hash_roundtrip():
    hashed = hash_password("sup3r-s3cret")
    assert hashed != "sup3r-s3cret"
    assert verify_password("sup3r-s3cret", hashed)
    assert not verify_password("wrong-password", hashed)


def test_password_hash_is_salted():
    # The same password hashed twice yields different hashes (random salt).
    assert hash_password("same-input") != hash_password("same-input")


def test_token_encode_decode_roundtrip():
    token = create_access_token({"sub": "user-1", "role": "admin"})
    payload = decode_token(token)
    assert payload["sub"] == "user-1"
    assert payload["role"] == "admin"
    assert "exp" in payload


def test_expired_token_is_rejected():
    token = create_access_token({"sub": "user-1"}, expires_delta=timedelta(seconds=-1))
    try:
        decode_token(token)
        raise AssertionError("expired token should have raised HTTPException")
    except HTTPException as exc:
        assert exc.status_code == 401


def test_tampered_token_is_rejected():
    token = create_access_token({"sub": "user-1"})
    tampered = token[:-2] + ("aa" if not token.endswith("aa") else "bb")
    try:
        decode_token(tampered)
        raise AssertionError("tampered token should have raised HTTPException")
    except HTTPException as exc:
        assert exc.status_code == 401
