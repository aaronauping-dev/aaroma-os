#!/bin/bash
cd ~/Aaron-System/03-ENGINE/01-engine || exit 1
clear
echo "Sending interactive notification menu to Telegram..."
echo ""
npm run notifications:menu
echo ""
read -n 1 -s -r -p "Press any key to close..."
echo ""

