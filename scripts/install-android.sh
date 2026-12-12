#!/bin/bash
# Install an already built VidBento APK on the test phone or TV over wireless adb, keeping the app's data.
#
#   scripts/install-android.sh phone     installs build-out/vidbento-phone-release.apk on the Redmi Note
#   scripts/install-android.sh tv        installs build-out/vidbento-tv-release.apk on the Chromecast HD
#
# scripts/buildmac.sh runs this after each Android build. Run it by hand to retry without rebuilding.
#
# The wireless debugging port changes, so the device is looked up every time: first among the devices adb
# is already connected to, then among those announced on the network, then at a fallback address.
# Options (env): DEV=1 installs the development app (build-out/vidbento-*-dev.apk) and opens it connected
# to Metro on this Mac: port 8083 for the phone, 8082 for the TV. With it, NO_OPEN=1 leaves the app
# closed, and OPEN_ONLY=1 opens the one already installed.
# PHONE_ADB_ADDRESS / TV_ADB_ADDRESS (ip:port) replace the fallback address.
#
# Exit codes: 0 installed, 1 wrong usage or missing APK or adb, 2 device not reachable or install refused.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ADB_CONNECT_SERVICE='_adb-tls-connect._tcp'
DISCOVERY_SECONDS=3
ADB_COMMAND_SECONDS=10
INSTALL_SECONDS=300

TARGET="${1:-}"
case "$TARGET" in
  phone)
    DEVICE_LABEL='phone'
    DEVICE_CODENAME=zircon
    METRO_PORT=8083
    FALLBACK_ADDRESS="${PHONE_ADB_ADDRESS:-192.168.100.66:45181}"
    FALLBACK_VARIABLE=PHONE_ADB_ADDRESS ;;
  tv)
    DEVICE_LABEL='Chromecast'
    DEVICE_CODENAME=boreal
    METRO_PORT=8082
    FALLBACK_ADDRESS="${TV_ADB_ADDRESS:-192.168.100.11:44527}"
    FALLBACK_VARIABLE=TV_ADB_ADDRESS ;;
  *) sed -n '2,16p' "$0"; exit 1 ;;
esac
if [ "${DEV:-0}" = 1 ]; then APK_SUFFIX=dev; else APK_SUFFIX=release; fi
APK="$ROOT/build-out/vidbento-$TARGET-$APK_SUFFIX.apk"

# Every adb call goes through here: no stdin, so it can't eat a caller's loop input, and a time limit,
# so a sleeping device can't hang the script.
run_adb() {
  timeout "$ADB_COMMAND_SECONDS" adb "$@" </dev/null
}

is_target_device() {
  local codename
  codename="$(run_adb -s "$1" shell getprop ro.product.device 2>/dev/null | tr -d '\r')" || return 1
  [ "$codename" = "$DEVICE_CODENAME" ]
}

find_connected_device() {
  local serial
  while read -r serial; do
    if is_target_device "$serial"; then echo "$serial"; return 0; fi
  done < <(run_adb devices | awk 'NR > 1 && $2 == "device" { print $1 }')
  return 1
}

# dns-sd never exits by itself, so it is stopped after a few seconds and its output read afterwards.
query_dns_sd() {
  timeout "$DISCOVERY_SECONDS" dns-sd "$@" 2>/dev/null || true
}

resolve_ipv4() {
  query_dns_sd -G v4 "$1" | awk '$2 == "Add" { print $6; exit }'
}

# macOS often sees devices that `adb mdns services` misses.
list_addresses_from_dns_sd() {
  local instance endpoint ip
  while read -r instance; do
    endpoint="$(query_dns_sd -L "$instance" "$ADB_CONNECT_SERVICE" local. |
      sed -n 's/.*can be reached at \([^ ]*:[0-9]*\) .*/\1/p' | head -1)"
    [ -n "$endpoint" ] || continue
    ip="$(resolve_ipv4 "${endpoint%:*}")"
    if [ -n "$ip" ]; then echo "$ip:${endpoint##*:}"; fi
  done < <(query_dns_sd -B "$ADB_CONNECT_SERVICE" local. |
    sed -n "s/.* Add .*$ADB_CONNECT_SERVICE\.[[:space:]]*//p" | sort -u)
}

