#!/bin/bash
# Dashboard Only
# Starts just the API server + web UI
# No bot, no reminders

set -e

BASE_DIR="~/Aaron-System"
ENGINE_DIR="$BASE_DIR/03-ENGINE/01-engine"
PORT=3000
SERVER_LOG="/tmp/aaron-system-dashboard.log"

clear
echo ""
echo "📊 Dashboard Only"
echo "================"
echo ""

cd "$ENGINE_DIR"

echo "Starting API server..."
PORT=3000 node dashboard-server.js > "$SERVER_LOG" 2>&1 &
SERVER_PID=$!
sleep 2

if ! kill -0 "$SERVER_PID" 2>/dev/null; then
  echo "❌ Failed to start"
  exit 1
fi

echo ""
echo "✅ Dashboard Running"
echo "===================="
echo ""
echo "🖥️  http://localhost:3000"
echo ""
echo "🛑 Stop: Ctrl+C"
echo ""

cleanup() {
  echo ""
  echo "Stopping..."
  kill $SERVER_PID 2>/dev/null || true
  exit 0
}
trap cleanup EXIT INT TERM

wait
