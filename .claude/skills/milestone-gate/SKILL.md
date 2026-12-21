---
name: milestone-gate
description: Check whether the current milestone's gate is met, write a gate report, and prepare the next milestone's backlog. Use when a milestone has no open tasks left.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, Task, Agent
---

# Milestone gate

1. Read the gate for the current milestone in `ops/BACKLOG.md` and `docs/02-business-proposal.md`.
2. Split the gate into checks you can measure automatically (tests, frame time in a headless or Playwright run, packet sizes, bot sessions) and checks that need humans (fun, feel, real internet connections between households, the admin page on a real phone).
3. Run the automatic checks. Ask the `playtester` subagent for numbers where useful.
4. Write `ops/gates/<milestone>.md`: each check, its result, evidence (command and output summary), and what humans still need to verify, with exact instructions and the playtest URL.
5. If automatic checks fail, create `task` issues for the fixes in the current milestone and stop here.
6. If they pass, open one issue labelled `needs-human` titled `Gate review: <milestone>` that links the report and lists the human checks. You cannot declare the gate passed yourself.
7. While waiting, detail the next milestone: split its `outline` issue into `task` issues with acceptance criteria and ordered ids, close the outline issue, and start on tasks that do not depend on the gate result. Record that you did so in `ops/STATE.md`.
