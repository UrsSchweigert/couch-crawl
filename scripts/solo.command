#!/usr/bin/env bash
# Play alone on your own computer: starts the game server and the pages and opens a new session
# with the team lead controls beside the game. Double-click it on a Mac, or run it in a terminal.
# A floor to start on may be given: scripts/solo.command 5
# Ctrl+C or closing the window stops everything.
cd "$(dirname "$0")/.." || exit 1
[ -d node_modules ] || npm ci || exit 1

url="http://localhost:5173/?online${1:+&floor=$1}"
(
  for _ in $(seq 60); do
    sleep 1
    curl -fs -o /dev/null http://localhost:5173/ || continue
    if command -v open >/dev/null; then open "$url"; else xdg-open "$url"; fi
    exit
  done
  echo "The game did not start within a minute. Open $url yourself once it has."
) &

exec npm run dev
