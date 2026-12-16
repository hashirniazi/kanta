#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TF_DIR="$ROOT/terraform"
RESEED=false
if [ "${1:-}" = "--reseed" ]; then
  RESEED=true
fi

cd "$ROOT/frontend"
npm run build

cd "$TF_DIR"
CF_URL=$(terraform output -raw app_url 2>/dev/null || echo "")
ALB_URL=$(terraform output -raw alb_url 2>/dev/null || echo "")
REGION=$(terraform output -raw aws_region)
BUCKET=$(terraform output -raw s3_bucket)
PREFIX=$(terraform output -raw dynamodb_prefix)
SNS_ARN=$(terraform output -raw sns_topic_arn)
KEY_PEM="$TF_DIR/kanta-key.pem"

PUBLIC_BASE="$CF_URL"
if [ -z "$PUBLIC_BASE" ] || [ "$PUBLIC_BASE" = "null" ]; then
  PUBLIC_BASE="$ALB_URL"
fi

IPS_JSON=$(terraform output -json ec2_public_ips 2>/dev/null || echo "[]")
mapfile -t EC2_IPS < <(python3 -c 'import sys, json; data=json.load(sys.stdin); print("\n".join([x for x in data if x]))' <<< "$IPS_JSON")

if [ "${#EC2_IPS[@]}" -eq 0 ]; then
  SINGLE_IP=$(terraform output -raw ec2_public_ip 2>/dev/null || echo "")
  if [ -n "$SINGLE_IP" ] && [ "$SINGLE_IP" != "null" ]; then
    EC2_IPS=("$SINGLE_IP")
  fi
fi

if [ "${#EC2_IPS[@]}" -eq 0 ]; then
  echo "Error: no EC2 hosts active. Set enable_ec2_hosting = true in terraform/terraform.tfvars and run terraform apply first."
  exit 1
fi

BUNDLE=$(mktemp /tmp/kanta-bundle-XXXXXX.tar.gz)
trap 'rm -f "$BUNDLE"' EXIT
tar -czf "$BUNDLE" -C "$ROOT"   backend/app   backend/requirements.txt   backend/seed.py   backend/sample_images   frontend/dist

for idx in "${!EC2_IPS[@]}"; do
  EC2_IP="${EC2_IPS[$idx]}"
  NODE_NUM=$((idx + 1))
  RESEED_CMD=""
  if [ "$RESEED" = true ] && [ "$idx" -eq 0 ]; then
    RESEED_CMD=".venv/bin/python /opt/kanta/backend/seed.py --reset &&"
  fi

  echo "[$NODE_NUM/${#EC2_IPS[@]}] Streaming bundle over SSH to EC2 ($EC2_IP)..."
  ssh -o StrictHostKeyChecking=no -o ConnectTimeout=15 -o ServerAliveInterval=15 -i "$KEY_PEM" "ubuntu@${EC2_IP}"     "sudo mkdir -p /opt/kanta && sudo chown -R ubuntu:ubuntu /opt/kanta && tar -xzf - -C /opt/kanta &&     printf 'AWS_REGION=%s\nS3_BUCKET=%s\nDDB_PREFIX=%s\nSNS_TOPIC_ARN=%s\nPUBLIC_BASE_URL=%s\n'       '${REGION}' '${BUCKET}' '${PREFIX}' '${SNS_ARN}' '${PUBLIC_BASE}' > /opt/kanta/backend/.env &&     cd /opt/kanta/backend && (test -d .venv || python3 -m venv .venv) &&     .venv/bin/pip install --upgrade pip -q && .venv/bin/pip install -r requirements.txt -q &&     ${RESEED_CMD}     sudo systemctl restart kanta && sleep 3 && sudo systemctl is-active --quiet kanta && echo 'EC2 node ${NODE_NUM} kanta.service restarted cleanly.'" < "$BUNDLE"
done

if [ -n "$ALB_URL" ] && [ "$ALB_URL" != "null" ]; then
  echo "Verifying ALB Multi-AZ target rotation (4 requests -> ${ALB_URL}/api/health):"
  for i in 1 2 3 4; do
    curl -sS -m 5 "${ALB_URL}/api/health" || true
    echo ""
  done
fi

if [ -n "$CF_URL" ] && [ "$CF_URL" != "null" ]; then
  echo "Verifying live CloudFront HTTPS health: ${CF_URL}/api/health"
  curl -sS -f "${CF_URL}/api/health"
  echo ""
  echo "LIVE APP URL: ${CF_URL}"
fi
