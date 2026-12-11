#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/frontend"
npm run build

cd "$ROOT/backend"
echo "Starting Kanta on http://localhost:8000 (logging ANSI stream to /tmp/kanta-live.log)..."
export PYTHONUNBUFFERED=1
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 --no-access-log 2>&1 | tee /tmp/kanta-live.log
