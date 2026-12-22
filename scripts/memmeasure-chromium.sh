#!/usr/bin/env bash
# Runs the memory probe and sums /usr/bin/footprint over all its processes.
#   scripts/memmeasure-chromium.sh <label> PROBE=demo|stress|blank
set -euo pipefail
label="$1"; shift
log=$(mktemp)
env "$@" npx electron scripts/memprobe.cjs "${TMPDIR:-/tmp}/planner-memprobe" >"$log" 2>/dev/null &
for _ in $(seq 1 60); do grep -q '^HEAP' "$log" && break; sleep 0.5; done
total=0; parts=""
for entry in $(grep '^PIDS' "$log" | cut -d' ' -f2-); do
  pid=${entry%%:*}; type=${entry##*:}
  kb=$(footprint -p "$pid" 2>/dev/null | awk '/phys_footprint:/ { v=$2; u=$3; if (u=="MB") v*=1024; else if (u=="GB") v*=1048576; print int(v); exit }')
  kb=${kb:-0}; total=$((total + kb)); parts="$parts ${type}=$((kb/1024))"
done
printf "%-28s total %4d MB  |%s | JS heap %s MB\n" "$label" $((total/1024)) "$parts" "$(grep '^HEAP' "$log" | cut -d' ' -f2)"
wait 2>/dev/null || true
rm -f "$log"
