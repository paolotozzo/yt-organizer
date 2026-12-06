#!/bin/bash
# Build VidBento on the build Mac (ssh alias "buildmac") and bring the result back here.
#
#   scripts/buildmac.sh tv        TV release APK (armeabi-v7a), installs on the Chromecast if adb sees it
#   scripts/buildmac.sh phone     Phone release APK (arm64-v8a), copied to ./build-out (MIUI: install from Files)
#   scripts/buildmac.sh ios       iOS simulator Debug .app, installed on this Mac's booted simulator
#
# Options (env): CLEAN=1 forces `expo prebuild --clean`; NO_INSTALL=1 only copies the result back;
# DEBUGGABLE=1 makes an Android build debuggable so `adb run-as` can read and write its data.
# Uses this Mac's working tree as-is (uncommitted changes included). node_modules, android/ and ios/
# live on the build Mac and are never synced back.
set -euo pipefail

TARGET="${1:-}"
case "$TARGET" in tv|phone|ios) ;; *) sed -n '2,11p' "$0"; exit 1 ;; esac

HOST=buildmac
REMOTE_DIR='~/build/yt-organizer'
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/build-out"
mkdir -p "$OUT"

echo "==> Syncing project to $HOST"
ssh "$HOST" "mkdir -p $REMOTE_DIR"
rsync -az --delete \
  --exclude node_modules/ --exclude /android/ --exclude /ios/ --exclude .expo/ \
  --exclude build-out/ --exclude .git/ --exclude dist/ --exclude .DS_Store --exclude '.buildmac-*' \
  "$ROOT/" "$HOST:$REMOTE_DIR/"

echo "==> Building '$TARGET' on $HOST"
ssh "$HOST" "zsh -l -s" <<EOF
set -euo pipefail
cd $REMOTE_DIR
export LANG=en_US.UTF-8

# Reinstall deps only when the lockfile changes.
LOCK_HASH=\$(shasum package-lock.json | cut -d' ' -f1)
if [ ! -d node_modules ] || [ "\$(cat .buildmac-lock 2>/dev/null)" != "\$LOCK_HASH" ]; then
  npm ci && echo "\$LOCK_HASH" > .buildmac-lock
fi

# Re-run prebuild when the native config or the variant changes (tv and phone share android/).
CFG_HASH=\$( (cat app.config.ts package-lock.json; find plugins -type f -exec cat {} + 2>/dev/null; echo $TARGET) | shasum | cut -d' ' -f1)
PLATFORM=\$([ "$TARGET" = ios ] && echo ios || echo android)
if [ "${CLEAN:-0}" = 1 ] || [ ! -d "\$PLATFORM" ] || [ "\$(cat .buildmac-cfg-\$PLATFORM 2>/dev/null)" != "\$CFG_HASH" ]; then
  if [ "$TARGET" = tv ]; then export EXPO_TV=1; fi
  npx expo prebuild -p \$PLATFORM --clean --no-install
  [ "\$PLATFORM" = ios ] && (cd ios && pod install)
  echo "\$CFG_HASH" > .buildmac-cfg-\$PLATFORM
fi

# DEBUGGABLE=1 marks the Android release build debuggable (for adb run-as data backup/restore).
if [ "\$PLATFORM" = android ]; then
  sed -i '' '/debuggable true \/\/ buildmac/d' android/app/build.gradle
  if [ "${DEBUGGABLE:-0}" = 1 ]; then
    perl -0pi -e 's/(release \{\n(?:[^\n]*\n){2}?\s+signingConfig signingConfigs\.debug\n)/\$1            debuggable true \/\/ buildmac\n/' android/app/build.gradle
    grep -q 'debuggable true // buildmac' android/app/build.gradle
  fi
fi

case "$TARGET" in
  tv)
    cd android && EXPO_TV=1 NODE_ENV=production ./gradlew :app:assembleRelease -PreactNativeArchitectures=armeabi-v7a ;;
  phone)
    cd android && NODE_ENV=production ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a ;;
  ios)
    WS=\$(ls -d ios/*.xcworkspace | head -1); SCHEME=\$(basename "\$WS" .xcworkspace)
    xcodebuild -workspace "\$WS" -scheme "\$SCHEME" -configuration Debug -sdk iphonesimulator \
      -destination 'generic/platform=iOS Simulator' -derivedDataPath ios/build -quiet build ;;
esac
EOF

echo "==> Fetching result"
case "$TARGET" in
  tv|phone)
    APK="$OUT/vidbento-$TARGET-release.apk"
    scp -q "$HOST:$REMOTE_DIR/android/app/build/outputs/apk/release/app-release.apk" "$APK"
    echo "APK: $APK"
    if [ "${NO_INSTALL:-0}" != 1 ] && [ "$TARGET" = tv ] && command -v adb >/dev/null; then
      adb devices | awk 'NR>1 && $2=="device"{print $1}' | while read -r d; do
        # </dev/null: adb would otherwise eat the rest of the device list from the loop's stdin.
        if [ "$(adb -s "$d" shell getprop ro.product.device </dev/null | tr -d '\r')" = boreal ]; then
          echo "Installing on Chromecast ($d)"; adb -s "$d" install -r "$APK" </dev/null
        fi
      done
    fi ;;
  ios)
    rm -rf "$OUT/ios-app"; mkdir -p "$OUT/ios-app"
    rsync -a "$HOST:$REMOTE_DIR/ios/build/Build/Products/Debug-iphonesimulator/*.app" "$OUT/ios-app/"
    APP=$(ls -d "$OUT"/ios-app/*.app | head -1)
    echo "App: $APP"
    if [ "${NO_INSTALL:-0}" != 1 ] && xcrun simctl list devices booted | grep -q Booted; then
      xcrun simctl install booted "$APP"
      xcrun simctl launch booted "$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$APP/Info.plist")"
      echo "Installed and launched on the booted simulator (needs Metro running here: npx expo start)"
    fi ;;
esac
