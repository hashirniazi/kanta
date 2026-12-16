#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TARGET_URL="${1:-}"

if [ -z "$TARGET_URL" ]; then
  cd "$ROOT/terraform"
  TARGET_URL=$(terraform output -raw alb_url 2>/dev/null || echo "")
  if [ -z "$TARGET_URL" ] || [ "$TARGET_URL" = "null" ]; then
    TARGET_URL=$(terraform output -raw app_url 2>/dev/null || echo "")
  fi
fi

if [ -z "$TARGET_URL" ] || [ "$TARGET_URL" = "null" ]; then
  echo "Usage: $0 <base-url>  (or enable EC2 + ALB hosting via Terraform first)"
  exit 1
fi

HEALTH_URL="${TARGET_URL%/}/api/health"
ok=0
err=0
trap 'echo ""; echo "Stopped -> total_ok=${ok} total_err=${err}"; exit 0' INT TERM

echo "Polling ${HEALTH_URL} every 1.5s (Ctrl+C to stop)..."
while true; do
  ts=$(date +"%H:%M:%S")
  resp_file=$(mktemp)
  code=$(curl -sS -m 3 -o "$resp_file" -w "%{http_code}" "$HEALTH_URL" 2>/dev/null || echo "000")
  if [ "$code" = "200" ]; then
    ok=$((ok + 1))
    parsed=$(python3 -c '
import sys, json
try:
    d = json.load(sys.stdin)
    print(f"{d.get("instance_id","?")} | {d.get("availability_zone","?")}")
except Exception:
    print("? | ?")
' < "$resp_file")
    echo "${ts} | HTTP ${code} | ${parsed} | ok=${ok} err=${err}"
  else
    err=$((err + 1))
    echo "${ts} | HTTP ${code} | NO_HEALTHY_TARGET | - | ok=${ok} err=${err}"
  fi
  rm -f "$resp_file"
  sleep 1.5
done
