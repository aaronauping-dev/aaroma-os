#!/bin/bash
# Bot Only (Dev Mode)
# Starts just the Telegram bot
# No dashboard, no reminders
# Useful for testing bot changes

set -e

BASE_DIR="~/Aaron-System"
ENGINE_DIR="$BASE_DIR/03-ENGINE/01-engine"
BOT_LOG="/tmp/aaron-system-telegram-bot.log"

clear
echo ""
echo "🤖 Telegram Bot Only (Dev Mode)"
echo "==============================="
echo ""

cd "$ENGINE_DIR"

echo "Starting Telegram bot..."
PORT=3000 node telegram-bot-v2.js > "$BOT_LOG" 2>&1 &
BOT_PID=$!
sleep 2

if ! kill -0 "$BOT_PID" 2>/dev/null; then
  echo "❌ Failed to start"
  exit 1
fi

echo ""
echo "✅ Bot Running"
echo "==============="
echo ""
echo "📱 Telegram: Send /start to your bot"
echo "📋 Logs: tail -f /tmp/aaron-system-telegram-bot.log"
echo ""
echo "⚠️  API server must be running separately!"
echo ""
echo "🛑 Stop: Ctrl+C"
echo ""

cleanup() {
  echo ""
  echo "Stopping..."
  kill $BOT_PID 2>/dev/null || true
  exit 0
}
trap cleanup EXIT INT TERM

wait
