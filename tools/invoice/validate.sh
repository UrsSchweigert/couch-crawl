#!/usr/bin/env bash
# Checks the sample e-invoices with the Mustang project's validator (PDF/A-3 by veraPDF, the XML by
# the EN 16931 schema and rules). Needs Java and a copy of Mustang-CLI, which is not in the
# repository (Apache 2.0, about 60 MB, from Maven Central):
#   https://repo1.maven.org/maven2/org/mustangproject/Mustang-CLI/2.27.0/Mustang-CLI-2.27.0.jar
#   SHA-1 c2c880c6dc509062366e8e461684dd8a6b24a14b
#
#   tools/invoice/validate.sh <path to the jar>
set -euo pipefail
jar=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
cd "$(dirname "$0")/../.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
npx tsx tools/invoice/sample.ts "$out"
for pdf in "$out"/*.pdf; do
  echo "== $(basename "$pdf")"
  java -jar "$jar" --action validate --no-notices --source "$pdf"
done
