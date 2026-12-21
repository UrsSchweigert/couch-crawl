# System design

The game is one web app. Every player opens it in a desktop browser. The admin's game tab runs the simulation and is the authority for the session (the host tab); the other players' tabs are clients that send input and draw what the host tells them. The admin's phone runs a small admin app that controls the session. A relay service on AWS connects them; it runs no game logic.

```
 Admin's computer                      Players' computers (up to 9)
 +----------------------------+        +----------------------------+
 | Game tab, host role        |  input | Game tab, client role      |
 | Simulation (authority)     | <----- | Keyboard and mouse input   |
 | Renderer, audio, own input | -----> | Prediction, interpolation  |
 +----------------------------+ snapshots| Renderer, audio          |
        ^                              +----------------------------+
        | admin commands, lobby state
        v
 +----------------------------+
 | Admin's phone: admin app   |
 | Lobby, run control, store  |
 +----------------------------+

 All three talk through the relay service (AWS). Voice and video go from
 every game tab through a media server (AWS). Also on AWS: static hosting
 and the purchase check.
```

## Technology stack

Everything is TypeScript: plain text code that an AI coding agent can write, run and test from the command line. Nothing depends on an editor with binary scene files.

| Layer | Choice | Reason |
| --- | --- | --- |
| Language | TypeScript everywhere | One language for game, simulation, admin app, backend and tests |
| Game framework | [Phaser 4](https://github.com/phaserjs/phaser) | 2D WebGL framework with sprites, tilemaps, cameras, audio; made for pixel art |
| Build | Vite | Instant reload in the browser |
| Simulation | Own TypeScript module with no rendering code (`packages/sim`) | Runs headless in Node for automated tests and bots; also drives client prediction |
| Protocol | `packages/protocol` | Message types, binary input packets and snapshots shared by host, clients and admin app |
| Levels | Room templates as text map files (LDtk or Tiled JSON) | The generator stitches them together |
| Art | Pixel art generated with PixelLab, cleaned up by a pixel artist | Cheap to produce, light to render |
| Voice and video | WebRTC in the browser through a self-hosted [LiveKit](https://github.com/livekit/livekit) media server | Ten participants are too many for direct connections between all browsers; the server runs locally and in CI as well |
| Admin app | TypeScript web client (`apps/admin`), packaged with Capacitor | Runs in a browser during development; one code base for iPhone and Android at release |
| Tests | Vitest for simulation and protocol, Playwright for host, clients and admin page | Whole sessions run unattended in GitHub Actions |
| Automation | GitHub Actions | CI, the autonomous agent, art generation, deploys |

## Repository layout

```
apps/host          The game web app (host and client roles); to be renamed apps/game (task M0-8)
apps/admin         Admin app: mobile web page, later packaged with Capacitor
packages/sim       Headless game simulation, no rendering imports
packages/protocol  Shared message types, packets and the Transport interface
services/relay     WebSocket relay service (AWS)
services/media     Media server configuration and token endpoint for voice and video (AWS)
tools/art          Asset manifest and generation scripts
tools/playtest     Bot clients and headless playtests
docs/              Product and design documents (source of truth)
ops/               Agent state: backlog, decisions, questions, logs
```

## Roles in a session

| Role | Runs on | Does |
| --- | --- | --- |
| Host | The admin's game tab | Runs the simulation at 60 ticks per second, validates every input and admin command, sends snapshots |
| Client | Every other player's game tab | Sends input, predicts its own hero, interpolates everything else |
| Admin app | The admin's phone | Sends admin commands, shows lobby and run state, holds the purchase |

The host tab is also a normal player: the admin plays in it with no network delay.

## Networking

- **Transport interface.** All code talks to a `Transport` (connect, disconnect, unreliable input, reliable messages). Implementations: in-memory for tests, `BroadcastChannel` for tabs on one machine, WebSocket through the relay for real sessions.
- **Relay first.** Every message between host, clients and admin app passes through the relay service, grouped by session code. This is the simplest thing that works across home routers and is easy to test in CI.
- **Direct connections later.** WebRTC data channels between host and clients, with the relay as fallback, are an Alpha task. They cut latency and relay traffic but are not needed for the prototype.

| Channel | Direction | Content | Rate |
| --- | --- | --- | --- |
| Input | Client to host | Sequence number, move vector, aim direction, button bitmask | 60 per second |
| Snapshot | Host to client | Positions and states of heroes, enemies and projectiles near the client's hero; last input sequence applied | 20 per second |
| Private state | Host to client | Own health, resource, cooldowns, loot, inventory changes | On change |
| Control | Client to host | Join, hero choice, equip, spend point, shop, vote | On action |
| Admin | Admin app to host and back | Lock, remove player, start, pause, restart, settings; lobby and run state | On action or change |

Lost or late input packets are ignored; the host always uses the newest. Messages carry a version field so an outdated client can be told to reload.

### Client netcode

- **Prediction.** The client applies its own movement input at once with the same movement code as the simulation, then corrects itself when a snapshot disagrees.
- **Interpolation.** Other heroes, enemies and projectiles are drawn slightly in the past (about 100 ms) and interpolated between snapshots.
- **Hits and damage** are decided by the host only. The client plays attack animations at once and shows damage when the host confirms it.
- **Targets.** A client's own movement reacts within one frame. With an 80 ms round trip, confirmed hits show within 150 ms.
- **Bandwidth.** The host tab uploads snapshots to up to 9 clients. Snapshots are binary, limited to what is near each client's hero, and delta-compressed from the vertical slice onward. Target: under 1 Mbit per second upload for the host with 10 players and about 100 enemies. This number is an assumption to be measured.

## Voice and video chat

Voice and video are separate from the game traffic. They never pass through the host tab, so a weak admin connection does not break the call, and the call survives a host tab reload.

- **Media server.** Every game tab sends its microphone and camera to a media server (LiveKit, self-hosted on AWS) and receives the others from it. With 10 participants, direct connections between all browsers would mean 9 uploads per person; the server needs one.
- **Rooms and tokens.** One media room per session. A small endpoint issues a short-lived room token to a tab that has joined the session; the admin's token may mute others.
- **Video is small.** Tiles are sent at low resolution (about 180p) during play and at a higher one (about 360p) in lobby, camp and summary. The server forwards only the layers a tab displays.
- **Company networks.** Media falls back from UDP to TLS on port 443 through the server's built-in relay. This path must be tested on real company networks; it is the main technical risk.
- **Load.** Decoding 9 small videos next to the game costs processing power on weak laptops. A tab that drops below its frame budget turns the other players' video off first and keeps voice.
- **Privacy.** Microphone and camera are optional and off until the player allows them. Nothing is recorded or stored; the media server only forwards. There is no text chat and no screen sharing.
- **Game audio** plays in each tab and is lowered slightly while someone speaks.

## Join flow

1. The admin opens the game's web address on a computer and chooses "Host a session". The tab shows a pairing code and QR code.
2. The admin opens the admin app on the phone and scans or types the code. The phone is now paired with that tab, and the session carries the admin's purchases.
3. The admin shares the invite link from the app or copies it from the game tab.
4. A player opens the link in a desktop browser, enters a name, checks microphone and camera (both optional), picks a class and spawns next to the party.
5. If a player's tab closes or drops, the hero follows the party on autopilot for 30 seconds, then leaves. Reopening the link in the same browser restores it.
6. If the host tab closes or drops, the session pauses for everyone for up to 2 minutes. If the admin reopens the tab in that time, the run continues from the saved state; otherwise the session ends. There is no host migration in 1.0.
7. If the admin's phone drops, the game goes on. Admin controls return when the phone reconnects.

## Game simulation

- **Fixed tick.** 60 updates per second in the host tab; rendering interpolates.
- **Deterministic.** All randomness comes from a seeded generator. The same seed and inputs give the same run. This serves tests and replays; clients are kept in sync by snapshots, not by lockstep.
- **Scaling.** Enemy count, health and loot scale with the number of heroes in or near a room, re-evaluated when heroes enter or leave, because the party may split up.
- **Camera.** Each tab's camera follows its own hero. The simulation knows nothing about cameras.
- **Dungeon generation.** Seeded: hand-built room templates stitched by a graph generator.
- **Performance.** Sprite batching, object pooling and a hard cap on live enemies. A mid-range laptop sets the budget, both for the host tab and for clients.

## Art pipeline

Sprites are generated through the PixelLab API and committed to the repository like code.

- **PixelLab for game sprites.** Its [API](https://api.pixellab.ai/v2/llms.txt) produces characters in 4 or 8 directions, animations, tilesets, isometric tiles and map objects. An [MCP server](https://www.pixellab.ai/mcp) is configured in `.mcp.json`.
- **fal.ai for everything else.** Key art, backgrounds, store and marketing images, image-to-pixel-art conversion.
- **Asset manifest.** `tools/art/manifest.json` lists every hero, enemy, tile and item with its prompt, size and animations. A script reads it, calls the APIs and writes sprite sheets plus atlas files for Phaser. Re-running regenerates only what changed.
- **Style lock.** One palette, one tile size and a small set of reference sprites are passed to every call.
- **Keys.** `PIXELLAB_API_KEY` and `FAL_KEY` are GitHub Actions secrets. Never commit them.
- **Spend cap.** See `ops/SPEND.md`.

Limits: attack and death animations need the most retries, generation sizes are capped so large bosses are assembled from parts, and generated sprites need a human cleanup pass before launch.

## Data and persistence

- **Player profile** (name, unlocks, stash, cosmetics) lives in the browser's local storage on each player's computer. Accounts and cloud saves are open question Q11; default: none.
- **Run in progress** is kept in the host tab's storage so the admin can reopen the tab and continue.
- **Purchases.** The admin app presents its signed App Store or Google Play transactions; an AWS endpoint verifies them and returns a short-lived unlock token that the app passes to the host tab. Fake store until Beta.
- **Assets** are static files, cached by the browser after the first visit.

## Backend on AWS

The simulation never runs in the cloud.

| Service | AWS building block | Purpose |
| --- | --- | --- |
| Web game, admin page and assets | S3 and CloudFront | Serves everything over HTTPS |
| Relay | Small WebSocket service on Fargate | Session codes, forwarding between host, clients and admin app |
| Media server | LiveKit on EC2 or Fargate, with its TLS relay | Voice and video for each session |
| Media tokens | Lambda | Issues room tokens to tabs that joined a session |
| Purchase check | Lambda | Verifies App Store and Google Play transactions, issues session unlock tokens |
| Config and telemetry | S3 and a small ingest endpoint | Balance values, crash and session metrics |

Until an AWS account is connected, playtest builds deploy to GitHub Pages, sessions work only between tabs on one machine, and voice and video run only against a local media server in development and CI.

## Everything runs in the cloud

No step needs the owner's computer.

| Work | Where it runs |
| --- | --- |
| Implementation by the agent | GitHub Actions (`.github/workflows/drive.yml`) |
| Tests and type checks | GitHub Actions (`ci.yml`, and as a gate inside `drive.yml`) |
| Playtest builds | GitHub Pages (`deploy.yml`) |
| Art generation | GitHub Actions, with PixelLab and fal.ai keys as secrets |
| AWS deploys | GitHub Actions with an OIDC role (once the owner connects AWS) |
| Admin app builds for iPhone and Android, store uploads | GitHub Actions macOS and Linux runners (Beta phase) |

## Development order: no native builds until Beta

| Work | Before Beta | Beta (packaging phase) |
| --- | --- | --- |
| Gameplay, content, balance | All of it, in the browser | Nothing |
| Networking, join, reconnect | Browsers and bot clients | Nothing |
| Admin app | Mobile web page in a phone browser | Capacitor projects for iOS and Android, store listings |
| Purchases | Fake store | StoreKit and Google Play Billing, sandbox, TestFlight, Play internal testing |

## Trust and safety

- The host validates every input and admin command. Admin commands need the token created when the phone was paired.
- A modified client cannot grant itself items. A modified host tab can cheat in its own session; stakes are low in co-op, and purchases are checked on AWS.
- Sessions are invite-only by link. Voice and video are live only and never recorded. The admin can mute or remove a player. No text chat, no user-generated content other than player names, which are length-limited and filtered.

## Testing

- Unit tests run the simulation headless: many seeded runs to check balance and catch crashes.
- Netcode tests run host and clients over an in-memory transport that adds latency, jitter and loss, and check prediction error and snapshot size.
- A bot client simulates 10 players for load and soak tests.
- Playwright opens a host tab, 9 client tabs and the admin page and plays a scripted session end to end.
- Voice and video are tested in Playwright with the browser's fake microphone and camera against a local media server: join, mute, admin mute, reconnect.
- Human online sessions of 4 and 8 to 10 players at each milestone gate.
