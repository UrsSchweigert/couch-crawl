#!/usr/bin/env bash
# Builds the account service's function as a zip: one program and the two invoice fonts. Used by
# create.py and publish.sh. The AWS SDK is left out: the Lambda runtime brings it.
#
#   infra/aws/build_account.sh <zip to write>
set -euo pipefail
mkdir -p "$(dirname "$1")"
zipfile=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

node_modules/.bin/esbuild index=services/account/src/lambda.ts \
  --bundle --platform=node --format=esm --target=node22 \
  --outdir="$work" --out-extension:.js=.mjs '--external:@aws-sdk/*'
cp node_modules/dejavu-fonts-ttf/ttf/{DejaVuSans,DejaVuSans-Bold}.ttf "$work/"
rm -f "$zipfile"
(cd "$work" && zip -q -X "$zipfile" index.mjs ./*.ttf)
