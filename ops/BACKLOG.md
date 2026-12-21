# Backlog

Ordered. The agent takes the first unticked task of the current milestone. Tasks may be split or added by the agent; milestones and gates may not be changed without the owner.

Status marks: `[ ]` open, `[x]` done, `BLOCKED: reason` after the title when a human is needed.

Rewritten on 2026-12-21 with the owner: online browser game for team building, game server on AWS, admin controls on the team lead's phone, voice chat, paid sessions. See the revision history in `docs/decisions.md`.

## M0 Foundation

Gate: `npm run check` and `npm run build` pass in GitHub Actions, the playtest site deploys, and one drive run completes end to end.

- [x] M0-1 Monorepo with `packages/sim`, `packages/protocol`, `apps/host`, typecheck, Vitest
- [x] M0-2 Seeded RNG, fixed-tick world with up to 10 heroes, determinism test
- [x] M0-3 16-byte input packet with encode, decode and validation
- [x] M0-4 Game app renders the simulation with Phaser; keyboard drives hero 1; bots can be added (this becomes local mode)
- [ ] M0-5 Verify the workflows on the first real run: check the latest runs of `ci.yml`, `deploy.yml` and `drive.yml` with `gh run list`, fix what fails (workflow file changes need `AGENT_PUSH_TOKEN`, see `CLAUDE.md` rule 10), and record the playtest URL in `ops/STATE.md`
- [ ] M0-6 Add ESLint and Prettier with a minimal config; include lint in `npm run check`
- [ ] M0-7 Add a `Transport` interface in `packages/protocol` with an in-memory implementation and tests (connect, disconnect, input packets, reliable messages; roles server, client and admin). The in-memory transport can add latency, jitter and loss from the seeded generator
- [ ] M0-8 Align the code with the new premise: rename `apps/host` to `apps/game` (the path in `deploy.yml` changes too; own commit, rule 10), fix comments in `packages/protocol` and the game app that speak of TV and phone controllers

## M1 Prototype

Gate: one room, one class, a local game server, 10 players each in their own desktop browser, admin page on a phone; controls feel immediate for remote players and a 4-player online test is fun, with at least two testers who do not usually play games, on laptops with trackpads. Automatic part: the server and 10 bot clients play a full room at 60 ticks per second with tick time under 4 ms on the CI runner; with 100 ms simulated round trip and 2% loss, a client's predicted hero stays within half a tile of the server's and snapshots stay under 1,200 bytes each.

