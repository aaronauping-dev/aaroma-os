#!/bin/bash
cd ~/Aaron-System/03-ENGINE/01-engine || exit 1
clear
echo "Sending evening capture reminder..."
echo ""
npm run push:evening-capture
echo ""
read -n 1 -s -r -p "Press any key to close..."
echo ""

