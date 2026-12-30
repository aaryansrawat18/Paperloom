from pathlib import Path

import boto3
from botocore.exceptions import ClientError
from botocore.config import Config

from paperloom.core.config import settings


def get_client():
    # An empty setting becomes None, which means "boto3's own default".
    return boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint_url or None,
        aws_access_key_id=settings.s3_access_key or None,
        aws_secret_access_key=settings.s3_secret_key or None,
        region_name=settings.s3_region or None,
        config=Config(s3={"addressing_style": settings.s3_addressing_style or "auto"}),
    )


def save_file(key: str, path: Path) -> None:
    client = get_client()
    try:
        client.head_bucket(Bucket=settings.s3_bucket)
    except ClientError:  # first upload: the bucket does not exist yet
        client.create_bucket(Bucket=settings.s3_bucket)
    client.upload_file(str(path), settings.s3_bucket, key)


def delete_files(prefix: str) -> None:
    """Delete every file whose key starts with `prefix`."""
    client = get_client()
    pages = client.get_paginator("list_objects_v2").paginate(
        Bucket=settings.s3_bucket, Prefix=prefix
    )
    try:
        for page in pages:
            for item in page.get("Contents", []):
                client.delete_object(Bucket=settings.s3_bucket, Key=item["Key"])
    except ClientError as error:
        if error.response["Error"]["Code"] != "NoSuchBucket":  # nothing uploaded yet
            raise
