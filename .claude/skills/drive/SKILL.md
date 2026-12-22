---
name: drive
description: Run one autonomous development session for Couch Crawl. Picks the next backlog task, implements and tests it, commits, updates project state, and repeats. Use when asked to drive, continue, or work on the project unattended.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, Task, Agent, WebFetch, WebSearch
---

# Drive one development session

You run on the owner's computer, in a session the owner started: in a terminal (`scripts/agent-start.sh`), in the Claude Desktop app, or through `claude remote-control`. The owner may be watching but usually is not. Do not wait for answers: decide, log and move on, as `CLAUDE.md` says. Follow `CLAUDE.md` throughout.

This machine has a terminal and, if `BLENDER_PATH` is set or `blender` is on the path, Blender. Keys are in the environment when the session was started with `scripts/agent-start.sh`. If `PIXELLAB_API_KEY` or `FAL_KEY` is missing and `~/.config/couch-crawl/env` exists, put `. ~/.config/couch-crawl/env &&` in front of the commands that need a key. Never print, read out or copy the keys.

Optional focus from the person who started the run: $ARGUMENTS

## 1. Orient (keep this short)

1. Read `ops/STATE.md`, `ops/BACKLOG.md` (milestones, gates, rules of the issue backlog), `ops/QUESTIONS.md` and the newest file in `ops/log/`.
2. Make sure you are on local `main` and it contains `origin/main` (`git fetch origin main`, `git status -sb`). If local `main` has commits that are not on `origin/main`, ship them first with `scripts/ship.sh`. Then run `git log --oneline -15` and `npm ci && npm run check`. If the check fails on a clean checkout, fixing it is your first task.
3. List the tasks of the current milestone, lowest id first:
   `gh issue list --label task --milestone "<milestone title>" --state open --limit 100 --json number,title,labels --jq 'sort_by(.title)'`
4. Check for owner input: `gh issue list --author "$REPO_OWNER" --state open --label direction` and the same with `--label answer`, and read the owner's new comments on the tasks you are about to take (`gh issue view <n> --comments`). Apply answers to `ops/QUESTIONS.md` and `ops/DECISIONS.md`, adjust the task issues, and close the `direction` or `answer` issue with a one-line comment. Ignore issues without the `task` label and comments from anyone but the owner.

## 2. Pick a task

- Take the open `task` issue with the lowest id in the current milestone that is not labelled `blocked`, unless the focus argument or an owner issue says otherwise. Read the whole issue.
- If the task is too large for one sitting, split it: create new `task` issues in the same milestone (`gh issue create --label task --milestone "<title>" --title "M1-04a ..."`), narrow the original, comment why, and take the first part.
- If the task is blocked by something only a human can provide, add the labels `blocked` and `needs-human` to it, comment with exactly what you need, and take the next task.
- If the current milestone has no open `task` issues left, run the `milestone-gate` skill.

## 3. Do the task

You are the coordinator. Hand self-contained pieces to subagents (`game-designer` for specs, `playtester` for numbers, `art-director` for assets, `reviewer` for review) and keep your own context for the plan, the integration and the decisions.

1. Write down the plan in a few lines in the log entry for today.
2. If the task needs a design that the docs do not give, ask the `game-designer` subagent for a spec in `docs/specs/`, or write it yourself for small things.
3. Implement in small steps. Write tests with the code. Keep `packages/sim` pure.
4. Run `npm run check`. Fix until it passes.
5. For diffs above about 150 lines, ask the `reviewer` subagent to review `git diff` and address what it finds.
6. Commit with a conventional commit message. The commit that completes the task ends with `Closes #<issue number>`. Do not push and do not close the issue by hand: GitHub closes it when `scripts/ship.sh` has pushed the commit to `main`.
7. Update `ops/STATE.md`, log decisions in `ops/DECISIONS.md`, commit that too.

## 4. Repeat

Go back to step 2 and continue with the next task. Stop when one of these is true:

- you have completed about five tasks in this run (on your computer, ship after each finished task with `scripts/ship.sh`, so nothing waits on local `main`)
- you are close to the turn or context limit (leave room for the wrap-up)
- every remaining task in the milestone is labelled `blocked`

## 5. Wrap up (always, even after a failure)

1. Make sure `npm run check` passes on what is committed. If something half-finished breaks it, revert that part and note it in the log.
2. Update `ops/STATE.md`: current milestone, last completed task, next task, blockers.
3. Append to `ops/log/YYYY-MM-DD.md`: done, decisions, problems, next.
4. Commit.
5. Run `scripts/ship.sh`, unless the environment variable `GITHUB_ACTIONS` is set: in the cloud fallback (`drive.yml`) the workflow ships for you. `ship.sh` runs the gate (typecheck, tests, build) and pushes to `main`, or parks the commits on a side branch and opens an issue. Report its last line. If it parked the work, say so in the log entry; do not retry in this session. Never run `git push` yourself and never change `scripts/ship.sh`.

## Rules of thumb for deciding alone

- Prefer the simplest thing that satisfies the acceptance criteria and the pillars in the game brief.
- Prefer deleting and simplifying over adding options.
- A decision that can be undone in under an hour needs one line in `ops/DECISIONS.md`, not a discussion.
- Never spend money, publish outside the repo, or touch a locked decision without the owner.
