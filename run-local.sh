#!/usr/bin/env bash
# Start Fetch locally. Stops both services on Ctrl+C.
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

if [ ! -d "backend/.venv" ] || [ ! -d "frontend/node_modules" ]; then
  echo "⚠️  Looks like first-run setup wasn't done."
  echo "   Run:  bash install-local.sh"
  exit 1
fi

echo ""
echo "🎬 Fetch — starting up..."
echo ""

# Start backend
cd "$ROOT/backend"
source .venv/bin/activate
python main.py &
BACKEND_PID=$!
cd "$ROOT"

# Start frontend
cd "$ROOT/frontend"
npm run dev > /dev/null 2>&1 &
FRONTEND_PID=$!
cd "$ROOT"

# Cleanup on exit
cleanup() {
  echo ""
  echo "👋 Shutting down..."
  kill $BACKEND_PID 2>/dev/null || true
  kill $FRONTEND_PID 2>/dev/null || true
  exit 0
}
trap cleanup INT TERM

# Wait for frontend to be ready, then open browser
sleep 4
URL="http://localhost:3000"
echo ""
echo "✅ Ready! Opening $URL"
echo ""
echo "   Press Ctrl+C to stop."
echo ""

if command -v xdg-open &>/dev/null; then
  xdg-open "$URL" >/dev/null 2>&1 || true
fi

wait
