# Project state

Updated at the end of every agent run. Keep it under one screen.

- **Current milestone:** M0 Foundation
- **Last completed task:** M0-4 Host renders the simulation with Phaser
- **Next task:** M0-5 Verify the workflows on the first real run
- **Playtest URL:** not deployed yet (GitHub Pages; see `ops/HUMAN_TODO.md`)
- **Blockers:** none for M0. Later: AWS account, PixelLab and fal.ai secrets, Apple and Google Play setup (see `ops/HUMAN_TODO.md`)

## Premise change on 2026-12-21

The owner replaced the couch premise (TV host, iPhone controllers) with an online browser game: every player on their own computer, the admin's game tab is the authority, the admin's phone runs an admin app (web first, Capacitor in Beta). The market is team building for distributed teams; buyers are team leads in large companies (see `docs/02-business-proposal.md`). Docs, locked decisions and the backlog are revised; code is not yet (task M0-8).

## What exists

- `packages/protocol`: 16-byte input packet, button flags, player colours, tests
- `packages/sim`: seeded RNG, fixed-tick world, up to 10 heroes moving in an arena, determinism tests
- `apps/host`: Phaser 4 page that runs and draws the simulation; keyboard hero plus bots. Becomes the game app with host and client roles
- Workflows: `ci.yml`, `drive.yml` (the autonomous agent), `claude.yml` (owner mentions), `deploy.yml` (GitHub Pages)

## What does not exist yet

Voice and video chat (D9, planned for M2), host and client roles, transport, snapshots, client prediction, admin page, relay, combat, enemies, rooms, art, sound, anything on AWS, anything native.
