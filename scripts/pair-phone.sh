#!/usr/bin/env bash
# Pair the test phone with this Mac again, then install the phone app. Needed when the phone stops
# trusting the Mac (adb log: SSLV3_ALERT_CERTIFICATE_UNKNOWN). Run it in a terminal: it asks for
# the code the phone shows.
set -uo pipefail
cd "$(dirname "$0")/.."
PAIRING_SERVICE='_adb-tls-pairing._tcp'

# Prints ip:port of the pairing screen open on a phone, or nothing.
find_pairing_address() {
  local instance endpoint ip
  instance="$(timeout 2 dns-sd -B "$PAIRING_SERVICE" local. | sed -n "s/.* Add .*$PAIRING_SERVICE\.[[:space:]]*//p" | tail -1)"
  [ -n "$instance" ] || return
  endpoint="$(timeout 2 dns-sd -L "$instance" "$PAIRING_SERVICE" local. | sed -n 's/.*can be reached at \([^ ]*:[0-9]*\) .*/\1/p' | tail -1)"
  [ -n "$endpoint" ] || return
  ip="$(timeout 2 dns-sd -G v4 "${endpoint%:*}" | awk '$2 == "Add" { print $6; exit }')"
  if [ -n "$ip" ]; then echo "$ip:${endpoint##*:}"; fi
}

echo 'On the phone: Developer options > Wireless debugging > Pair device with pairing code.'
echo 'Keep that screen open. Waiting for the phone...'
until address="$(find_pairing_address)" && [ -n "$address" ]; do sleep 1; done

echo "Found the phone. Type the 6 digits it shows, then press Enter."
until adb pair "$address"; do
  echo 'That did not work. Close the code on the phone, open it again, and try the new one.'
  sleep 3
  until address="$(find_pairing_address)" && [ -n "$address" ]; do sleep 1; done
done
sleep 3
scripts/install-android.sh phone && echo 'Done. You can close this window.'
