#!/bin/sh
# Xcode Cloud runs this after it has cloned the repository; it has to lie beside App.xcodeproj.
# It makes the smaller pictures for phones, builds the app's pages, and puts them into the project;
# git holds none of the three. There is nothing to set: the app knows no address and no key.
set -eu

export HOMEBREW_NO_AUTO_UPDATE=1
brew install node@24 python@3.13
PATH="$(brew --prefix node@24)/bin:$PATH"
export PATH

cd "$(dirname "$0")/../../../../.."
PYTHON="$(brew --prefix python@3.13)/bin/python3.13" apps/solo/tools/art.sh
# As on GitHub: no package runs a script of its own while it is installed.
npm ci --ignore-scripts
npm run build:app -w @couch-crawl/solo
cd apps/solo
npx cap sync ios
