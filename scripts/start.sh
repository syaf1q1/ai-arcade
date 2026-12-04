#!/usr/bin/env bash
# Start the AI Arcade natively on Linux/macOS (developer build without Docker). Stop with scripts/stop.sh.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[ -f .env ] || { echo "No .env found. Copy .env.example to .env and fill it in first."; exit 1; }
mkdir -p data/logs
: > data/pids.txt

py_for() {  # $1 = service, $2 = setting name
  local v
  v="$(grep -E "^$2=" .env | head -1 | cut -d= -f2- | tr -d '"' || true)"
  if [ -n "$v" ]; then echo "$v"; return; fi
  for c in "$HOME/.conda/envs/arcade_$1/bin/python" "$HOME/miniconda3/envs/arcade_$1/bin/python" "$ROOT/$1/.venv/bin/python"; do
    [ -x "$c" ] && { echo "$c"; return; }
  done
  echo "No Python for $1; set $2 in .env (see DEVELOPING.md)" >&2; exit 1
}

for s in mystery:MYSTERY_PYTHON kitchen:KITCHEN_PYTHON quiz:QUIZ_PYTHON gateway:GATEWAY_PYTHON; do
  name="${s%%:*}"; setting="${s##*:}"
  py="$(py_for "$name" "$setting")"
  nohup "$py" -X utf8 "$ROOT/$name/main.py" > "data/logs/$name.log" 2>&1 &
  echo $! >> data/pids.txt
  echo "Started $name (pid $!)"
done
[ -d frontend/node_modules ] || npm --prefix frontend ci
nohup npm --prefix frontend run dev > data/logs/web.log 2>&1 &
echo $! >> data/pids.txt
for _ in $(seq 1 90); do curl -fs http://127.0.0.1:3100/api/health >/dev/null 2>&1 && break; sleep 1; done
echo "AI Arcade is running: http://localhost:3100   (stop with scripts/stop.sh)"
