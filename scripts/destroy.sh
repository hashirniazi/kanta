#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PLUGIN_DIR="/home/hashir_niazi/Cloud_AWS/Week8_Iris_Deploy/terraform/.terraform/providers"
cd "$ROOT/terraform"

BUCKET=$(terraform output -raw s3_bucket 2>/dev/null || true)
if [ -n "$BUCKET" ] && [ "$BUCKET" != "null" ]; then
  echo "Emptying S3 bucket s3://${BUCKET}..."
  aws s3 rm "s3://${BUCKET}" --recursive || true
fi

if [ -d "$PLUGIN_DIR" ]; then
  terraform init -plugin-dir="$PLUGIN_DIR" >/dev/null
fi

terraform destroy -auto-approve

echo "=== Cleanup Verification (us-east-1) ==="
aws ec2 describe-instances --region us-east-1   --filters "Name=instance-state-name,Values=pending,running,stopping,stopped"   --query "Reservations[].Instances[].[InstanceId,State.Name,Tags[?Key=='Name']|[0].Value]"   --output table
aws s3 ls | grep kanta || echo "No kanta S3 buckets remaining."
