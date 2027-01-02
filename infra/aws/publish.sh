#!/usr/bin/env bash
# Builds the site (website at /, game under /play/, the same alone on a phone under /playphone/, the
# lead's pages under /admin/) and the server program, and uploads them.
# Used by create.py and the "Deploy to AWS" workflow; it uses the AWS credentials of its
# environment. The server takes the new program at its next start, which it brings about by itself
# once it is empty (server/crawl-idle).
#
# With VITE_ACCOUNT_URL (the account function's URL) the two account pages are built too and the
# function gets the new program; without it both are left as they are.
#
#   VITE_START_URL=<function URL> [VITE_ACCOUNT_URL=<function URL>] [DISTRIBUTION_ID=<id>] \
#     infra/aws/publish.sh
#   infra/aws/publish.sh --build-only <empty dir>     builds, uploads nothing
set -euo pipefail
cd "$(dirname "$0")/../.."

# The first address. The pages choose by the address they are opened at (apps/admin/src/config.ts);
# at this one they use the server's first name.
SITE=couchcrawl.derschweigert.de
WEB_BUCKET=crawl-web-couchcrawl
DEPLOY_BUCKET=crawl-deploy-couchcrawl

if [ "${1:-}" = --build-only ]; then
  mkdir -p "$2"
  out=$(cd "$2" && pwd)
else
  : "${VITE_START_URL:?the start function URL is not set}"
  out=$(mktemp -d)
  trap 'rm -rf "$out"' EXIT
fi
# Pages, server and account function say which release they are; release.mjs compares them.
RELEASE=$(git rev-parse HEAD)
export RELEASE
# What people call it, for the counts of failures: the release's tag, or the commit's first characters.
VERSION=${VERSION:-${RELEASE:0:7}}
export VITE_VERSION="$VERSION"
protocol=$(sed -n 's/^export const PROTOCOL_VERSION = \([0-9]*\);$/\1/p' packages/protocol/src/version.ts)
[ -n "$protocol" ] || { echo "packages/protocol/src/version.ts has no version" >&2; exit 1; }
export VITE_SERVER_URL="${VITE_SERVER_URL:-https://game.$SITE}"

# The game's build is two vite runs, so an --outDir would reach only the second: copy instead.
npm run build -w @couch-crawl/game
mkdir -p "$out/site/play"
cp -R apps/game/dist/. "$out/site/play/"
# The test with compressed art (M1-33): only when asked for, and smaller for the way there.
# For computers and for phones.
compressed="bc7 etc2"
for kind in $compressed; do
  packed="$out/site/play/assets/$kind"
  if [ "${VITE_COMPRESSED:-}" != 1 ]; then
    rm -rf "$packed"
    continue
  fi
  [ -f "$packed/atlas.$kind" ] || { echo "VITE_COMPRESSED=1 but tools/art/compress.py has not run" >&2; exit 1; }
  node -e '
    const fs = require("fs"), zlib = require("zlib"), dir = process.argv[1];
    for (const name of fs.readdirSync(dir)) {
      const data = fs.readFileSync(`${dir}/${name}`);
      const params = { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 };
      fs.writeFileSync(`${dir}/${name}`, zlib.brotliCompressSync(data, { params }));
    }' "$packed"
done
# The phone page (docs/specs/phone.md) has an address of its own and everything else from /play/.
mkdir -p "$out/site/playphone"
sed 's|<head>|<head><base href="../play/" />|' "$out/site/play/playphone.html" > "$out/site/playphone/index.html"
grep -q '<base href="../play/" />' "$out/site/playphone/index.html"
rm "$out/site/play/playphone.html"
# The website has no build step.
cp -R apps/site/{index.html,story.html,app-support.html,app-privacy.html,robots.txt,sitemap.xml,wickwardens-it.pdf,de,site.css,story.css,app.css,fonts,img,video} "$out/site/"
# Says that this release knows the new address: setup_domain.py switches only then.
cp infra/aws/address.txt "$out/site/"
echo "{\"release\":\"$RELEASE\",\"protocol\":$protocol}" > "$out/site/release.json"
# Lets the links of sessions open the team lead's app, once apps/mobile/links.json names it.
node apps/mobile/tools/association.mjs "$out/site/.well-known"
npm run build -w @couch-crawl/admin -- --outDir "$out/site/admin" --emptyOutDir
for page in index.html story.html robots.txt sitemap.xml de/index.html de/story.html app-support.html app-privacy.html de/app-support.html de/app-privacy.html wickwardens-it.pdf de/wickwardens-it.pdf video/montage.mp4 play/index.html play/gallery.html playphone/index.html admin/index.html; do
  [ -f "$out/site/$page" ] || { echo "the build has no $page" >&2; exit 1; }
