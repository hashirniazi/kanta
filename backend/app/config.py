from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
import os
import urllib.request
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

PKT_TZ = timezone(timedelta(hours=5))

AWS_REGION = os.getenv("AWS_REGION", "us-east-1")
S3_BUCKET = os.getenv("S3_BUCKET", "")
DDB_PREFIX = os.getenv("DDB_PREFIX", "kanta")
SNS_TOPIC_ARN = os.getenv("SNS_TOPIC_ARN", "")
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "").rstrip("/")

FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"
SAMPLE_IMAGES_DIR = BASE_DIR / "sample_images"


def now_pkt() -> datetime:
    return datetime.now(PKT_TZ)


def now_utc_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def format_pkt(dt: datetime | None = None) -> str:
    target = dt or now_pkt()
    return target.strftime("%Y-%m-%d %H:%M:%S PKT")


@lru_cache(maxsize=1)
def get_instance_identity() -> dict[str, str]:
    """Fetch EC2 instance-id and AZ via IMDSv2; fall back cleanly offline."""
    try:
        token_req = urllib.request.Request(
            "http://169.254.169.254/latest/api/token",
            method="PUT",
            headers={"X-aws-ec2-metadata-token-ttl-seconds": "21600"},
        )
        with urllib.request.urlopen(token_req, timeout=0.4) as resp:
            token = resp.read().decode("utf-8").strip()

        def _meta(path: str) -> str:
            req = urllib.request.Request(
                f"http://169.254.169.254/latest/meta-data/{path}",
                headers={"X-aws-ec2-metadata-token": token},
            )
            with urllib.request.urlopen(req, timeout=0.4) as r:
                return r.read().decode("utf-8").strip()

        return {
            "instance_id": _meta("instance-id") or "local-dev",
            "availability_zone": _meta("placement/availability-zone") or "local",
        }
    except Exception:
        return {"instance_id": "local-dev", "availability_zone": "local"}
