#!/bin/bash

set -euo pipefail

BASE_DIR="~/Aaron-System"
ENGINE_DIR="$BASE_DIR/03-ENGINE/01-engine"
LOG_PREFIX="[daily-maintenance]"

echo "$LOG_PREFIX Starting $(date '+%Y-%m-%d %H:%M:%S')"

cd "$ENGINE_DIR"

run_step() {
  local label="$1"
  shift

  echo "$LOG_PREFIX $label..."
  if "$@"; then
    echo "$LOG_PREFIX OK: $label"
  else
    echo "$LOG_PREFIX SKIPPED/FAILED: $label"
  fi
}

run_step "Backup data" node backup.js
run_step "Refresh ICM context" node run-stage-00.js
run_step "Build Aaroma client overview" node build-clients-overview.js
run_step "Build mobile Travel Kit" node build-travel-kit.js
run_step "Build task Kanban" npm run tasks:kanban
run_step "Update Biblioteca" node update-biblioteca.js
run_step "Local hygiene proposals" node local-hygiene.js --quiet
run_step "Organization audit" node organization-analyzer.js
run_step "Security audit" node security-analyzer.js
run_step "Personalization audit" node personalization-analyzer.js
run_step "Dev-footprint schatten" node estimate-dev-footprint.mjs

echo "$LOG_PREFIX Complete $(date '+%Y-%m-%d %H:%M:%S')"
