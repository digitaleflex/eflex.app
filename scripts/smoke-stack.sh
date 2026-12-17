#!/usr/bin/env bash
set -euo pipefail

# Smoke manuel reproductible (EPRO-02): detect + render sur un dossier.
# Usage: bash scripts/smoke-stack.sh /chemin/vers/repo

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR="${1:-}"

if [ -z "$DIR" ]; then
  echo "Usage: bash scripts/smoke-stack.sh <directory>" >&2
  exit 2
fi

if [ ! -d "$DIR" ]; then
  echo "Directory not found: $DIR" >&2
  exit 2
fi

cd "$ROOT"

echo "== detect =="
pnpm -s detect "$DIR"

echo
echo "== render =="
pnpm -s render "$DIR"
