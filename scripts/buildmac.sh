#!/bin/bash
# Build VidBento on the build Mac (ssh alias "buildmac") and bring the result back here.
#
#   scripts/buildmac.sh phone     Phone release APK (arm64-v8a), installed on the phone
#   scripts/buildmac.sh tv        TV release APK (armeabi-v7a), installed on the Chromecast
#   scripts/buildmac.sh both      Phone, then TV
#   scripts/buildmac.sh ios       iOS simulator Debug .app, installed on this Mac's booted simulator
#
# Results land in ./build-out. Android installs go through scripts/install-android.sh, which finds the
# device over wireless adb and keeps the app's data. If a device can't be reached, its APK is kept, the
# next step is printed and the script exits with 2 once every build is done.
#
# Options (env): DEV=1 builds the development app instead, which loads its JavaScript from Metro on this
# Mac (npm run start:phone / start:tv), so changes show in seconds. It replaces the release app on the
# device, and the other way round, keeping the data; only native changes need a new one.
# CLEAN=1 forces `expo prebuild --clean`; NO_INSTALL=1 only copies the result back;
# DEBUGGABLE=1 makes an Android build debuggable so `adb run-as` can read and write its data.
# Uses this Mac's working tree as-is (uncommitted changes included). node_modules, android/ and ios/
# live on the build Mac and are never synced back.
set -euo pipefail

case "${1:-}" in
  phone|tv|ios) TARGETS=("$1") ;;
  both) TARGETS=(phone tv) ;;
  *) sed -n '2,19p' "$0"; exit 1 ;;
esac

if [ "${DEV:-0}" = 1 ]; then
  ANDROID_VARIANT=debug GRADLE_TASK=:app:assembleDebug APK_SUFFIX=dev NODE_ENVIRONMENT=development
else
  ANDROID_VARIANT=release GRADLE_TASK=:app:assembleRelease APK_SUFFIX=release NODE_ENVIRONMENT=production
fi

HOST=buildmac
REMOTE_DIR='~/build/yt-organizer'
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/build-out"
mkdir -p "$OUT"

# Keep this Mac from idle-sleeping for as long as this script runs, on battery too, so a build
# started from a remote session doesn't stall when nobody is at the Mac. The display can still
# turn off; a closed lid still sleeps. caffeinate exits on its own when this script does.
caffeinate -i -w $$ &

# Runs a step again when the connection to the build Mac drops (ssh exits with 255, rsync with
# 12, 30 or 35); Gradle and rsync then continue from what was already done. Other failures stop.
with_reconnect() {
  local attempt status
  for attempt in 1 2 3 4 5; do
    status=0
    "$@" || status=$?
    case "$status" in
      255|12|30|35) echo "==> Connection to $HOST dropped (attempt $attempt)" >&2; sleep 5 ;;
      *) return "$status" ;;
    esac
  done
  return "$status"
}

sync_project() {
  echo "==> Syncing project to $HOST"
  ssh "$HOST" "mkdir -p $REMOTE_DIR"
  rsync -az --delete \
    --exclude node_modules/ --exclude /android/ --exclude /ios/ --exclude .expo/ \
    --exclude build-out/ --exclude .git/ --exclude dist/ --exclude .DS_Store --exclude '.buildmac-*' \
    "$ROOT/" "$HOST:$REMOTE_DIR/"
}

build_on_host() {
  local target="$1"
  echo "==> Building '$target' on $HOST"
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
CFG_HASH=\$( (cat app.config.ts package-lock.json; find plugins -type f -exec cat {} + 2>/dev/null; echo $target) | shasum | cut -d' ' -f1)
PLATFORM=\$([ "$target" = ios ] && echo ios || echo android)
if [ "${CLEAN:-0}" = 1 ] || [ ! -d "\$PLATFORM" ] || [ "\$(cat .buildmac-cfg-\$PLATFORM 2>/dev/null)" != "\$CFG_HASH" ]; then
  if [ "$target" = tv ]; then export EXPO_TV=1; fi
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

case "$target" in
  tv)
    cd android && EXPO_TV=1 NODE_ENV=$NODE_ENVIRONMENT ./gradlew $GRADLE_TASK -PreactNativeArchitectures=armeabi-v7a ;;
  phone)
    cd android && NODE_ENV=$NODE_ENVIRONMENT ./gradlew $GRADLE_TASK -PreactNativeArchitectures=arm64-v8a ;;
  ios)
    WS=\$(ls -d ios/*.xcworkspace | head -1); SCHEME=\$(basename "\$WS" .xcworkspace)
    xcodebuild -workspace "\$WS" -scheme "\$SCHEME" -configuration Debug -sdk iphonesimulator \
      -destination 'generic/platform=iOS Simulator' -derivedDataPath ios/build -quiet build ;;
esac
EOF
}

fetch_apk() {
  local target="$1" apk="$OUT/vidbento-$1-$APK_SUFFIX.apk"
  echo "==> Fetching the $target APK"
  rsync -a --partial --timeout=30 \
    "$HOST:$REMOTE_DIR/android/app/build/outputs/apk/$ANDROID_VARIANT/app-$ANDROID_VARIANT.apk" "$apk" &&
    echo "APK: $apk"
}

fetch_ios_app() {
  echo "==> Fetching the iOS app"
  rm -rf "$OUT/ios-app"; mkdir -p "$OUT/ios-app"
  rsync -a "$HOST:$REMOTE_DIR/ios/build/Build/Products/Debug-iphonesimulator/*.app" "$OUT/ios-app/"
}

install_ios_app() {
  local app
  app=$(ls -d "$OUT"/ios-app/*.app | head -1)
  echo "App: $app"
  if xcrun simctl list devices booted | grep -q Booted; then
    xcrun simctl install booted "$app"
    xcrun simctl launch booted "$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")"
    echo "Installed and launched on the booted simulator (needs Metro running here: npx expo start)"
  fi
}

should_install() {
  [ "${NO_INSTALL:-0}" != 1 ]
}

# A device that can't be reached must not stop the next target's build, so it is only noted here.
NOT_INSTALLED=()

with_reconnect sync_project
for build_target in "${TARGETS[@]}"; do
  with_reconnect build_on_host "$build_target"
  if [ "$build_target" = ios ]; then
    fetch_ios_app
    if should_install; then install_ios_app; fi
  else
    with_reconnect fetch_apk "$build_target"
    if should_install && ! "$ROOT/scripts/install-android.sh" "$build_target"; then
      NOT_INSTALLED+=("$build_target")
    fi
  fi
done

if [ "${#NOT_INSTALLED[@]}" -gt 0 ]; then
  echo "==> Built but not installed: ${NOT_INSTALLED[*]} (see the next step above)" >&2
  exit 2
fi
