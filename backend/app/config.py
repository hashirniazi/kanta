from datetime import datetime, timedelta, timezone
from pathlib import Path
import os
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