list_addresses_from_adb() {
  run_adb mdns services 2>/dev/null | awk -v service="$ADB_CONNECT_SERVICE" 'index($0, service) { print $NF }' || true
}

# Prints the address only when the target device answers there; drops any other connection it opened.
connect_to_target() {
  local address="$1" result
  result="$(run_adb connect "$address" 2>&1)" || true
  # A connection that was there before is another device's: find_connected_device already checked it.
  if [[ "$result" == already\ connected* ]]; then return 1; fi
  if is_target_device "$address"; then echo "$address"; return 0; fi
  run_adb disconnect "$address" >/dev/null 2>&1 || true
  return 1
}

connect_to_first_target() {
  local address
  while read -r address; do
    if connect_to_target "$address"; then return 0; fi
  done
  return 1
}

find_device() {
  find_connected_device ||
    connect_to_first_target < <(list_addresses_from_adb) ||
    connect_to_first_target < <(list_addresses_from_dns_sd) ||
    connect_to_target "$FALLBACK_ADDRESS"
}

print_unreachable_help() {
  cat >&2 <<EOF
NOT INSTALLED: the $DEVICE_LABEL is not reachable over adb. The APK is kept at $APK
Next step:
  1. Wake the $DEVICE_LABEL and check that Developer options > Wireless debugging is on, on the same Wi-Fi.
  2. Run: scripts/install-android.sh $TARGET
If it still isn't found, pass the address shown on the Wireless debugging screen:
  $FALLBACK_VARIABLE=<ip:port> scripts/install-android.sh $TARGET
If that fails too, the pairing has lapsed: choose "Pair device with pairing code" there, run
  adb pair <ip:pairing port> <code>
and then run step 2 again.
EOF
}

print_install_failed_help() {
  cat >&2 <<EOF
NOT INSTALLED: adb could not install on the $DEVICE_LABEL (reason above). The APK is kept at $APK
Don't uninstall the app to get past this: that erases its data.
Retry with: scripts/install-android.sh $TARGET
EOF
  if [ "$TARGET" = phone ]; then
    echo 'On MIUI, also check that Developer options > Install via USB is on.' >&2
  fi
}

# adb can report a failure in its output only, so success needs its explicit "Success" line.
install_apk() {
  local serial="$1" output
  output="$(timeout "$INSTALL_SECONDS" adb -s "$serial" install -r "$APK" </dev/null 2>&1)" || true
  echo "$output"
  grep -q '^Success' <<<"$output"
}

# The development app opens on a list of servers; this link takes it straight to Metro on this Mac.
open_dev_app() {
  local serial="$1" host
  host="$(ipconfig getifaddr "$(route -n get default | awk '/interface:/ { print $2 }')")"
  echo "==> Opening the app from Metro at http://$host:$METRO_PORT"
  run_adb -s "$serial" shell am start -a android.intent.action.VIEW \
    -d "ytorganizer://expo-development-client/?url=http%3A%2F%2F$host%3A$METRO_PORT" com.paolotozzo.ytorganizer
}

OPENS_DEV_APP=0
if [ "${DEV:-0}" = 1 ] && [ "${NO_OPEN:-0}" != 1 ]; then OPENS_DEV_APP=1; fi

if [ ! -f "$APK" ]; then echo "No APK at $APK. Build it with: $([ "$APK_SUFFIX" = dev ] && echo "DEV=1 ")scripts/buildmac.sh $TARGET" >&2; exit 1; fi
if ! command -v adb >/dev/null; then echo "adb is not installed on this Mac. The APK is at $APK" >&2; exit 1; fi

echo "==> Looking for the $DEVICE_LABEL"
if ! DEVICE_SERIAL="$(find_device)"; then print_unreachable_help; exit 2; fi

if [ "$OPENS_DEV_APP" = 1 ] && [ "${OPEN_ONLY:-0}" = 1 ]; then open_dev_app "$DEVICE_SERIAL"; exit 0; fi

echo "==> Installing on the $DEVICE_LABEL ($DEVICE_SERIAL)"
if ! install_apk "$DEVICE_SERIAL"; then print_install_failed_help; exit 2; fi

if [ "$OPENS_DEV_APP" = 1 ]; then open_dev_app "$DEVICE_SERIAL"; fi
