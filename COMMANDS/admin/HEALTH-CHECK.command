#!/bin/bash
# System Health Check
# Verifies data integrity, duplicates, security

BASE_DIR="~/Aaron-System"
ENGINE_DIR="$BASE_DIR/03-ENGINE/01-engine"

clear
echo ""
echo "🏥 Aaron-System Health Check"
echo "============================"
echo ""

cd "$ENGINE_DIR"

echo "▸ Checking organization..."
node organization-analyzer.js
echo ""

echo "▸ Checking security..."
node security-analyzer.js
echo ""

echo "✅ Health check complete"
echo ""
