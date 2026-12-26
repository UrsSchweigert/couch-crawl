#!/bin/sh
# Xcode Cloud runs this after it has cloned the repository; it has to lie beside App.xcodeproj.
# It builds the app's pages and puts them into the project, which git does not hold.
# The workflow's environment in App Store Connect gives the two addresses. Neither is a secret.
set -eu
: "${VITE_ACCOUNT_URL:?set it in the Xcode Cloud workflow: the account service address}"
: "${VITE_SERVER_URL:?set it in the Xcode Cloud workflow: the game server address}"

export HOMEBREW_NO_AUTO_UPDATE=1
brew install node@24
PATH="$(brew --prefix node@24)/bin:$PATH"
export PATH

cd "$(dirname "$0")/../../../../.."
# As on GitHub: no package runs a script of its own while it is installed.
npm ci --ignore-scripts
npm run build -w @couch-crawl/mobile
cd apps/mobile
npx cap sync ios
