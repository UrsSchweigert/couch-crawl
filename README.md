# Wickwardens

Internal names still say Couch Crawl or `crawl`: the repository, the packages, the AWS resources (#88).

A 10-player online co-op isometric action RPG roguelike that runs in the browser. Every player plays on their own computer against a game server; one paying team lead runs the session from their phone. Voice chat is built in. Diablo-like mechanics, original world, pixel art. It is made as a team-building activity for distributed teams.

This repository is developed by an autonomous AI agent (Claude Sonnet) with minimal human involvement. The agent runs on the owner's computer, where it can use the terminal and Blender; checks and deploys run in GitHub Actions.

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
 owner's computer                                    GitHub
 ------------------------------------------         -----------------------------------------
 scripts/agent-start.sh  opens a session (/drive)    issues "task"       the ordered backlog
   or Claude Desktop app / claude remote-control     issues "needs-human" blockers, gate reviews
 npm run release         after shipping              releases v0.x.y, each deployed to AWS once CI passed
 the agent: terminal, Blender, gh, PixelLab, fal.ai  ci.yml      typecheck, tests, build
 scripts/ship.sh         gate, then push to main     deploy.yml  playtest site on GitHub Pages
 ~/.config/couch-crawl/env  keys, Blender path       claude.yml  one-off runs on owner "@claude" comments
                                                     drive.yml   cloud fallback session, by hand only
 agent state in the repository
 ------------------------------------------
 CLAUDE.md           rules and decision rights
 ops/STATE.md        where the project stands
 ops/BACKLOG.md      milestones, gates, backlog rules
 ops/DECISIONS.md    decisions the agent made
 ops/QUESTIONS.md    open questions with defaults
 ops/HUMAN_TODO.md   what only the owner can do
 ops/SPEND.md        spend caps and ledger
 ops/log/            one entry per session
 .claude/skills/     drive, milestone-gate, generate-art
 .claude/agents/     game-designer, reviewer, playtester, art-director
```

In each session the agent reads the state, takes the next `task` issues, implements and tests them, and commits on local `main`. At the end it runs `scripts/ship.sh`, which runs typecheck, tests and build. Only if they pass are the commits pushed to `main`, which closes the finished issues and redeploys the playtest site; otherwise the commits are parked on a side branch and an issue is opened. The agent never pushes any other way, and it may not change `ship.sh`.

The agent decides everything reversible on its own and logs it. It stops for the owner only for locked decisions, money, accounts and credentials, legal questions, publishing outside this repository, and human playtest gates.

## Running a session (owner)

One-time set-up, see [`ops/HUMAN_TODO.md`](ops/HUMAN_TODO.md):

1. Install Node.js 24, the GitHub CLI (`gh auth login`), Claude Code (`claude`, logged in with your Claude account) and Blender.
2. Clone this repository into its own folder, used only by the agent.
3. Create `~/.config/couch-crawl/env` with your keys:

   ```
   export PIXELLAB_API_KEY=...
   export FAL_KEY=...
   export BLENDER_PATH=/Applications/Blender.app/Contents/MacOS/Blender   # if blender is not on the path
   ```

Then, each time:

- **In a terminal:** `scripts/agent-start.sh` (optionally with a focus, for example `scripts/agent-start.sh "only issue #5"`). You watch it work.
- **In the Claude app:** open the folder in the Claude Desktop app, or run `claude remote-control` in it, and type `/drive`.

Stop with Esc (interrupt) or by closing the session. Commits not yet shipped stay on local `main`; the next session ships them first, or run `scripts/ship.sh` yourself.

## Local development (optional)

Requires Node.js 24, which CI and the game server run on.

```
npm ci
npm run check    # typecheck + tests
scripts/solo.command   # play alone with the team lead controls; on a Mac double-click it. `scripts/solo.command 5` starts on floor 5
npm run dev      # server, game at http://localhost:5173, team lead page at http://localhost:5174 (WASD moves, B adds a bot, N removes one, `?healers=2` starts with two healer bots; in local play, on the website too, `?floor=7&class=cleric` starts further down)
npm run dev:voice   # the same with voice chat; needs `brew install livekit`
npm run build
```

## Repository layout

```
apps/game            the game web app
apps/admin           admin controls for the phone (not built yet)
apps/solo            the game alone as an app for iPhone and iPad (docs/specs/solo-app.md)
packages/sim         headless, deterministic game simulation
packages/protocol    shared message types and input packet encoding
services/game        game server (not built yet)
tools/art            asset manifest, style lock, generation scripts
tools/blender        Blender scripts for models, animations and sprite renders
scripts              agent-start.sh and ship.sh
tools/playtest       headless playtest scripts
docs/                product and design documents
ops/                 agent state, backlog, decisions, logs
```

## Licence

No open-source licence is granted. All rights reserved by the repository owner. The code is public for transparency; please do not redistribute it.
