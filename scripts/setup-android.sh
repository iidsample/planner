#!/usr/bin/env bash
# One-time install of the Android build tools (JDK 21 + Android SDK), then builds the APK.
# You will be asked to read and accept the Android SDK licenses.
set -euo pipefail
cd "$(dirname "$0")/.."

brew list openjdk@21 >/dev/null 2>&1 || brew install openjdk@21
brew list --cask android-commandlinetools >/dev/null 2>&1 || brew install --cask android-commandlinetools

export JAVA_HOME="$(brew --prefix openjdk@21)/libexec/openjdk.jdk/Contents/Home"
export ANDROID_HOME="$(brew --prefix)/share/android-commandlinetools"
export PATH="$JAVA_HOME/bin:$PATH"

echo
echo "==> Android SDK licenses (answer y to accept)"
sdkmanager --sdk_root="$ANDROID_HOME" --licenses
sdkmanager --sdk_root="$ANDROID_HOME" "platform-tools" "platforms;android-37"

echo "sdk.dir=$ANDROID_HOME" > android/local.properties

npm run android:apk
mkdir -p release
cp android/app/build/outputs/apk/debug/app-debug.apk release/Planner.apk
echo
echo "Built release/Planner.apk"
echo "Next builds: npm run android:apk (with JAVA_HOME/ANDROID_HOME set as above)"
