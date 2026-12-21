# Backlog

Ordered. The agent takes the first unticked task of the current milestone. Tasks may be split or added by the agent; milestones and gates may not be changed without the owner.

Status marks: `[ ]` open, `[x]` done, `BLOCKED: reason` after the title when a human is needed.

Revised on 2026-12-21 for the owner's premise change (browser game on each player's computer, online, admin app on the admin's phone). See the revision history in `docs/decisions.md`.

## M0 Foundation

Gate: `npm run check` and `npm run build` pass in GitHub Actions, the playtest site deploys, and one drive run completes end to end.

- [x] M0-1 Monorepo with `packages/sim`, `packages/protocol`, `apps/host`, typecheck, Vitest
- [x] M0-2 Seeded RNG, fixed-tick world with up to 10 heroes, determinism test
- [x] M0-3 16-byte input packet with encode, decode and validation
- [x] M0-4 Game app renders the simulation with Phaser; keyboard drives hero 1; bots can be added
- [ ] M0-5 Verify the workflows on the first real run: check the latest runs of `ci.yml`, `deploy.yml` and `drive.yml` with `gh run list`, fix what fails (workflow file changes need `AGENT_PUSH_TOKEN`, see `CLAUDE.md` rule 10), and record the playtest URL in `ops/STATE.md`
- [ ] M0-6 Add ESLint and Prettier with a minimal config; include lint in `npm run check`
- [ ] M0-7 Add a `Transport` interface in `packages/protocol` with an in-memory implementation and tests (connect, disconnect, unreliable input packets, reliable messages; roles host, client and admin). The in-memory transport can add latency, jitter and loss from the seeded generator
- [ ] M0-8 Align the code with the new premise: rename `apps/host` to `apps/game` (the path in `deploy.yml` changes too; own commit, rule 10), fix comments in `packages/protocol` and the game app that speak of TV and phone controllers

## M1 Prototype

Gate: one room, one class, 10 players each in their own desktop browser, admin page on a phone; controls feel immediate for remote players and a 4-player online test is fun, with at least two testers who do not usually play games, on laptops with trackpads. Automatic part: a host and 9 bot clients play a full room at 60 ticks per second with tick time under 4 ms on the CI runner; with 100 ms simulated round trip and 2% loss, a client's predicted hero stays within half a tile of the host's and snapshots stay under 1,200 bytes each.

- [ ] M1-1 Input schemes. Simple scheme (default, keyboard only, for trackpad laptops): WASD or arrows move, Space attack, keys 1 to 3 skills, Shift dodge, Q potion, aim assist towards the nearest enemy in the facing direction (aim assist lives in `packages/sim`). Mouse scheme (optional): mouse aims, left click attacks. Add the aim direction to the input packet (new protocol version) with tests
- [ ] M1-2 Host and client roles in the game app behind the `Transport` interface; `BroadcastChannel` transport so tabs on one machine join a session by code or invite link
- [ ] M1-3 Snapshot message: binary encoding of heroes, enemies and projectiles near the receiving hero plus the last applied input sequence; host sends 20 per second; round-trip and size tests
- [ ] M1-4 Client netcode: prediction and correction of the own hero using the movement code from `packages/sim`, interpolation of everything else; tests over the lossy in-memory transport
- [ ] M1-5 Camera per player following the own hero, isometric projection, identity rings, numbers and name labels, minimap with the other heroes
- [ ] M1-6 Join and leave flow: invite link, name entry, slot and colour assignment, drop-in mid-session, autopilot for 30 seconds on disconnect, rejoin restores the hero; when the host tab is lost, clients pause for up to 2 minutes and the host resumes from saved state
- [ ] M1-7 `apps/admin`: mobile web admin page. Pair with the host tab by code or QR, lobby list, lock session, remove player, start, pause, restart, share invite link. The host accepts admin commands only with the pairing token
- [ ] M1-8 Spec and implement the Warrior: basic attack, 3 skills, dodge, cooldowns, resource (ask `game-designer` for `docs/specs/warrior.md`)
- [ ] M1-9 Spec and implement the first 3 enemy types with simple AI, health, damage, death; enemy count and health scale with the number of heroes near the pack (D13)
- [ ] M1-10 One hand-built room: walls, collision, enemy packs, exit
- [ ] M1-11 HUD in the game window: own health, resource, cooldowns, potion; sent from the host as private state
- [ ] M1-12 Downed and revive; run ends when all heroes are down; restart from the admin page
- [ ] M1-13 `services/relay`: WebSocket relay that groups host, clients and admin by session code (runs locally and in CI) and a WebSocket transport. It must work through company proxies: secure WebSockets on port 443 only. BLOCKED for deployment until AWS is connected; build and test locally first
- [ ] M1-14 Bot client and a headless soak test with a host and 9 clients over the lossy transport (`tools/playtest`); report tick time, snapshot size and prediction error
- [ ] M1-15 Playwright test: a host tab, 9 client tabs and the admin page play the room end to end in CI
- [ ] M1-16 Art: style lock, manifest entries and generated sprites for the Warrior, 3 enemies and the room tileset (use `generate-art`; placeholders if no key)
- [ ] M1-17 Sound: placeholder effects for hit, kill, hurt, downed (generated or synthesised in code)
- [ ] M1-18 Run the `milestone-gate` skill for M1

## M2 Vertical slice (outline; detail it when M1 is at the gate)

Voice and video chat (D9): local LiveKit media server in development and CI, token endpoint, device check before joining, video strip during play and large tiles in lobby, camp and summary, mute key, admin mute, speaking indicator at the hero, video off under load; Playwright test with fake devices; cost estimate per session hour. One biome with 3 floors, 2 classes, loot with rarities and affixes, inventory and item comparison overlay, one boss, camp between floors, relaxed default difficulty and guided first minute for non-gamers, end-of-run team summary with awards, run length setting so a session fits 60 minutes, seeded dungeon generation from room templates, delta-compressed snapshots. Gate: testers ask to play a second run.

## M3 Alpha (outline)

Full run loop, 4 classes, meta progression, daily seeded run, fake store and free-tier gating through the admin page, direct WebRTC connections with the relay as fallback, voice and video hardened for company networks (TLS fallback on port 443), performance pass for 10 players and about 100 enemies, tested on typical company laptops with integrated graphics, connection test page for team leads. Gate: 60 fps on a mid-range laptop for host and clients in a 10-player online session, host upload under 1 Mbit per second.

## M4 Beta (outline)

All content and localisation (English, German). Then the packaging phase in GitHub Actions: Capacitor projects for iPhone and Android, StoreKit and Google Play Billing, TestFlight and Play internal testing. AWS deployment of relay, media server and purchase check. Gate: crash-free sessions above 99%, both store reviews passed.

## M5 Launch (outline)

Web game and admin app released on the same day; landing page for team leads, store assets, short clips, pilot-team testimonials, data statement for company IT.
