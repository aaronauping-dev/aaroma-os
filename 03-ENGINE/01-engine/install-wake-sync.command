#!/bin/bash
# Installeert de wek-synchronisatie (vereist je Mac-wachtwoord).
set -e
ENGINE="~/Aaron-System/03-ENGINE/01-engine"
PLIST="com.aaron.wake-sync.plist"
echo "🔐 Je Mac-wachtwoord is nodig om wektijden te mogen instellen."
sudo cp "$ENGINE/$PLIST" "/Library/LaunchDaemons/$PLIST"
sudo chown root:wheel "/Library/LaunchDaemons/$PLIST"
sudo chmod 644 "/Library/LaunchDaemons/$PLIST"
sudo launchctl bootstrap system "/Library/LaunchDaemons/$PLIST" 2>/dev/null || sudo launchctl kickstart -k system/com.aaron.wake-sync
sleep 2
echo ""
echo "✅ Geïnstalleerd. Geplande wektijden:"
pmset -g sched
echo ""
echo "Je kunt dit venster sluiten."
