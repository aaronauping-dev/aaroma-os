#!/bin/bash
cd ~/Aaron-System/03-ENGINE/01-engine || exit 1
clear
echo "Sending wind down reminder..."
echo ""
npm run push:wind-down
echo ""
read -n 1 -s -r -p "Press any key to close..."
echo ""

