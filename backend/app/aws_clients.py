import time
from decimal import Decimal
from typing import Any

import boto3
from botocore.exceptions import ClientError

from app.config import AWS_REGION, S3_BUCKET, SNS_TOPIC_ARN
from app.logger import log_action

s3_client = boto3.client("s3", region_name=AWS_REGION)
rek_client = boto3.client("rekognition", region_name=AWS_REGION)
sns_client = boto3.client("sns", region_name=AWS_REGION)
ddb_resource = boto3.resource("dynamodb", region_name=AWS_REGION)


def to_ddb(value: Any) -> Any:
    if isinstance(value, bool):
        return value
    if isinstance(value, float):
        if value != value or value in (float("inf"), float("-inf")):
            return Decimal("0")
        return Decimal(str(round(value, 6)))
    if isinstance(value, int):
        return value
    if isinstance(value, list):
        return [to_ddb(v) for v in value]
    if isinstance(value, dict):
        return {str(k): to_ddb(v) for k, v in value.items() if v is not None}
    return value


def from_ddb(value: Any) -> Any:
    if isinstance(value, Decimal):
        if value == int(value):
            return int(value)
        return float(value)
    if isinstance(value, list):
        return [from_ddb(v) for v in value]
    if isinstance(value, dict):
        return {k: from_ddb(v) for k, v in value.items()}
    return value


def upload_bytes(key: str, data: bytes, content_type: str) -> int:
    t0 = time.perf_counter()
    s3_client.put_object(
        Bucket=S3_BUCKET,
        Key=key,
        Body=data,
        ContentType=content_type,
        ServerSideEncryption="AES256",
    )
    return int((time.perf_counter() - t0) * 1000)


def presigned_get_url(key: str, expires: int = 3600) -> str:
    if not key or not S3_BUCKET:
        return ""
    try:
        return s3_client.generate_presigned_url(
            "get_object",
            Params={"Bucket": S3_BUCKET, "Key": key},
            ExpiresIn=expires,
        )
    except ClientError as exc:
        log_action("AWS S3", f"presign failed for {key}: {exc}", tone="warn")
        return ""


def detect_text_from_s3(key: str) -> tuple[dict[str, Any], int]:
    t0 = time.perf_counter()
    resp = rek_client.detect_text(
        Image={"S3Object": {"Bucket": S3_BUCKET, "Name": key}}
    )
    elapsed_ms = int((time.perf_counter() - t0) * 1000)
    detections = resp.get("TextDetections", [])
    lines: list[dict[str, Any]] = []
    words: list[dict[str, Any]] = []
    for det in detections:
        bbox = det.get("Geometry", {}).get("BoundingBox", {})
        item = {
            "text": det.get("DetectedText", ""),
            "confidence": round(float(det.get("Confidence", 0.0)), 2),
            "bbox": {
                "left": round(float(bbox.get("Left", 0.0)), 4),
                "top": round(float(bbox.get("Top", 0.0)), 4),
                "width": round(float(bbox.get("Width", 0.0)), 4),
                "height": round(float(bbox.get("Height", 0.0)), 4),
            },
        }
        if det.get("Type") == "LINE":
            lines.append(item)
        elif det.get("Type") == "WORD":
            words.append(item)
    return {"lines": lines, "words": words}, elapsed_ms


def publish_alert(subject: str, message: str) -> tuple[str | None, int]:
    if not SNS_TOPIC_ARN:
        return None, 0
    t0 = time.perf_counter()
    try:
        resp = sns_client.publish(
            TopicArn=SNS_TOPIC_ARN,
            Subject=subject[:100],
            Message=message,
        )
        return resp.get("MessageId"), int((time.perf_counter() - t0) * 1000)
    except ClientError as exc:
        log_action("AWS SNS", f"publish failed: {exc}", tone="warn")
        return None, int((time.perf_counter() - t0) * 1000)
