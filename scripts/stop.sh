#!/usr/bin/env bash
# Stop everything scripts/start.sh started.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -f "$ROOT/data/pids.txt" ]; then
  while read -r pid; do
    [ -n "$pid" ] && pkill -TERM -P "$pid" 2>/dev/null; kill "$pid" 2>/dev/null || true
  done < "$ROOT/data/pids.txt"
  rm -f "$ROOT/data/pids.txt"
fi
echo "AI Arcade stopped."
