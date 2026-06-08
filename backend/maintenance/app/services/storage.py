"""MinIO/S3 storage helper for maintenance before/after photos.

The bucket itself stays private. Uploads go through the in-cluster
endpoint; read URLs are presigned at the public endpoint so the user's
browser can fetch them directly.
"""

from __future__ import annotations

import uuid
from functools import lru_cache

import boto3
from botocore.client import Config

from app.config import settings


def _scheme() -> str:
    return "https" if settings.MINIO_SECURE else "http"


@lru_cache(maxsize=1)
def _internal_client():
    """Client the service uses to PUT/DELETE objects (in-cluster hostname)."""
    return boto3.client(
        "s3",
        endpoint_url=f"{_scheme()}://{settings.MINIO_ENDPOINT}",
        aws_access_key_id=settings.MINIO_ACCESS_KEY,
        aws_secret_access_key=settings.MINIO_SECRET_KEY,
        config=Config(signature_version="s3v4"),
        region_name="us-east-1",
    )


@lru_cache(maxsize=1)
def _public_client():
    """Client used only to mint presigned URLs the browser will hit."""
    return boto3.client(
        "s3",
        endpoint_url=settings.MINIO_PUBLIC_ENDPOINT,
        aws_access_key_id=settings.MINIO_ACCESS_KEY,
        aws_secret_access_key=settings.MINIO_SECRET_KEY,
        config=Config(signature_version="s3v4"),
        region_name="us-east-1",
    )


def build_object_key(request_id: uuid.UUID, kind: str, filename: str) -> str:
    """Layout: <request_id>/<kind>/<uuid>-<safe-filename>."""
    safe = "".join(c if c.isalnum() or c in "._-" else "_" for c in filename) or "photo"
    return f"{request_id}/{kind}/{uuid.uuid4()}-{safe}"


def upload_bytes(*, object_key: str, data: bytes, content_type: str) -> None:
    _internal_client().put_object(
        Bucket=settings.MINIO_MAINT_BUCKET,
        Key=object_key,
        Body=data,
        ContentType=content_type,
    )


def delete_object(object_key: str) -> None:
    _internal_client().delete_object(Bucket=settings.MINIO_MAINT_BUCKET, Key=object_key)


def presigned_url(object_key: str) -> str:
    return _public_client().generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.MINIO_MAINT_BUCKET, "Key": object_key},
        ExpiresIn=settings.MINIO_PRESIGN_EXPIRES_SECONDS,
    )
