#!/usr/bin/env bash
# Builds the native Mac app (Swift + system WebKit) and a DMG. Needs only the Xcode command-line tools.
#   npm run mac
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(node -p "require('./package.json').version")
BUILD=$(date +%Y%m%d%H%M)
OUT=release/mac
APP="$OUT/Planner.app"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

npx vite build >/dev/null
[ -f build/icon.icns ] || node scripts/make-icons.mjs

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

# Universal binary (Apple Silicon + Intel), Swift 5 language mode.
for arch in arm64 x86_64; do
  swiftc -O -swift-version 5 -target "$arch-apple-macos12.0" -o "$TMP/Planner-$arch" macos/Sources/*.swift -framework Cocoa -framework WebKit
done
lipo -create "$TMP/Planner-arm64" "$TMP/Planner-x86_64" -output "$APP/Contents/MacOS/Planner"

cp -R dist "$APP/Contents/Resources/web"
cp build/icon.icns "$APP/Contents/Resources/icon.icns"
sed -e "s/__VERSION__/$VERSION/" -e "s/__BUILD__/$BUILD/" macos/Info.plist > "$APP/Contents/Info.plist"
codesign --force --deep --sign - "$APP"

# DMG with an Applications shortcut for drag-to-install.
mkdir -p "$TMP/dmg"
cp -R "$APP" "$TMP/dmg/"
ln -s /Applications "$TMP/dmg/Applications"
rm -f "release/Planner-$VERSION.dmg"
hdiutil create -quiet -volname Planner -srcfolder "$TMP/dmg" -ov -format UDZO "release/Planner-$VERSION.dmg"

echo "Built $APP ($(du -sh "$APP" | cut -f1)) and release/Planner-$VERSION.dmg ($(du -sh "release/Planner-$VERSION.dmg" | cut -f1))"