- [ ] M1-1 Input schemes. Simple scheme (default, keyboard only, for trackpad laptops): WASD or arrows move, Space attack, keys 1 to 3 skills, Shift dodge, Q potion, aim assist towards the nearest enemy in the facing direction (aim assist lives in `packages/sim`). Mouse scheme (optional): mouse aims, left click attacks. Add the aim direction to the input packet (new protocol version) with tests
- [ ] M1-2 `services/game`: Node game server that creates sessions by code, runs `packages/sim` at 60 ticks per second per session and accepts clients over WebSocket; WebSocket transport; `npm run dev` starts server and game app together. Tests run the server in-process
- [ ] M1-3 Snapshot message: binary encoding of heroes, enemies and projectiles near the receiving hero plus the last applied input sequence; server sends 20 per second; round-trip and size tests
- [ ] M1-4 Client netcode in the game app: prediction and correction of the own hero using the movement code from `packages/sim`, interpolation of everything else; tests over the lossy in-memory transport. Keep local mode (simulation in the tab, one player) for the playtest site
- [ ] M1-5 Camera per player following the own hero, isometric projection, identity rings, numbers and name labels, minimap with the other heroes
- [ ] M1-6 Join and leave flow: invite link, name entry, slot and colour assignment, drop-in mid-session, autopilot for 30 seconds on disconnect, rejoin restores the hero
- [ ] M1-7 `apps/admin`: mobile web admin page. Fake sign-in, create a session, share the invite link, lobby list, lock session, remove player, start, pause, restart, end. The server accepts admin commands only from the session's owner. The same controls as a panel in the game app
- [ ] M1-8 Spec and implement the Warrior: basic attack, 3 skills, dodge, cooldowns, resource (ask `game-designer` for `docs/specs/warrior.md`)
- [ ] M1-9 Spec and implement the first 3 enemy types with simple AI, health, damage, death; enemy count and health scale with the number of heroes near the pack (D13)
- [ ] M1-10 One hand-built room: walls, collision, enemy packs, exit
- [ ] M1-11 HUD in the game window: own health, resource, cooldowns, potion; sent from the server as private state
- [ ] M1-12 Downed and revive; run ends when all heroes are down; restart from the admin page
- [ ] M1-13 Session limits on the server: player cap and time limit per session type (trial: 2 players, 1 hour; team session: 10 players, 4 hours), warning 10 minutes before the end; tests
- [ ] M1-14 Bot client and a headless soak test with the server and 10 clients over the lossy transport (`tools/playtest`); report tick time, snapshot size, prediction error, and how many sessions one core carries
- [ ] M1-15 Playwright test: 10 game tabs and the admin page play the room end to end against a local server in CI
- [ ] M1-16 Art pipeline (see `docs/06-asset-generation.md`): style lock and palette, generation script for the manifest, cleanup script (palette reduction, stray pixels, atlas packing) with tests, generated sprites for the Warrior, 3 enemies and the room tileset (use `generate-art`; placeholders if no key)
- [ ] M1-17 Sound: effects for hit, kill, hurt, downed, pickup and UI synthesised in code with the Web Audio API; loudness check script
- [ ] M1-17b Asset gallery page on the playtest site: shows every sprite and animation and plays every sound, so the owner can review
- [ ] M1-18 Deploy the game server to AWS behind secure WebSockets on port 443. BLOCKED: needs the AWS account and spend cap (`ops/HUMAN_TODO.md`); the human part of the gate needs it
- [ ] M1-19 Run the `milestone-gate` skill for M1

## M2 Vertical slice (outline; detail it when M1 is at the gate)

Voice chat (D9, no video): local LiveKit media server in development and CI, room tokens from the game server, microphone check before joining, mute key, admin mute, speaking indicator at the hero and in the player list; Playwright test with a fake microphone. One biome with 3 floors, 2 classes, loot with rarities and affixes, inventory and item comparison overlay, one boss, camp between floors, relaxed default difficulty and guided first minute for non-gamers, end-of-run team summary with awards, run length setting so a session fits 60 minutes, seeded dungeon generation from room templates, delta-compressed snapshots, session state saved at each floor. Assets: icons, first music loops and model-made sound effects through fal.ai (`tools/audio`), spoken lines for the guided first minute, experiment with open-weight models run inside GitHub Actions. Cost estimate per session (server and voice). First pilot sessions with real teams. Gate: testers ask to play a second run.

## M3 Alpha (outline)

Full run loop, 4 classes, daily seeded run, team lead account with session credits and team record (fake sign-in and fake store), trial and paid session flow end to end, voice chat hardened for company networks (TLS fallback on port 443), connection test page for team leads, performance pass for 10 players and about 100 enemies on typical company laptops with integrated graphics. Gate: 60 fps on a typical company laptop in a 10-player online session; one server core carries several sessions; a session survives a server restart.

## M4 Beta (outline)

All content and localisation (English, German; translated by the agent). Store screenshots and clips recorded from bot sessions. Real email sign-in. Web payment with invoices, StoreKit and Google Play Billing behind the `Store` interface. Capacitor projects for iPhone and Android built in GitHub Actions, TestFlight and Play internal testing. Monitoring and automatic return of credits for failed sessions. Gate: crash-free sessions above 99%, both store reviews passed, a real payment made on each route.

## M5 Launch (outline)

Web game, web payment and admin app released on the same day; landing page for team leads, generated store assets, trailer and short clips cut from recorded bot sessions, pilot-team testimonials, data statement for company IT.
