#!/usr/bin/env bash
# Start an agent session on the owner's computer, in this terminal.
#
# Checks the tools, loads the keys, brings local main up to date and opens
# Claude Code with /drive. You watch it work and can step in at any time. At the
# end of the session the agent runs scripts/ship.sh, which gates and pushes.
#
# Usage:   scripts/agent-start.sh [focus text]
# Stop:    Esc interrupts the agent, Ctrl+C twice ends the session. Commits not
#          yet shipped stay on local main; run scripts/ship.sh to ship them.
#
# Keys and settings: ~/.config/couch-crawl/env (outside the repository) or .env
# in the clone (gitignored):
#   export PIXELLAB_API_KEY=...
#   export FAL_KEY=...
#   export BLENDER_PATH=/Applications/Blender.app/Contents/MacOS/Blender
#   export AGENT_MODEL=sonnet                  # optional
#   export AGENT_PERMISSION_MODE=acceptEdits   # optional: default, acceptEdits, auto
#
# Watching from the Claude app instead of this terminal: open this folder in the
# Claude Desktop app, or run `claude remote-control` here, and type /drive.

set -uo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "Run this inside the couch-crawl clone."; exit 1; }
cd "$REPO_ROOT"

CONFIG="${COUCH_CRAWL_ENV:-$HOME/.config/couch-crawl/env}"
# shellcheck disable=SC1090
[ -f "$CONFIG" ] && . "$CONFIG"
# The clone's own .env (gitignored, plain KEY=value lines) works too and wins.
# shellcheck disable=SC1091
if [ -f "$REPO_ROOT/.env" ]; then set -a; . "$REPO_ROOT/.env"; set +a; fi

ok=1
for cmd in git node npm claude gh; do
  command -v "$cmd" >/dev/null || { echo "Missing: $cmd"; ok=0; }
done
[ "$ok" = 1 ] || exit 1
gh auth status >/dev/null 2>&1 || { echo "gh is not logged in: run 'gh auth login'."; exit 1; }
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' || { echo "Node 22 or newer is needed."; exit 1; }

if [ -z "${BLENDER_PATH:-}" ]; then
  for candidate in "$(command -v blender 2>/dev/null)" \
                   /Applications/Blender.app/Contents/MacOS/Blender \
                   /snap/bin/blender /usr/bin/blender; do
    if [ -n "$candidate" ] && [ -x "$candidate" ]; then BLENDER_PATH="$candidate"; break; fi
  done
fi
if [ -n "${BLENDER_PATH:-}" ] && [ -x "$BLENDER_PATH" ]; then
  export BLENDER_PATH
  echo "Blender: $("$BLENDER_PATH" --version 2>/dev/null | head -1)"
else
  unset BLENDER_PATH
  echo "Blender not found; tasks that need it are skipped. Set BLENDER_PATH in $CONFIG."
fi
[ -n "${PIXELLAB_API_KEY:-}" ] || echo "PIXELLAB_API_KEY is not set; art tasks use placeholders."
[ -n "${FAL_KEY:-}" ] || echo "FAL_KEY is not set; fal.ai tasks use fallbacks."

git checkout -q main || exit 1
git fetch -q origin main || { echo "Could not fetch origin/main."; exit 1; }
if [ -n "$(git log --oneline origin/main..main)" ]; then
  echo "Local main has commits that are not shipped yet:"
  git log --oneline origin/main..main
  echo "Run scripts/ship.sh first, or let the agent ship them at the end of this session."
fi
if git merge-base --is-ancestor main origin/main; then
  git merge -q --ff-only origin/main
fi
npm ci --silent || { echo "npm ci failed."; exit 1; }

# The agent works as the restricted AWS user, never as whoever is logged in. Without
# that profile its AWS calls fail.
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
export AWS_PROFILE=crawl-agent

export REPO_OWNER="$(gh repo view --json owner --jq .owner.login)"
export AGENT_LOCAL=1
exec claude --model "${AGENT_MODEL:-sonnet}" \
  --permission-mode "${AGENT_PERMISSION_MODE:-acceptEdits}" \
  "/drive ${*:-}"
