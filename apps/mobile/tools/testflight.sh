#!/usr/bin/env bash
# Signs the iPhone app and uploads it to TestFlight, on a Mac of GitHub
# (.github/workflows/app-stores.yml). The app comes compiled and unsigned from a job without secrets
# and is only data here. The keys come in the environment; nothing of them is printed.
#
#   KEY=... CERT=... PROFILE=... API=... API_ID=... ISSUER=... apps/mobile/tools/testflight.sh <App.xcarchive>
#
# The build is marked for the team's own testers only: Apple then takes it neither for outside
# testers nor for the App Store. For a build that is to go to the store, run it with INTERNAL_ONLY=false.
set -euo pipefail
: "${KEY:?}" "${CERT:?}" "${PROFILE:?}" "${API:?}" "${API_ID:?}" "${ISSUER:?}"
archive=${1:?which archive?}
app="$archive/Products/Applications/Wickwardens Lead.app"
entitlements="$(cd "$(dirname "$0")/.." && pwd)/ios/App/App/App.entitlements"
umask 077
work=$(mktemp -d)
keychain="$work/app.keychain-db"
installed=""
cleanup() {
  security delete-keychain "$keychain" 2>/dev/null || true
  [ -z "$installed" ] || rm -f "$installed"
  rm -rf "$work"
}
trap cleanup EXIT

printf '%s\n' "$KEY" > "$work/key.pem"
printf '%s\n' "$CERT" > "$work/cert.pem"
printf '%s\n' "$API" > "$work/api.p8"
printf '%s' "$PROFILE" | base64 --decode > "$work/app.mobileprovision"
api_id=$API_ID
issuer=$ISSUER
# No program started from here on finds them in its environment.
unset KEY CERT PROFILE API API_ID ISSUER

# An iPhone app has no links in it; one could lead what is written below to another place.
[ -d "$app" ] || { echo "no app in $archive" >&2; exit 1; }
[ -z "$(find "$archive" -type l)" ] || { echo "the archive has symbolic links" >&2; exit 1; }

# The system's openssl writes the older format that the keychain reads.
password=$(/usr/bin/openssl rand -hex 24)
P12_PASSWORD=$password /usr/bin/openssl pkcs12 -export -inkey "$work/key.pem" -in "$work/cert.pem" \
  -out "$work/key.p12" -passout env:P12_PASSWORD
security create-keychain -p "$password" "$keychain"
security set-keychain-settings -lut 3600 "$keychain"
security unlock-keychain -p "$password" "$keychain"
security import "$work/key.p12" -k "$keychain" -P "$password" -T /usr/bin/codesign > /dev/null
security set-key-partition-list -S apple-tool:,apple: -s -k "$password" "$keychain" > /dev/null
security list-keychains -d user -s "$keychain" login.keychain-db

# The profile knows its name and the team.
security cms -D -i "$work/app.mobileprovision" > "$work/profile.plist"
field() { /usr/libexec/PlistBuddy -c "Print $1" "$work/profile.plist"; }
name=$(field Name)
uuid=$(field UUID)
team=$(field TeamIdentifier:0)
profiles="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
mkdir -p "$profiles"
installed="$profiles/$uuid.mobileprovision"
cp "$work/app.mobileprovision" "$installed"

# What the app may do: what the profile says, and of links only our own site. The archive has no
# signature that Xcode could take this from, so the app gets one here and Xcode renews it below.
buddy() { /usr/libexec/PlistBuddy "$@"; }
buddy -x -c "Print Entitlements" "$work/profile.plist" > "$work/app.entitlements"
buddy -c "Delete :keychain-access-groups" "$work/app.entitlements" 2>/dev/null || true
buddy -c "Delete :com.apple.developer.associated-domains" "$work/app.entitlements" ||
  { echo "the profile does not allow the links of the website: run setup-stores.mjs apple again" >&2; exit 1; }
buddy -c "Merge $entitlements" "$work/app.entitlements"

cp "$work/app.mobileprovision" "$app/embedded.mobileprovision"
if [ -d "$app/Frameworks" ]; then
  find "$app/Frameworks" -maxdepth 1 \( -name "*.framework" -o -name "*.dylib" \) -print0 |
    xargs -0 -n 1 codesign --force --keychain "$keychain" --sign "Apple Distribution"
fi
codesign --force --keychain "$keychain" --sign "Apple Distribution" \
  --entitlements "$work/app.entitlements" --generate-entitlement-der "$app"

options() {
  cat > "$work/$1.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>$1</string>
  <key>signingStyle</key><string>manual</string>
  <key>signingCertificate</key><string>Apple Distribution</string>
  <key>teamID</key><string>$team</string>
  <key>provisioningProfiles</key>
  <dict><key>com.wickwardens.lead</key><string>$name</string></dict>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>testFlightInternalTestingOnly</key><${INTERNAL_ONLY:-true}/>
</dict>
</plist>
PLIST
}

# First into a file, to see that the links of the website are still allowed; then to Apple.
options export
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$work/look" \
  -exportOptionsPlist "$work/export.plist"
mkdir "$work/ipa"
unzip -q "$work"/look/*.ipa -d "$work/ipa"
codesign -d --entitlements - --xml "$work/ipa/Payload/Wickwardens Lead.app" > "$work/signed.plist"
grep -q "applinks:wickwardens.com" "$work/signed.plist" ||
  { echo "the signed app has lost the links of the website; nothing uploaded" >&2; exit 1; }

options upload
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$work/out" \
  -exportOptionsPlist "$work/upload.plist" -authenticationKeyPath "$work/api.p8" \
  -authenticationKeyID "$api_id" -authenticationKeyIssuerID "$issuer"
echo "uploaded to TestFlight, for the team's own testers"
