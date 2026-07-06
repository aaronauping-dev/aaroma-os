#!/bin/bash
# View System Logs (Live)
# Shows bot, dashboard, and reminder activity in real-time

clear
echo ""
echo "📋 System Logs (Live)"
echo "===================="
echo ""
echo "🤖 Telegram Bot Logs"
echo "Dashboard Logs"
echo "---"
echo ""
echo "Stop with: Ctrl+C"
echo ""

tail -f /tmp/aaron-system-telegram-bot.log /tmp/aaron-system-dashboard.log 2>/dev/null | grep -E "Telegram|Dashboard|Reminder|✅|❌" || tail -f /tmp/aaron-system-telegram-bot.log
