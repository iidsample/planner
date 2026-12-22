#!/usr/bin/env bash
# Installs the native Mac app into /Applications. On first install it moves your data over from the
# old Electron build (that app must be quit first).
set -euo pipefail
cd "$(dirname "$0")/.."
if pgrep -f "/Applications/Planner.app/Contents/MacOS/Planner" >/dev/null; then
  echo "Planner is running. Quit it (Cmd+Q) and run this again."; exit 1
fi
[ -d release/mac/Planner.app ] || ./scripts/build-mac.sh
if [ -d "$HOME/Library/Application Support/Planner/Local Storage" ] && [ ! -f "$HOME/Library/Application Support/Planner/planner-storage.json" ]; then
  npx electron scripts/migrate-electron-data.cjs 2>/dev/null | grep -v '^\['
fi
rm -rf /Applications/Planner.app
cp -R release/mac/Planner.app /Applications/Planner.app
echo "Installed /Applications/Planner.app"
