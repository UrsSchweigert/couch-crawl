#!/usr/bin/env bash
# Play alone on your own computer: starts the game server and the pages and opens a new session
# with the team lead controls beside the game. Double-click it on a Mac, or run it in a terminal.
# A floor to start on may be given: scripts/solo.command 5
# `compressed` tries compressed art and a loading screen: scripts/solo.command 9 compressed
# Ctrl+C or closing the window stops everything.
cd "$(dirname "$0")/.." || exit 1
# Also after a pull that brought new packages, or the game server does not start.
if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  npm ci || exit 1
fi

url="http://localhost:5173/?online"
for arg in "$@"; do
  if [ "$arg" = compressed ]; then
    # Compressed copies beside the original art, made with two Python packages of their own.
    venv=.agent-runs/venv
    [ -x $venv/bin/pip ] || python3 -m venv $venv || exit 1
    $venv/bin/python -c "import etcpak, PIL" 2>/dev/null || $venv/bin/pip install -q etcpak pillow || exit 1
    echo "Compressing the art. The first time this takes a few minutes."
    $venv/bin/python tools/art/compress.py || exit 1
    url="$url&compressed"
  else
    url="$url&floor=$arg"
  fi
done
(
  # Both must answer: the page gives up for good if the game server is not there yet.
  for _ in $(seq 60); do
    sleep 1
    curl -fs -o /dev/null http://127.0.0.1:8787/health || continue
    curl -fs -o /dev/null http://localhost:5173/ || continue
    if command -v open >/dev/null; then open "$url"; else xdg-open "$url"; fi
    exit
  done
  echo "The game did not start within a minute. Look above for a red [server] or [game] line."
) &

exec npm run dev
