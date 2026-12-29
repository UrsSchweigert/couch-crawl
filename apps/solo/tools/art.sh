#!/bin/sh
# The art at half the size and compressed for phones (tools/art/compress.py), which git does not hold:
# for GitHub and Xcode Cloud, with the two Python packages it needs in a place of their own.
# PYTHON=<program>: with this one; Apple's own is too old for the packages.
set -eu
cd "$(dirname "$0")/../../.."
venv="$(mktemp -d)/venv"
"${PYTHON:-python3}" -m venv "$venv"
"$venv/bin/pip" install -q etcpak==0.9.15 pillow==13.0.0
"$venv/bin/python" tools/art/compress.py etc2
