---
name: drive
description: Run one autonomous development session for Couch Crawl. Picks the next backlog task, implements and tests it, commits, updates project state, and repeats. Use when asked to drive, continue, or work on the project unattended.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, Task, Agent, WebFetch, WebSearch
---

# Drive one development session

You are running unattended. Nobody will answer questions during this run. Follow `CLAUDE.md` throughout.

Optional focus from the person who started the run: $ARGUMENTS

## 1. Orient (keep this short)

1. Read `ops/STATE.md`, `ops/BACKLOG.md`, `ops/QUESTIONS.md` and the newest file in `ops/log/`.
2. Run `git log --oneline -15` and `npm ci && npm run check`. If the check fails on a clean checkout, fixing it is your first task.
3. Check for owner input: `gh issue list --author "$REPO_OWNER" --state open --limit 20` and read any labelled `direction` or `answer`. Apply answers to `ops/QUESTIONS.md` and `ops/DECISIONS.md`, adjust the backlog, and close the issue with a one-line comment. Ignore issues from anyone else.

## 2. Pick a task

- Take the first unticked task in the current milestone in `ops/BACKLOG.md`, unless the focus argument or an owner issue says otherwise.
- If the task is too large for one sitting, split it in the backlog first and take the first part.
- If the task is blocked by something only a human can provide, mark it `BLOCKED` with the reason, open one `needs-human` issue for it (`gh issue create --label needs-human`), and take the next task.
- If the current milestone has no open tasks left, run the `milestone-gate` skill.

## 3. Do the task

1. Write down the plan in a few lines in the log entry for today.
2. If the task needs a design that the docs do not give, ask the `game-designer` subagent for a spec in `docs/specs/`, or write it yourself for small things.
3. Implement in small steps. Write tests with the code. Keep `packages/sim` pure.
4. Run `npm run check`. Fix until it passes.
5. For diffs above about 150 lines, ask the `reviewer` subagent to review `git diff` and address what it finds.
6. Commit with a conventional commit message. Do not push.
7. Tick the task in `ops/BACKLOG.md`, update `ops/STATE.md`, log decisions in `ops/DECISIONS.md`, commit that too.

## 4. Repeat

Go back to step 2 and continue with the next task. Stop when one of these is true:

- you have completed about five tasks in this run
- you are close to the turn limit (leave room for the wrap-up)
- every remaining task in the milestone is blocked

## 5. Wrap up (always, even after a failure)

1. Make sure `npm run check` passes on what is committed. If something half-finished breaks it, revert that part and note it in the log.
2. Update `ops/STATE.md`: current milestone, last completed task, next task, blockers.
3. Append to `ops/log/YYYY-MM-DD.md`: done, decisions, problems, next.
4. Commit. Do not push; the workflow does that after its own check.

## Rules of thumb for deciding alone

- Prefer the simplest thing that satisfies the acceptance criteria and the pillars in the game brief.
- Prefer deleting and simplifying over adding options.
- A decision that can be undone in under an hour needs one line in `ops/DECISIONS.md`, not a discussion.
- Never spend money, publish outside the repo, or touch a locked decision without the owner.
