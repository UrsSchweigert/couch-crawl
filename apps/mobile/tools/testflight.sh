#!/usr/bin/env bash
# Signs the iPhone app and uploads it to TestFlight, on a Mac of GitHub
# (.github/workflows/app-stores.yml). The keys come in the environment; nothing of them is printed.
# The build is marked for the team's own testers only: Apple then takes it neither for outside
# testers nor for the App Store. For a build that is to go to the store, run it with INTERNAL_ONLY=false.
set -euo pipefail
: "${KEY:?}" "${CERT:?}" "${PROFILE:?}" "${API:?}" "${API_ID:?}" "${ISSUER:?}" "${APP_VERSION:?}" "${APP_BUILD:?}"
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

xcodebuild -project apps/mobile/ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination "generic/platform=iOS" -archivePath "$work/App.xcarchive" \
  DEVELOPMENT_TEAM="$team" APP_PROFILE="$name" \
  MARKETING_VERSION="$APP_VERSION" CURRENT_PROJECT_VERSION="$APP_BUILD" \
  OTHER_CODE_SIGN_FLAGS="--keychain $keychain" archive

cat > "$work/export.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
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
xcodebuild -exportArchive -archivePath "$work/App.xcarchive" -exportPath "$work/out" \
  -exportOptionsPlist "$work/export.plist" -authenticationKeyPath "$work/api.p8" \
  -authenticationKeyID "$API_ID" -authenticationKeyIssuerID "$ISSUER"
echo "uploaded $APP_VERSION ($APP_BUILD) to TestFlight, for the team's own testers"
