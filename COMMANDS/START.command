#!/bin/bash
# Aaron-System START Command
# Interactive startup menu with configuration
# Includes: Bot selection, welcome messages, system properties

set -e

BASE_DIR="~/Aaron-System"
ENGINE_DIR="$BASE_DIR/03-ENGINE/01-engine"
PORT=3000

# ============================================================================
# LOAD ENVIRONMENT VARIABLES
# ============================================================================

if [ ! -f "$ENGINE_DIR/.env" ]; then
  echo "❌ Error: .env file missing at $ENGINE_DIR/.env"
  exit 1
fi

# Load .env (properly handle multiline values)
set -a
source "$ENGINE_DIR/.env"
set +a

clear
echo ""
echo "╔════════════════════════════════════════════════════════════╗"
echo "║          🚀 Aaron-System Startup                           ║"
echo "║          Personal AI OS for Solopreneurs                  ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Show system info
echo "📊 System Properties:"
echo "   • Brand: Aaroma"
echo "   • Type: Personal AI OS (local, privacy-first)"
echo "   • Bot: Telegram (polling mode)"
echo "   • API: http://localhost:3000"
echo "   • Storage: Biblioteca/data/ (local JSON)"
echo "   • Brain: ~/.aaroma_agent/ (ICM context)"
echo ""

# Verify environment
if [ -z "$ANTHROPIC_API_KEY" ]; then
  echo "❌ Error: ANTHROPIC_API_KEY not set in .env"
  exit 1
fi

if [ -z "$TELEGRAM_BOT_TOKEN" ]; then
  echo "❌ Error: TELEGRAM_BOT_TOKEN not set in .env"
  exit 1
fi

echo "✅ Configuration found"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Menu selection
echo "Choose startup mode:"
echo ""
echo "  [1] Full System (bot + reminders + dashboard) — Recommended"
echo "  [2] Dashboard Only (API + web UI)"
echo "  [3] Bot Only (Telegram, dev mode)"
echo "  [4] Local Agent (dashboard + inbox watcher)"
echo ""
read -p "Choice (1-4): " choice
echo ""

cd "$ENGINE_DIR"

case $choice in
  1)
    echo "🚀 Starting Full System..."
    echo ""

    # Kill any existing processes
    pkill -f "dashboard-server\|telegram-bot-v2\|reminder-service" 2>/dev/null || true
    sleep 1

    # Start dashboard
    echo "▸ Starting API server (port 3000)..."
    PORT=3000 node dashboard-server.js > /tmp/aaron-system-dashboard.log 2>&1 &
    SERVER_PID=$!
    sleep 5
    echo "✅ API server started"

    # Start bot
    echo "▸ Starting Telegram bot (polling mode)..."
    PORT=3000 node telegram-bot-v2.js > /tmp/aaron-system-telegram-bot.log 2>&1 &
    BOT_PID=$!
    sleep 2
    echo "✅ Telegram bot started"

    # Start reminders
    echo "▸ Starting reminder service..."
    node reminder-service.js > /dev/null 2>&1 &
    sleep 1

    echo ""
    echo "✅ Full System Running"
    echo "═════════════════════════════════════"
    echo ""
    echo "🎯 Welcome to Aaron-System"
    echo ""
    echo "   Your personal AI is now listening."
    echo "   Everything runs locally. Your data stays yours."
    echo ""
    echo "📱 Telegram:"
    echo "   Send /start to your bot"
    echo "   Send messages, voice, or use commands"
    echo ""
    echo "📊 Dashboard:"
    echo "   http://localhost:3000"
    echo ""
    echo "⏰ Reminders:"
    echo "   Scheduled reminders active"
    echo "   Use /settings to configure"
    echo ""
    echo "🛑 Stop:"
    echo "   Press Ctrl+C in this window"
    echo ""
    echo "═════════════════════════════════════"
    echo ""

    cleanup() {
      echo ""
      echo "Shutting down..."
      pkill -f "dashboard-server\|telegram-bot-v2\|reminder-service" 2>/dev/null || true
      exit 0
    }
    trap cleanup EXIT INT TERM
    wait
    ;;

  2)
    echo "📊 Starting Dashboard Only..."
    echo ""

    pkill -f "dashboard-server" 2>/dev/null || true
    sleep 1

    echo "▸ Starting API server..."
    PORT=3000 node dashboard-server.js > /tmp/aaron-system-dashboard.log 2>&1 &
    SERVER_PID=$!
    sleep 3

    if ! kill -0 "$SERVER_PID" 2>/dev/null; then
      echo "❌ Failed to start"
      exit 1
    fi

    echo ""
    echo "✅ Dashboard Running"
    echo "═════════════════════════════════════"
    echo ""
    echo "🖥️  Web UI: http://localhost:3000"
    echo ""
    echo "⚠️  No bot running"
    echo "   (You can start bot separately)"
    echo ""
    echo "🛑 Stop: Ctrl+C"
    echo ""
    echo "═════════════════════════════════════"
    echo ""

    cleanup() {
      echo ""
      echo "Stopping..."
      kill $SERVER_PID 2>/dev/null || true
      exit 0
    }
    trap cleanup EXIT INT TERM
    wait
    ;;

  3)
    echo "🤖 Starting Bot Only (Dev Mode)..."
    echo ""

    pkill -f "telegram-bot-v2.js" 2>/dev/null || true
    sleep 1

    echo "▸ Starting Telegram bot..."
    PORT=3000 node telegram-bot-v2.js > /tmp/aaron-system-telegram-bot.log 2>&1 &
    BOT_PID=$!
    sleep 2

    if ! kill -0 "$BOT_PID" 2>/dev/null; then
      echo "❌ Failed to start"
      exit 1
    fi

    echo ""
    echo "✅ Bot Running"
    echo "═════════════════════════════════════"
    echo ""
    echo "📱 Telegram: Send /start to your bot"
    echo ""
    echo "📋 Logs:"
    echo "   tail -f /tmp/aaron-system-telegram-bot.log"
    echo ""
    echo "⚠️  API server must be running!"
    echo "    Start it separately: bash COMMANDS/system/01_START_DASHBOARD_SERVER.command"
    echo ""
    echo "🛑 Stop: Ctrl+C"
    echo ""
    echo "═════════════════════════════════════"
    echo ""

    cleanup() {
      echo ""
      echo "Stopping..."
      kill $BOT_PID 2>/dev/null || true
      exit 0
    }
    trap cleanup EXIT INT TERM
    wait
    ;;

  4)
    echo "🏠 Starting Local Agent (Dashboard + Inbox)..."
    echo ""

    pkill -f "local-agent\|dashboard-server" 2>/dev/null || true
    sleep 1

    echo "▸ Starting services..."
    npm run local-agent
    ;;

  *)
    echo "❌ Invalid choice"
    exit 1
    ;;
esac
