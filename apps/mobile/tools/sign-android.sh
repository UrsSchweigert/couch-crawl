#!/usr/bin/env bash
# Signs the bundle for Google Play with the upload key (.github/workflows/app-stores.yml). KEY and
# CERT hold the texts of both; nothing of them is printed, and the files are gone at the end.
#
#   KEY=... CERT=... apps/mobile/tools/sign-android.sh <unsigned.aab> <signed.aab>
set -euo pipefail
: "${KEY:?}" "${CERT:?}"
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
printf '%s\n' "$KEY" > "$work/key.pem"
printf '%s\n' "$CERT" > "$work/cert.pem"
# For the few seconds that this file exists.
STORE_PASSWORD=$(openssl rand -hex 24)
export STORE_PASSWORD
openssl pkcs12 -export -name upload -inkey "$work/key.pem" -in "$work/cert.pem" \
  -out "$work/key.p12" -passout env:STORE_PASSWORD
(umask 022; cp "$1" "$2")
jarsigner -keystore "$work/key.p12" -storetype PKCS12 -storepass:env STORE_PASSWORD \
  -sigalg SHA256withRSA -digestalg SHA-256 "$2" upload > "$work/log" ||
  { echo "jarsigner refused" >&2; tail -3 "$work/log" >&2; exit 1; }
# It exits with 0 also for a bundle without a signature.
jarsigner -verify "$2" > "$work/log" || true
grep -q "jar verified" "$work/log" || { echo "the signature does not hold" >&2; exit 1; }
echo "signed $2"
