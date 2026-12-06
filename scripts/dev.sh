#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "Checking PostgreSQL on localhost:5432..."
pg_isready -h localhost -p 5432 >/dev/null

echo "Starting GhostQA Testing Lab Fixtures on http://127.0.0.1:5055 ..."
PYTHONPATH="$ROOT_DIR" "$ROOT_DIR/backend/.venv/bin/python" "$ROOT_DIR/fixtures/server.py" &
FIXTURE_PID=$!

echo "Starting GhostQA Flask API on http://127.0.0.1:5050 ..."
PYTHONPATH="$ROOT_DIR/backend" "$ROOT_DIR/backend/.venv/bin/python" "$ROOT_DIR/backend/wsgi.py" &
API_PID=$!

echo "Starting GhostQA Playwright Browser Worker ..."
PYTHONPATH="$ROOT_DIR/backend" "$ROOT_DIR/backend/.venv/bin/python" "$ROOT_DIR/backend/app/workers/worker.py" &
WORKER_PID=$!

echo "Starting GhostQA Vite Frontend on http://localhost:5173 ..."
npm --prefix "$ROOT_DIR/frontend" run dev &
WEB_PID=$!

trap 'kill $FIXTURE_PID $API_PID $WORKER_PID $WEB_PID 2>/dev/null || true' EXIT INT TERM
wait
