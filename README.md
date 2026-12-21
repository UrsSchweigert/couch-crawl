# Couch Crawl (working title)

A 10-player online co-op isometric action RPG roguelike that runs in the browser. Every player plays on their own computer against a game server; one paying team lead runs the session from their phone. Voice chat is built in. Diablo-like mechanics, original world, pixel art. It is made as a team-building activity for distributed teams.

This repository is developed by an autonomous AI agent (Claude Sonnet, running in GitHub Actions) with minimal human involvement. Everything runs in the cloud: implementation, tests, builds, art generation and deploys.

## Status

Foundation stage. A verified baseline exists (simulation core, input protocol, a Phaser game page that draws up to 10 heroes). See [`ops/STATE.md`](ops/STATE.md) and [`ops/BACKLOG.md`](ops/BACKLOG.md).

## Documents

| Document | Content |
| --- | --- |
| [Game brief](docs/01-game-brief.md) | Concept, pillars, core loop, mechanics, 10-player design, admin app, scope |
| [Business proposal](docs/02-business-proposal.md) | Opportunity, audience, competitors, go-to-market, budget, milestones |
| [System design](docs/03-system-design.md) | Stack, roles, networking, simulation, art pipeline, AWS, testing |
| [Monetization](docs/04-monetization.md) | What is sold, what is not, unit economics, scenarios |
| [Asset generation](docs/06-asset-generation.md) | How art, sound, music, speech, texts and marketing material are generated |
| [Risks and open questions](docs/05-risks-and-open-questions.md) | Risks, defaults for open questions, sources |
| [Locked decisions](docs/decisions.md) | What the agent may not change |

## How the agent works

```
 owner: issues, @claude comments, secrets           GitHub Actions
 ------------------------------------------         -----------------------------------------
 ops/HUMAN_TODO.md   what only the owner can do      drive.yml   scheduled agent session (/drive)
 ops/QUESTIONS.md    open questions with defaults                 agent commits, workflow gates and pushes
 issues "needs-human" blockers and gate reviews      ci.yml      typecheck, tests, build
                                                      deploy.yml  playtest site on GitHub Pages
 agent state                                          claude.yml  one-off runs on owner "@claude" comments
 ------------------------------------------
 CLAUDE.md           rules and decision rights
 ops/STATE.md        where the project stands
 ops/BACKLOG.md      milestones, gates, backlog rules
 issues "task"       the ordered backlog
 ops/DECISIONS.md    decisions the agent made
 ops/SPEND.md        spend caps and ledger
 ops/log/            one entry per run
 .claude/skills/     drive, milestone-gate, generate-art
 .claude/agents/     game-designer, reviewer, playtester, art-director
```

Each run of `drive.yml`: the agent reads the state, takes the next `task` issue, implements and tests it, commits locally, and updates the state. The workflow then runs typecheck, tests and build again. Only if they pass are the commits pushed to `main` and the playtest site redeployed; otherwise the commits are parked on a side branch and an issue is opened.

The agent decides everything reversible on its own and logs it. It stops for the owner only for locked decisions, money, accounts and credentials, legal questions, publishing outside this repository, and human playtest gates.

## Setup (owner, about 10 minutes, all in the browser)

See [`ops/HUMAN_TODO.md`](ops/HUMAN_TODO.md). In short:

1. Install the [Claude GitHub App](https://github.com/apps/claude) on this repository.
2. Add a model credential as a repository secret: `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN`.
3. Enable GitHub Pages with source "GitHub Actions".
4. Optional now, needed later: secrets `AGENT_PUSH_TOKEN`, `PIXELLAB_API_KEY`, `FAL_KEY`.
5. Actions, "Drive (autonomous agent)", Run workflow. After that it runs on its schedule.

Pause the agent at any time by setting the repository variable `AGENT_PAUSED` to `true`.

## Local development (optional)

Requires Node 22.

```
npm ci
npm run check    # typecheck + tests
npm run dev      # host at http://localhost:5173 (WASD moves hero 1, B adds a bot, N removes one)
npm run build
```

## Repository layout

```
apps/host            the game web app (to be renamed apps/game)
apps/admin           admin controls for the phone (not built yet)
packages/sim         headless, deterministic game simulation
packages/protocol    shared message types and input packet encoding
services/game        game server (not built yet)
tools/art            asset manifest, style lock, generation scripts
tools/playtest       headless playtest scripts
docs/                product and design documents
ops/                 agent state, backlog, decisions, logs
```

## Licence

No open-source licence is granted. All rights reserved by the repository owner. The code is public for transparency; please do not redistribute it.
