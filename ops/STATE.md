# Project state

Updated at the end of every agent run. Keep it under one screen.

- **Current milestone:** M0 Foundation
- **Last completed task:** M0-4 Host renders the simulation with Phaser
- **Next task:** M0-5 Verify the workflows on the first real run
- **Playtest URL:** not deployed yet (GitHub Pages; see `ops/HUMAN_TODO.md`)
- **Blockers:** none for M0. Later: AWS account, PixelLab and fal.ai secrets, Apple setup (see `ops/HUMAN_TODO.md`)

## What exists

- `packages/protocol`: 16-byte input packet, button flags, player colours, tests
- `packages/sim`: seeded RNG, fixed-tick world, up to 10 heroes moving in an arena, determinism tests
- `apps/host`: Phaser 4 page that runs and draws the simulation; keyboard hero plus bots
- Workflows: `ci.yml`, `drive.yml` (the autonomous agent), `claude.yml` (owner mentions), `deploy.yml` (GitHub Pages)

## What does not exist yet

Controller, transport, combat, enemies, rooms, art, sound, signalling, anything on AWS, anything for iOS.