done
if [ -n "${VITE_ACCOUNT_URL:-}" ]; then
  for page in admin/account.html admin/operator.html admin/overview.html admin/check.html; do
    [ -f "$out/site/$page" ] || { echo "the build has no $page" >&2; exit 1; }
  done
  infra/aws/build_account.sh "$out/account.zip"
else
  echo "VITE_ACCOUNT_URL is not set: no account pages, the account function stays as it is"
  echo "WARNING: the website links to admin/account.html, which this build does not have"
fi

# The server and the mail program as one file each: nothing to install on the machine. esbuild comes with vite and tsx.
# They run on Node.js 24. The target stays node22 as long as setup.sh may fall back to that.
mkdir -p "$out/server"
node_modules/.bin/esbuild server=services/game/src/main.ts mail=services/game/src/mailMain.ts \
  --bundle --platform=node --format=esm --target=node22 \
  --outdir="$out/server" --out-extension:.js=.mjs \
  --external:bufferutil --external:utf-8-validate \
  "--define:process.env.RELEASE=\"$RELEASE\"" \
  "--define:process.env.VERSION=\"$VERSION\"" \
  "--banner:js=import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);"
cp infra/aws/server/{setup.sh,voice.sh,crawl-idle,crawl-stay,crawl-park,crawl-voice-cert,Caddyfile,crawl-game.service,crawl-mail.service,crawl-front.service,crawl-voice.service,caddy.service} "$out/server/"
COPYFILE_DISABLE=1 tar -czf "$out/server.tar.gz" -C "$out/server" .

[ "${1:-}" = --build-only ] && exit 0

# The function first: new pages may call what only its new program has. Its answer holds the
# function's settings, secrets among them: it goes nowhere.
if [ -n "${VITE_ACCOUNT_URL:-}" ]; then
  aws lambda update-function-code --function-name crawl-account \
    --zip-file "fileb://$out/account.zip" >/dev/null
  echo "account function updated"
fi
aws s3 cp "$out/server.tar.gz" "s3://$DEPLOY_BUCKET/server.tar.gz"
# The compressed art first: the new page asks for it.
for kind in $compressed; do
  packed="$out/site/play/assets/$kind"
  [ -d "$packed" ] || continue
  # Brotli on the way; the browser unpacks it by itself.
  aws s3 cp --recursive "$packed" "s3://$WEB_BUCKET/play/assets/$kind/" --cache-control "public, max-age=60" \
    --content-encoding br --content-type application/octet-stream
done
aws s3 cp --recursive "$out/site" "s3://$WEB_BUCKET/" --cache-control "public, max-age=60" \
  --exclude "play/assets/bc7/*" --exclude "play/assets/etc2/*" --exclude "video/*.mp4" --exclude address.txt --exclude release.json --exclude ".well-known/*"
# Phones want them as JSON, and one has no ending to guess from.
if [ -d "$out/site/.well-known" ]; then
  aws s3 cp --recursive "$out/site/.well-known" "s3://$WEB_BUCKET/.well-known/" \
    --cache-control "public, max-age=60" --content-type application/json
fi
# Named, not guessed: a phone plays nothing that comes with another type.
aws s3 cp --recursive "$out/site/video" "s3://$WEB_BUCKET/video/" --cache-control "public, max-age=60" \
  --exclude "*" --include "*.mp4" --content-type video/mp4
# S3 has no index pages below the root: an object named "admin/" answers /admin/.
for folder in admin play playphone de; do
  aws s3api put-object --bucket "$WEB_BUCKET" --key "$folder/" --body "$out/site/$folder/index.html" \
    --content-type "text/html; charset=utf-8" --cache-control "public, max-age=60" >/dev/null
done
# Last: by now everything of this release is up.
aws s3 cp "$out/site/release.json" "s3://$WEB_BUCKET/release.json" --cache-control "public, max-age=60"
aws s3 cp "$out/site/address.txt" "s3://$WEB_BUCKET/address.txt" --cache-control "public, max-age=60"
if [ -n "${DISTRIBUTION_ID:-}" ]; then
  aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION_ID" --paths "/*" >/dev/null
fi
echo "published https://$SITE/"
