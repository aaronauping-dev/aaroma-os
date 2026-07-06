#!/bin/bash

set -euo pipefail

BASE_DIR="~/Aaron-System"
OUT_DIR="$BASE_DIR/01-DATA/backup-exports"
STAMP="$(date '+%Y-%m-%d_%H-%M-%S')"
OUT_FILE="$OUT_DIR/localstorage-export-note-$STAMP.txt"

mkdir -p "$OUT_DIR"

cat > "$OUT_FILE" <<'EOF'
Aaron-System localStorage export note

This legacy job used to export browser localStorage from old HTML dashboards.
The current Aaron-System source of truth is now:

- ~/Aaron-System/01-DATA/data
- ~/Aaron-System/02-CONTEXT
- ~/Aaron-System/10-Biblioteca

No browser localStorage export was needed for this run.
EOF

echo "[localstorage-export] Legacy localStorage export is now a safe no-op."
echo "[localstorage-export] Wrote note: $OUT_FILE"
