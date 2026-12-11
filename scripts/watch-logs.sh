#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ "${1:-}" = "--local" ]; then
  echo "Tailing local Kanta log stream (/tmp/kanta-live.log)..."
  touch /tmp/kanta-live.log
  exec tail -f -n 50 /tmp/kanta-live.log
fi

cd "$ROOT/terraform"
EC2_IP=$(terraform output -raw ec2_public_ip 2>/dev/null || true)
if [ -z "$EC2_IP" ] || [ "$EC2_IP" = "null" ]; then
  echo "EC2 hosting is not enabled in Terraform outputs. Falling back to --local (/tmp/kanta-live.log)."
  touch /tmp/kanta-live.log
  exec tail -f -n 50 /tmp/kanta-live.log
fi

echo "Connecting to live EC2 Kanta console stream ($EC2_IP)..."
exec ssh -t -o StrictHostKeyChecking=no -i "$ROOT/terraform/kanta-key.pem" "ubuntu@${EC2_IP}" "sudo journalctl -u kanta -f -n 40 -o cat"
