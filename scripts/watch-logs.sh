#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ "${1:-}" = "--local" ]; then
  echo "Tailing local Kanta log stream (/tmp/kanta-live.log)..."
  touch /tmp/kanta-live.log
  exec tail -f -n 50 /tmp/kanta-live.log
fi

NODE_IDX="${1:-1}"
cd "$ROOT/terraform"
IPS_JSON=$(terraform output -json ec2_public_ips 2>/dev/null || echo "[]")
EC2_IP=$(python3 -c '
import sys, json
idx = int(sys.argv[1]) - 1
ips = [x for x in json.load(sys.stdin) if x]
print(ips[idx] if 0 <= idx < len(ips) else "")
' "$NODE_IDX" <<< "$IPS_JSON")

if [ -z "$EC2_IP" ]; then
  EC2_IP=$(terraform output -raw ec2_public_ip 2>/dev/null || true)
fi

if [ -z "$EC2_IP" ] || [ "$EC2_IP" = "null" ]; then
  echo "EC2 hosting is not enabled in Terraform outputs. Falling back to --local (/tmp/kanta-live.log)."
  touch /tmp/kanta-live.log
  exec tail -f -n 50 /tmp/kanta-live.log
fi

echo "Connecting to live EC2 node #${NODE_IDX} Kanta console stream ($EC2_IP)..."
if ! ssh -t -o StrictHostKeyChecking=no -o ConnectTimeout=15 -o ServerAliveInterval=15 -i "$ROOT/terraform/kanta-key.pem" "ubuntu@${EC2_IP}" "sudo journalctl -u kanta -f -n 40 -o cat"; then
  echo ""
  echo "SSH connection failed (your Wi-Fi/ISP public IP may have changed)."
  echo "Quick fix: append "\$(curl -4 -s https://checkip.amazonaws.com)/32" to ssh_cidrs in terraform/terraform.tfvars and run 'terraform apply -auto-approve' inside terraform/,"
  echo "OR run './scripts/dev.sh' + './scripts/watch-logs.sh --local' locally against live AWS."
  exit 1
fi
