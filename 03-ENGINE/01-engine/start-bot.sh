#!/bin/bash
cd ~/Aaron-System/03-ENGINE/01-engine
nohup node telegram-bot-v2.js > telegram-bot.log 2>&1 &
echo $! > bot.pid
sleep 2
if ps -p $(cat bot.pid) > /dev/null; then
  echo "✅ Bot started (PID: $(cat bot.pid))"
else
  echo "❌ Bot failed to start. Check telegram-bot.log"
  cat telegram-bot.log | head -20
fi
