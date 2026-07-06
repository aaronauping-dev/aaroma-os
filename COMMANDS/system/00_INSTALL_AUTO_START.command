#!/bin/bash
set -e

PLIST="$HOME/Library/LaunchAgents/com.aaron.system.local-agent.plist"
NODE="/usr/local/bin/node"
ENGINE="~/Aaron-System/03-ENGINE/01-engine"
LOG_DIR="/tmp"

mkdir -p "$HOME/Library/LaunchAgents"

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.aaron.system.local-agent</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>$ENGINE/local-agent.js</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$ENGINE</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>$LOG_DIR/aaron-local-agent.log</string>
  <key>StandardErrorPath</key>
  <string>$LOG_DIR/aaron-local-agent.err</string>
</dict>
</plist>
EOF

launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"

clear
echo "Aaron Local Agent auto-start installed."
echo ""
echo "It will now start when you log in to your Mac."
echo "Logs:"
echo "  /tmp/aaron-local-agent.log"
echo "  /tmp/aaron-local-agent.err"
echo ""
read -n 1 -s -r -p "Press any key to close..."
echo ""

