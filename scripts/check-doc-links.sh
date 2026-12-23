#!/usr/bin/env bash
# Vérifie que tous les liens Markdown relatifs du dépôt pointent vers des fichiers existants.
# Sortie : 0 si tout est OK, 1 sinon.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

python3 - <<'PY'
import os, re, sys

root = os.getcwd()
files = []
for base in ['docs', 'README.md', 'AGENTS.md', 'DEV.md', 'PROD.md', 'SECURITY.md', 'CHANGELOG.md']:
    p = os.path.join(root, base)
    if os.path.isdir(p):
        for r, _, fs in os.walk(p):
            for f in fs:
                if f.endswith('.md'):
                    files.append(os.path.join(r, f))
    elif os.path.isfile(p):
        files.append(p)

pat = re.compile(r'\[[^\]]*\]\(([^)]+)\)')
broken = []
for f in files:
    txt = open(f, encoding='utf-8').read()
    for m in pat.finditer(txt):
        target = m.group(1).strip()
        if not target or target.startswith(('http://', 'https://', 'mailto:', '#', 'tel:')):
            continue
        target = target.split('#')[0].strip()
        if not target:
            continue
        p = os.path.normpath(os.path.join(os.path.dirname(f), target))
        if not os.path.exists(p):
            broken.append((os.path.relpath(f, root), target))

if broken:
    print(f"{len(broken)} lien(s) relatif(s) cassé(s) :")
    for f, t in broken:
        print(f"  {f} -> {t}")
    sys.exit(1)
print(f"OK — {len(files)} fichiers Markdown vérifiés.")
PY
