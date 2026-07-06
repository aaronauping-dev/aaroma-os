#!/bin/bash
cd ~/Aaron-System/03-ENGINE/01-engine || exit 1
clear
echo "Starting Aaron Local Agent..."
echo "This starts:"
echo "- local dashboard/API server"
echo "- Notion Inbox watcher"
echo ""
echo "Leave this window open. Stop with Ctrl+C."
echo ""
npm run local-agent

