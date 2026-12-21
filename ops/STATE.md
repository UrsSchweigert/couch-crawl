# Project state

Updated at the end of every agent run. Keep it under one screen.

- **Current milestone:** M0 Foundation
- **Last completed task:** M0-4 Host renders the simulation with Phaser
- **Next task:** M0-5 Verify the workflows on the first real run
- **Playtest URL:** not deployed yet (GitHub Pages; see `ops/HUMAN_TODO.md`)
- **Blockers:** none for M0. Later: AWS account (needed for the M1 human gate), PixelLab and fal.ai secrets, payment account, Apple and Google Play setup (see `ops/HUMAN_TODO.md`)

## Premise change on 2026-12-21

The owner replaced the couch premise (TV host, iPhone controllers) in one session. The product is now an online browser game sold as team building for distributed teams: a game server on AWS runs the simulation, every player is a client in a desktop browser, the team lead controls the session from a phone (web page or Capacitor app), voice and video are built in, and a session costs about 99 EUR. See the revision history in `docs/decisions.md`. Docs and backlog are rewritten; code is not yet (task M0-8).

## What exists

- `packages/protocol`: 16-byte input packet, button flags, player colours, tests
- `packages/sim`: seeded RNG, fixed-tick world, up to 10 heroes moving in an arena, determinism tests
- `apps/host`: Phaser 4 page that runs and draws the simulation; keyboard hero plus bots. Becomes the game app (client of the game server, plus local mode)
- Workflows: `ci.yml`, `drive.yml` (the autonomous agent), `claude.yml` (owner mentions), `deploy.yml` (GitHub Pages)

## What does not exist yet

Game server, transport, snapshots, client prediction, admin page, voice and video, accounts, payment, combat, enemies, rooms, art, sound, anything on AWS, anything native.
