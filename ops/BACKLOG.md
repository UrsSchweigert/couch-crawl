# Backlog

Ordered. The agent takes the first unticked task of the current milestone. Tasks may be split or added by the agent; milestones and gates may not be changed without the owner.

Status marks: `[ ]` open, `[x]` done, `BLOCKED: reason` after the title when a human is needed.

## M0 Foundation

Gate: `npm run check` and `npm run build` pass in GitHub Actions, the playtest site deploys, and one drive run completes end to end.

- [x] M0-1 Monorepo with `packages/sim`, `packages/protocol`, `apps/host`, typecheck, Vitest
- [x] M0-2 Seeded RNG, fixed-tick world with up to 10 heroes, determinism test
- [x] M0-3 16-byte input packet with encode, decode and validation
- [x] M0-4 Host renders the simulation with Phaser; keyboard drives hero 1; bots can be added
- [ ] M0-5 Verify the workflows on the first real run: check the latest runs of `ci.yml`, `deploy.yml` and `drive.yml` with `gh run list`, fix what fails (workflow file changes need `AGENT_PUSH_TOKEN`, see `CLAUDE.md` rule 10), and record the playtest URL in `ops/STATE.md`
- [ ] M0-6 Add ESLint and Prettier with a minimal config; include lint in `npm run check`
- [ ] M0-7 Add a `Transport` interface in `packages/protocol` with an in-memory implementation and tests (send input packets, reliable messages, connect, disconnect)

## M1 Prototype

Gate (from the business proposal): one room, one class, desktop host on the TV, 10 phones joining in the browser; controls feel immediate on home Wi-Fi and a 4-player test is fun. Automatic part: 10 bot controllers play a full room at 60 ticks per second with tick time under 4 ms on the CI runner; input-to-state latency over the local transport under 2 ticks.

- [ ] M1-1 `apps/controller`: web controller page with floating stick and attack, 3 skills, dodge, potion buttons; emits input packets at 60 per second; works with touch and mouse
- [ ] M1-2 `BroadcastChannel` transport so a host tab and controller tabs on one machine connect by session code; host shows the code and a QR code of the controller URL
- [ ] M1-3 Join and leave flow: slot, colour and number assignment, drop-in mid-session, autopilot for 30 seconds on disconnect, rejoin restores the hero
- [ ] M1-4 Spec and implement the Warrior: basic attack, 3 skills, dodge, cooldowns, resource (ask `game-designer` for `docs/specs/warrior.md`)
- [ ] M1-5 Spec and implement the first 3 enemy types with simple AI, health, damage, death; enemy count and health scale with the number of heroes near the pack (D13), so a hero who wanders off alone is not crushed
- [ ] M1-6 One hand-built room: walls, collision, enemy packs, exit; isometric projection in the host renderer
- [ ] M1-7 Shared camera per decision D13: free zoom to fit all heroes down to a readable limit (define it as a minimum on-screen hero size), then main view on the largest group plus inset windows for far-away groups, then map-style overview with hero icons; no leash; identity rings and numbers. Group clustering lives in `packages/sim` with tests for 1, 4 and 10 heroes in 1 to 5 groups
- [ ] M1-8 State channel: host sends health, resource and cooldowns to each controller; controller shows them
- [ ] M1-9 Downed and revive; run ends when all heroes are down; restart
- [ ] M1-10 Bot controller client and a headless 10-player soak test (`tools/playtest`)
- [ ] M1-11 Playwright test: host plus 10 controller tabs play the room end to end in CI
- [ ] M1-12 `services/signalling`: WebSocket signalling service (runs locally and in CI); WebRTC transport between phone and host with unreliable input channel and reliable control channel. BLOCKED for deployment until AWS is connected; build and test locally first
- [ ] M1-13 Art: style lock, manifest entries and generated sprites for the Warrior, 3 enemies and the room tileset (use `generate-art`; placeholders if no key)
- [ ] M1-14 Sound: placeholder effects for hit, kill, hurt, downed (generated or synthesised in code)
- [ ] M1-15 Run the `milestone-gate` skill for M1

## M2 Vertical slice (outline; detail it when M1 is at the gate)

One biome with 3 floors, 2 classes, loot with rarities and affixes, phone inventory and item comparison, one boss, camp between floors, seeded dungeon generation from room templates, voice chat between rooms (push-to-talk). Gate: testers ask to play a second run.

## M3 Alpha (outline)

Full run loop, 4 classes, meta progression, daily seeded run, fake store and free-tier gating, performance pass for 10 players and about 100 enemies, tested TV browser list. Gate: 60 fps on a mid-range laptop and one tested smart TV browser.

## M4 Beta (outline)

All content and localisation (English, German). Then the Xcode phase in GitHub Actions macOS runners: Swift shell, StoreKit, haptics, iCloud backup, TestFlight. AWS deployment of signalling, relay and purchase check. Gate: crash-free sessions above 99%, store review passed.

## M5 Launch (outline)

Web app and iPhone controller released on the same day; store assets, trailer, creator outreach list.
