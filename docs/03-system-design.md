# System design

The game is one web app. Every player opens it in a desktop browser. A game server on AWS runs the simulation for each session and is its authority; every game tab is a client that sends input and draws what the server tells it. The team lead also has admin controls, on the phone or in a browser, that talk to the same server. Voice and video run through a separate media server.

```
 Players' computers (up to 10, the team lead's included)
 +-----------------------------+
 | Game tab                    |  input            +---------------------------+
 | Keyboard input              | ----------------> | Game server (AWS)         |
 | Prediction, interpolation   | <---------------- | Simulation (authority)    |
 | Renderer, audio             |  snapshots        | Sessions, limits, credits |
 | Microphone, camera          |                   +---------------------------+
 +-----------------------------+                        ^
        |  voice and video                               | admin commands,
        v                                                | lobby and run state
 +-----------------------------+                   +---------------------------+
 | Media server (AWS)          |                   | Team lead's phone or      |
 +-----------------------------+                   | browser: admin controls   |
                                                   +---------------------------+

 Also on AWS: static hosting, team lead accounts, payment and purchase check.
```

## Technology stack

Everything is TypeScript: plain text code that an AI coding agent can write, run and test from the command line. Nothing depends on an editor with binary scene files.

| Layer | Choice | Reason |
| --- | --- | --- |
| Language | TypeScript everywhere | One language for game, simulation, server, admin controls and tests |
| Game framework | [Phaser 4](https://github.com/phaserjs/phaser) | 2D WebGL framework with sprites, tilemaps, cameras, audio; made for pixel art |
| Build | Vite | Instant reload in the browser |
| Simulation | Own TypeScript module with no rendering and no Node-only code (`packages/sim`) | The same code runs on the game server, in client prediction and in headless tests |
| Game server | Node service (`services/game`) | Runs `packages/sim` for many sessions; plain WebSockets |
| Protocol | `packages/protocol` | Message types, binary input packets and snapshots shared by server, clients and admin controls |
| Levels | Room templates as text map files (LDtk or Tiled JSON) | The generator stitches them together |
| Art | Pixel art generated with PixelLab, cleaned up by a pixel artist | Cheap to produce, light to render |
| Voice and video | WebRTC in the browser through a self-hosted [LiveKit](https://github.com/livekit/livekit) media server | Ten participants are too many for direct connections between all browsers; the server runs locally and in CI as well |
| Admin controls | TypeScript web client (`apps/admin`), also packaged with Capacitor | A web page for any phone or browser; one code base for the iPhone and Android apps |
| Tests | Vitest for simulation, protocol and server, Playwright for game tabs and admin page | Whole sessions run unattended in GitHub Actions |
| Automation | GitHub Actions | CI, the autonomous agent, art generation, deploys |

## Repository layout

```
apps/host          The game web app; to be renamed apps/game (task M0-8)
apps/admin         Admin controls: mobile web page, later also packaged with Capacitor
packages/sim       Headless game simulation, no rendering or Node-only imports
packages/protocol  Shared message types, packets and the Transport interface
services/game      Game server: sessions, simulation, limits (AWS)
services/media     Media server configuration and token endpoint for voice and video (AWS)
services/account   Team lead sign-in, session credits, payment and purchase check (AWS)
tools/art          Asset manifest and generation scripts
tools/playtest     Bot clients and headless playtests
docs/              Product and design documents (source of truth)
ops/               Agent state: backlog, decisions, questions, logs
```

## Roles in a session

| Role | Runs on | Does |
| --- | --- | --- |
| Game server | AWS | Runs the simulation at 60 ticks per second, validates every input and admin command, sends snapshots, enforces session limits |
| Client | Every player's game tab | Sends input, predicts its own hero, interpolates everything else |
| Admin controls | The team lead's phone (app or web page) or a browser | Sends admin commands, shows lobby and run state, buys sessions |

The team lead's game tab is a client like any other. All players have the same network delay conditions, and no session depends on anyone's laptop.

## Networking

- **One connection type.** Each game tab and the admin controls hold one secure WebSocket to the game server on port 443. This passes company proxies and firewalls. There are no direct connections between players.
- **Transport interface.** All code talks to a `Transport` (connect, disconnect, input packets, reliable messages). Implementations: in-memory for tests (with optional latency, jitter and loss) and WebSocket for real sessions.
- **Local mode.** For development and for the playtest site before AWS exists, a game tab can run the simulation itself for a single player. No session, no other players.

| Channel | Direction | Content | Rate |
| --- | --- | --- | --- |
| Input | Client to server | Sequence number, move vector, aim direction, button bitmask | 60 per second |
| Snapshot | Server to client | Positions and states of heroes, enemies and projectiles near the client's hero; last input sequence applied | 20 per second |
| Private state | Server to client | Own health, resource, cooldowns, loot, inventory changes | On change |
| Control | Client to server | Join, hero choice, equip, spend point, shop, vote | On action |
| Admin | Admin controls to server and back | Lock, remove or mute a player, start, pause, restart, settings; lobby and run state | On action or change |

Input packets that arrive late or out of order are ignored; the server always uses the newest. Messages carry a version field so an outdated client can be told to reload.

### Client netcode

- **Prediction.** The client applies its own movement input at once with the same movement code as the simulation, then corrects itself when a snapshot disagrees.
- **Interpolation.** Other heroes, enemies and projectiles are drawn slightly in the past (about 100 ms) and interpolated between snapshots.
- **Hits and damage** are decided by the server only. The client plays attack animations at once and shows damage when the server confirms it.
- **Targets.** A client's own movement reacts within one frame. With an 80 ms round trip, confirmed hits show within 150 ms.
- **Snapshot size.** Snapshots are binary, limited to what is near each client's hero, and delta-compressed from the vertical slice onward.

## Voice and video chat

Voice and video are separate from the game traffic, so a problem in one does not break the other.

- **Media server.** Every game tab sends its microphone and camera to a media server (LiveKit, self-hosted on AWS) and receives the others from it.
- **Rooms and tokens.** One media room per session. The game server issues a short-lived room token to a tab that has joined the session; the team lead's token may mute others.
- **Video is small.** Tiles are sent at low resolution (about 180p) during play and at a higher one (about 360p) in lobby, camp and summary. The server forwards only the layers a tab displays.
- **Company networks.** Media falls back from UDP to TLS on port 443 through the server's built-in relay. This path must be tested on real company networks; it is the main technical risk.
- **Load.** Decoding 9 small videos next to the game costs processing power on weak laptops. A tab that drops below its frame budget turns the other players' video off first and keeps voice.
- **Privacy.** Microphone and camera are optional and off until the player allows them. Nothing is recorded or stored; the media server only forwards. There is no text chat and no screen sharing.
- **Game audio** plays in each tab and is lowered slightly while someone speaks.

## Join flow

1. The team lead signs in with an email address, in the admin app or on the web, and creates a session: a free trial (1 hour, 2 people) or a team session, which uses one purchased credit.
2. The game server creates the session and returns an invite link.
3. The team lead opens the link on a computer to play, and shares it with the team. The admin controls stay open on the phone, or in a panel next to the game for a team lead without a phone at hand.
4. A player opens the link in a desktop browser, enters a name, checks microphone and camera (both optional), picks a class and spawns next to the party. Team members need no account.
5. If a player's tab closes or drops, the hero follows the party on autopilot for 30 seconds, then leaves. Reopening the link in the same browser restores it.
6. If the team lead's tab or phone drops, the session goes on. Admin controls return when the team lead reconnects.
7. The session ends when the team lead ends it or its time limit is reached; players get a warning 10 minutes before.

## Game simulation

- **Fixed tick.** 60 updates per second on the game server; clients render with interpolation.
- **Deterministic.** All randomness comes from a seeded generator. The same seed and inputs give the same run. This serves tests and replays; clients are kept in sync by snapshots, not by lockstep.
- **Pure.** `packages/sim` uses no rendering, DOM or Node-only code, because it runs both on the server and in the browser.
- **Scaling.** Enemy count, health and loot scale with the number of heroes in or near a room, re-evaluated when heroes enter or leave, because the party may split up.
- **Camera.** Each tab's camera follows its own hero. The simulation knows nothing about cameras.
- **Dungeon generation.** Seeded: hand-built room templates stitched by a graph generator.
- **Performance.** On the server: tick time under 4 ms for 10 heroes and about 100 enemies, so one processor core carries several sessions. On clients: sprite batching and object pooling; a typical company laptop with integrated graphics sets the budget.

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

- **Team lead account.** Email address, session credits, purchase and invoice records, list of past sessions with their team summaries. Sign-in by one-time code sent by email; no password.
- **Team members.** No account. Name and hero live in the session on the server and in the browser's local storage for rejoining; they are deleted from the server when the session ends, except what the team summary shows.
- **Session state** lives in the game server's memory and is saved at each floor change, so a server restart costs at most one floor.
- **Assets** are static files, cached by the browser after the first visit.

## Backend on AWS

| Service | AWS building block | Purpose |
| --- | --- | --- |
| Web game, admin page and assets | S3 and CloudFront | Serves everything over HTTPS |
| Game server | Node service on Fargate | Sessions, simulation, snapshots, limits |
| Media server | LiveKit on EC2 or Fargate, with its TLS relay | Voice and video for each session |
| Accounts and credits | Cognito and DynamoDB | Team lead sign-in, session credits, session records |
| Payment | Lambda, with a web payment provider and the store APIs | Card payment with invoice; verifies App Store and Google Play transactions; adds credits |
| Config and telemetry | S3 and a small ingest endpoint | Balance values, crash and session metrics |

Until an AWS account is connected, the game server and media server run only locally and in CI, and the playtest site on GitHub Pages offers local mode for one player.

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

## Development order: no native builds and no real payment until Beta

| Work | Before Beta | Beta |
| --- | --- | --- |
| Gameplay, content, balance | All of it | Nothing |
| Game server, networking, join, reconnect | Local server, browsers and bot clients; on AWS once connected | Hardening |
| Voice and video | Local media server; on AWS once connected | Hardening on company networks |
| Admin controls | Mobile web page | Capacitor projects for iOS and Android, store listings |
| Accounts | Fake sign-in | Real email sign-in |
| Payment | Fake store that grants credits | Web payment with invoices, StoreKit, Google Play Billing |

## Trust and safety

- The server validates every input and admin command. Admin commands need the team lead's signed-in session.
- All game logic and all limits run on the server, so a modified client can neither cheat nor extend a trial.
- Sessions are invite-only by link. Voice and video are live only and never recorded. The team lead can mute or remove a player. No text chat, no user-generated content other than player names, which are length-limited and filtered.
- Personal data is kept to the team lead's email address and purchase records.

## Testing

- Unit tests run the simulation headless: many seeded runs to check balance and catch crashes.
- Netcode tests run server and clients over an in-memory transport that adds latency, jitter and loss, and check prediction error and snapshot size.
- A bot client simulates 10 players against a local game server for load and soak tests; several sessions at once measure how many one core carries.
- Playwright opens 10 game tabs and the admin page against a local game server and plays a scripted session end to end.
- Voice and video are tested in Playwright with the browser's fake microphone and camera against a local media server: join, mute, admin mute, reconnect.
- Human online sessions of 4 and 8 to 10 players at each milestone gate, including colleagues who do not usually play games.
