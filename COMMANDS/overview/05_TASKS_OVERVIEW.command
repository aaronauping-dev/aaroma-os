#!/bin/bash
cd ~/Aaron-System/03-ENGINE/01-engine || exit 1
clear
echo "Aaron local tasks overview"
echo ""
npm run tasks
echo ""
read -n 1 -s -r -p "Press any key to close..."
echo ""

