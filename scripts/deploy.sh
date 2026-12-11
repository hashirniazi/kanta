#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TF_DIR="$ROOT/terraform"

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

TMP_ENV=$(mktemp)
cat > "$TMP_ENV" << EOF
AWS_REGION=${REGION}
S3_BUCKET=${BUCKET}
DDB_PREFIX=${PREFIX}
SNS_TOPIC_ARN=${SNS_ARN}
PUBLIC_BASE_URL=${CF_URL}
EOF

TMP_TAR=$(mktemp /tmp/kanta_bundle_XXXX.tar.gz)
tar -czf "$TMP_TAR" -C "$ROOT"   backend/app   backend/requirements.txt   backend/seed.py   backend/sample_images   frontend/dist

echo "Uploading bundle to EC2 ($EC2_IP)..."
scp -o StrictHostKeyChecking=no -i "$KEY_PEM" "$TMP_TAR" "ubuntu@${EC2_IP}:/tmp/kanta_bundle.tar.gz"
scp -o StrictHostKeyChecking=no -i "$KEY_PEM" "$TMP_ENV" "ubuntu@${EC2_IP}:/tmp/kanta_remote.env"
rm -f "$TMP_TAR" "$TMP_ENV"

ssh -o StrictHostKeyChecking=no -i "$KEY_PEM" "ubuntu@${EC2_IP}" bash -s << 'REMOTE'
set -euo pipefail
sudo mkdir -p /opt/kanta
sudo chown -R ubuntu:ubuntu /opt/kanta
tar -xzf /tmp/kanta_bundle.tar.gz -C /opt/kanta
mv /tmp/kanta_remote.env /opt/kanta/backend/.env
rm -f /tmp/kanta_bundle.tar.gz

cd /opt/kanta/backend
if [ ! -d .venv ]; then
  python3 -m venv .venv
fi
.venv/bin/pip install --upgrade pip -q
.venv/bin/pip install -r requirements.txt -q

sudo systemctl restart kanta
sleep 3
sudo systemctl is-active --quiet kanta
echo "EC2 kanta.service restarted cleanly."
REMOTE

echo "Verifying live CloudFront HTTPS health: ${CF_URL}/api/health"
curl -sS -f "${CF_URL}/api/health"
echo ""
echo "LIVE APP URL: ${CF_URL}"
