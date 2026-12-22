#!/usr/bin/env bash
# The gate between the agent and main. The agent runs this at the end of every
# session; the owner can run it too.
#
# It takes the commits on local main that are not on origin/main, runs the gate
# (typecheck, tests, build) and pushes them to main. If the gate fails or the
# push is rejected, it parks the commits on a side branch, opens a needs-human
# issue and resets local main to origin/main.
#
# The agent may run this script but must never change it (CLAUDE.md rule 5).
# The script refuses to run if its own content differs from origin/main.
#
# Exit codes: 0 pushed or nothing to push, 1 parked, 2 refused.

set -uo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "ship: run this inside the couch-crawl clone."; exit 2; }
cd "$REPO_ROOT"
mkdir -p .agent-runs
RUN_ID="$(date -u +%Y%m%d-%H%M%S)"
LOG=".agent-runs/ship-$RUN_ID.log"
say() { echo "[ship] $*" | tee -a "$LOG"; }

# ---- Preconditions --------------------------------------------------------------
BRANCH_NOW="$(git rev-parse --abbrev-ref HEAD)"
if [ "$BRANCH_NOW" != main ]; then
  say "Refused: ship.sh works on local main, but the current branch is $BRANCH_NOW."
  exit 2
fi
if ! git fetch -q origin main 2>>"$LOG"; then
  say "Refused: could not fetch origin/main. Check the network and git login."
  exit 2
fi
if [ -n "$(git diff origin/main -- scripts/ship.sh)" ] || [ -n "$(git status --porcelain -- scripts/ship.sh)" ]; then
  say "Refused: scripts/ship.sh differs from origin/main. Only the owner changes it."
  exit 2
fi

START_SHA="$(git rev-parse origin/main)"
if ! git merge-base --is-ancestor "$START_SHA" HEAD; then
  say "Local main does not contain origin/main; rebasing onto it first."
  STASHED_PRE=0
  [ -n "$(git status --porcelain)" ] && git stash push --include-untracked -q -m "ship $RUN_ID pre-rebase" && STASHED_PRE=1
  if ! git rebase -q origin/main 2>>"$LOG"; then
    git rebase --abort 2>/dev/null
    [ "$STASHED_PRE" = 1 ] && git stash pop -q
    say "Refused: the local commits do not rebase cleanly onto origin/main. Resolve by hand."
    exit 2
  fi
  [ "$STASHED_PRE" = 1 ] && git stash pop -q
fi

AHEAD="$(git rev-list --count "$START_SHA"..HEAD)"
if [ "$AHEAD" = 0 ]; then
  say "Nothing to ship: local main equals origin/main."
  exit 0
fi
say "Commits to ship: $AHEAD"
git log --oneline "$START_SHA"..HEAD | tee -a "$LOG"

STASHED=0
if [ -n "$(git status --porcelain)" ]; then
  git stash push --include-untracked -q -m "ship $RUN_ID leftovers" && STASHED=1
  say "Uncommitted changes were stashed and are not shipped (see git stash list)."
fi

# ---- Gate ------------------------------------------------------------------------
gate() { { npm ci --silent && npm run check && npm run build; } >>"$LOG" 2>&1; }
GATE=success
gate || GATE=failure
say "Gate: $GATE"

# ---- Push, or park -----------------------------------------------------------------
if [ "$GATE" = success ]; then
  if git push -q origin HEAD:main 2>>"$LOG"; then
    say "Pushed to main."
    exit 0
  fi
  say "Push rejected; origin/main moved. Rebasing and running the gate again."
  if git pull -q --rebase origin main 2>>"$LOG" && gate && git push -q origin HEAD:main 2>>"$LOG"; then
    say "Pushed to main after rebase."
    exit 0
  fi
  GATE="push rejected"
fi

PARK="agent/parked-local-$RUN_ID"
if git push -q origin "HEAD:refs/heads/$PARK" 2>>"$LOG"; then
  WHERE="The commits are on branch \`$PARK\`."
  PARKED=1
else
  WHERE="Pushing a side branch failed too; the commits are still on local main on the owner's computer."
  PARKED=0
fi
TAIL="$(tail -n 40 "$LOG" | sed 's/^/    /')"
gh issue create --label needs-human \
  --title "Agent work could not be shipped ($RUN_ID)" \
  --body "Result: $GATE. $WHERE

Last lines of the gate log (\`.agent-runs/ship-$RUN_ID.log\` on the owner's computer):

$TAIL" >/dev/null 2>>"$LOG" || say "Could not open the issue (gh)."

if [ "$PARKED" = 1 ]; then
  git reset -q --keep "$START_SHA" 2>>"$LOG" || say "Local main still holds the commits."
fi
[ "$STASHED" = 1 ] && say "A stash is kept: git stash list"
say "Parked. $WHERE Last lines of the log:"
tail -n 25 "$LOG"
exit 1
