#!/bin/bash
cd ~/Aaron-System/03-ENGINE/01-engine || exit 1
clear
echo "Sending day type reminder..."
echo ""
npm run push:day-type
echo ""
read -n 1 -s -r -p "Press any key to close..."
echo ""

