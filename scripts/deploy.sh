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
EC2_IP=$(terraform output -raw ec2_public_ip)
CF_URL=$(terraform output -raw app_url)
REGION=$(terraform output -raw aws_region)
BUCKET=$(terraform output -raw s3_bucket)
PREFIX=$(terraform output -raw dynamodb_prefix)
SNS_ARN=$(terraform output -raw sns_topic_arn)
KEY_PEM="$TF_DIR/kanta-key.pem"

if [ -z "$EC2_IP" ] || [ "$EC2_IP" = "null" ]; then
  echo "Error: ec2_public_ip is null. Set enable_ec2_hosting = true in terraform/terraform.tfvars and run terraform apply first."
  exit 1
fi

RESEED_CMD=""
if [ "$RESEED" = true ]; then
  RESEED_CMD=".venv/bin/python /opt/kanta/backend/seed.py --reset &&"
fi

echo "Streaming built bundle + backend over single SSH stream to EC2 ($EC2_IP)..."
tar -czf - -C "$ROOT"   backend/app   backend/requirements.txt   backend/seed.py   backend/sample_images   frontend/dist | ssh -o StrictHostKeyChecking=no -o ConnectTimeout=15 -o ServerAliveInterval=15 -i "$KEY_PEM" "ubuntu@${EC2_IP}"   "sudo mkdir -p /opt/kanta && sudo chown -R ubuntu:ubuntu /opt/kanta && tar -xzf - -C /opt/kanta &&    printf 'AWS_REGION=%s
S3_BUCKET=%s
DDB_PREFIX=%s
SNS_TOPIC_ARN=%s
PUBLIC_BASE_URL=%s
' '${REGION}' '${BUCKET}' '${PREFIX}' '${SNS_ARN}' '${CF_URL}' > /opt/kanta/backend/.env &&    cd /opt/kanta/backend && (test -d .venv || python3 -m venv .venv) &&    .venv/bin/pip install --upgrade pip -q && .venv/bin/pip install -r requirements.txt -q &&    ${RESEED_CMD}    sudo systemctl restart kanta && sleep 3 && sudo systemctl is-active --quiet kanta && echo 'EC2 kanta.service restarted cleanly.'"

echo "Verifying live CloudFront HTTPS health: ${CF_URL}/api/health"
curl -sS -f "${CF_URL}/api/health"
echo ""
echo "LIVE APP URL: ${CF_URL}"
