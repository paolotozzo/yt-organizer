#!/bin/bash
# One-time toolchain setup on the build Mac (run there, after Homebrew is installed).
# Mirrors this project's local toolchain: Node, JDK 17, Android SDK (same versions), CocoaPods.
# Android SDK licenses are NOT accepted here: run `sdkmanager --licenses` yourself afterwards.
set -euo pipefail

eval "$(/opt/homebrew/bin/brew shellenv)"

brew install node openjdk@17 cocoapods
brew install --cask android-commandlinetools

PROFILE="$HOME/.zprofile"
touch "$PROFILE"
add_line() { grep -qxF "$1" "$PROFILE" || echo "$1" >> "$PROFILE"; }
add_line 'eval "$(/opt/homebrew/bin/brew shellenv)"'
add_line 'export JAVA_HOME=/opt/homebrew/opt/openjdk@17'
add_line 'export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools'
add_line 'export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"'
add_line 'export LANG=en_US.UTF-8'

echo "Toolchain installed. Versions:"
node -v; /opt/homebrew/opt/openjdk@17/bin/java -version 2>&1 | head -1; pod --version
