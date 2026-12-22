#!/usr/bin/env bash
# Memory of the native Mac app (app + its WebKit processes), as Activity Monitor's "Memory" column counts it.
#   scripts/memmeasure-mac.sh <label> "<query>"     e.g. "demo=1&view=calendar&mode=week&stress=1"
set -euo pipefail
label="$1"; query="${2:-}"
dir=$(mktemp -d); log="$dir/log"
PLANNER_SELFTEST="$dir" PLANNER_SELFTEST_SHOT=0 PLANNER_SELFTEST_HOLD=12 PLANNER_STORAGE="$dir/storage.json" PLANNER_QUERY="$query" \
  release/mac/Planner.app/Contents/MacOS/Planner >"$log" 2>/dev/null &
for _ in $(seq 1 120); do grep -q '^PIDS' "$log" && break; sleep 0.5; done
sleep 2
fp() { footprint -p "$1" 2>/dev/null | awk '/phys_footprint:/ { v=$2; u=$3; if (u=="MB") v*=1024; else if (u=="GB") v*=1048576; print int(v); exit }'; }
total=0; parts=""
for entry in $(grep '^PIDS' "$log" | cut -d' ' -f2-); do
  pid=${entry%%:*}; type=${entry##*:}; kb=$(fp "$pid"); kb=${kb:-0}; total=$((total+kb)); parts="$parts $type=$((kb/1024))"
done
for svc in Networking GPU; do
  pid=$(pgrep -n -f "com.apple.WebKit.$svc" || true)
  [ -n "$pid" ] && { kb=$(fp "$pid"); kb=${kb:-0}; total=$((total+kb)); parts="$parts $svc=$((kb/1024))"; }
done
printf "%-26s total %4d MB  |%s\n" "$label" $((total/1024)) "$parts"
wait 2>/dev/null || true; rm -rf "$dir"
