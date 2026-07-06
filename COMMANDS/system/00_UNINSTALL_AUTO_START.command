#!/bin/bash
PLIST="$HOME/Library/LaunchAgents/com.aaron.system.local-agent.plist"

launchctl unload "$PLIST" 2>/dev/null || true
rm -f "$PLIST"

clear
echo "Aaron Local Agent auto-start removed."
echo ""
read -n 1 -s -r -p "Press any key to close..."
echo ""

