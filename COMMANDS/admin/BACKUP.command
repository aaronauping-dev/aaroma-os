#!/bin/bash
# Manual Backup
# Creates snapshot of all your data

BASE_DIR="~/Aaron-System"
ENGINE_DIR="$BASE_DIR/03-ENGINE/01-engine"

clear
echo ""
echo "💾 Backing Up Your Data"
echo "======================="
echo ""

cd "$ENGINE_DIR"

node backup.js

echo ""
echo "✅ Backup complete"
echo ""
