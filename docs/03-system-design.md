# System design

The host is a web page shown on the TV, and the whole game runs inside that browser tab. iPhone apps are remote controls: they send input and show each player's private screen. There is no Apple TV app and no game engine editor.

```
 iPhones (up to 10)                         TV: web app in a browser tab
 +---------------------------+   input, 60/s   +---------------------------+
 | Touch controls            | --------------> | Session: QR join, 10 slots|
 | Private screen            |                 | Game simulation (authority)|
 | Hero profile              | <-------------- | Renderer and audio        |
 +---------------------------+ private UI, voice +-------------------------+
              |                                             |
              v                                             v
 +-----------------------------------------------------------------------+
 | Online services: AWS (static hosting, signalling, relay, voice,       |
 | purchase check), Apple (iCloud profile backup, Game Center)           |
 +-----------------------------------------------------------------------+
```

Phones and the host find each other through a small signalling service, then talk directly over the local network where it allows.

## Technology stack

Everything is TypeScript: plain text code that an AI coding agent can write, run and test from the command line. Nothing depends on an editor with binary scene files.

| Layer | Choice | Reason |
| --- | --- | --- |
| Language | TypeScript everywhere | One language for host, simulation, controller, backend and tests |
| Game framework | [Phaser 4](https://github.com/phaserjs/phaser) | 2D WebGL framework with sprites, tilemaps, cameras, audio; made for pixel art |
| Build | Vite | Instant reload in the browser |
| Simulation | Own TypeScript module with no rendering code (`packages/sim`) | Runs headless in Node for automated tests and bots; can move to a server later |
| Protocol | `packages/protocol` | Message types and binary input packets shared by host and controller |
| Levels | Room templates as text map files (LDtk or Tiled JSON) | The generator stitches them together |
| Art | Pixel art generated with PixelLab, cleaned up by a pixel artist | Cheap to produce, light to render |
| Controller UI | TypeScript web client (`apps/controller`) | Runs in a browser during development, inside the iPhone app at release |
| iPhone app | Thin Swift shell around the controller | Adds purchases, haptics, microphone handling, keep-awake |
| Tests | Vitest for the simulation, Playwright for host plus 10 controllers | Whole sessions run unattended in GitHub Actions |
| Automation | GitHub Actions | CI, the autonomous agent, art generation, deploys |

Alternatives considered: PixiJS 8 (faster bare renderer, more to build by hand), Godot 4 (editor-centred), Unity (scenes and prefabs live in the editor, not in code).

## Repository layout

```
apps/host          Phaser host shown on the TV
apps/controller    Web controller (later wrapped in the iPhone shell)
packages/sim       Headless game simulation, no rendering imports
packages/protocol  Shared message types and packet encoding
services/signalling  WebSocket signalling service (AWS)
tools/art          Asset manifest and generation scripts
ios/               Swift shell (Beta phase only)
docs/              Product and design documents (source of truth)
ops/               Agent state: backlog, decisions, questions, logs
```

## Art pipeline

Sprites are generated through the PixelLab API and committed to the repository like code.

- **PixelLab for game sprites.** Its [API](https://api.pixellab.ai/v2/llms.txt) produces characters in 4 or 8 directions, animations, tilesets, isometric tiles and map objects. An [MCP server](https://www.pixellab.ai/mcp) is configured in `.mcp.json`.
- **fal.ai for everything else.** Key art, backgrounds, store and marketing images, image-to-pixel-art conversion.
- **Asset manifest.** `tools/art/manifest.json` lists every hero, enemy, tile and item with its prompt, size and animations. A script reads it, calls the APIs and writes sprite sheets plus atlas files for Phaser. Re-running regenerates only what changed.
- **Style lock.** One palette, one tile size and a small set of reference sprites are passed to every call.
- **Keys.** `PIXELLAB_API_KEY` and `FAL_KEY` are GitHub Actions secrets. Never commit them.
- **Spend cap.** See `ops/SPEND.md`.

Limits: attack and death animations need the most retries, generation sizes are capped so large bosses are assembled from parts, and generated sprites need a human cleanup pass before launch.

## Getting the web app onto the TV

| Route | Quality | Note |
| --- | --- | --- |
| Laptop or Mac with an HDMI cable | Best | Recommended setup and the performance reference |
| Console browser | Good | Test on current Xbox and PlayStation browsers |
| Smart TV or streaming stick browser | Varies | Often slow; support a tested list only |
| Casting a browser tab | Playable | Adds picture delay |

The page runs full screen, holds a wake lock, and renders pixel art at a low internal resolution scaled up in whole steps.

## Networking

- **Transport.** WebRTC between each phone and the host tab: an unreliable data channel for input, a reliable one for control and state, and audio tracks for voice.
- **Signalling.** A WebSocket service matches phones to a host by session code and exchanges the WebRTC setup messages.
- **Local path.** On shared Wi-Fi the connection runs directly between phone and host. Where that fails, a TURN relay carries the traffic.
- **Internet needed.** Loading the page and joining require a connection; play then continues over the local path.
- **Development transport.** Before WebRTC exists, host and controller tabs on one machine talk over `BroadcastChannel` behind the same `Transport` interface. Tests use an in-memory transport.

| Channel | Direction | Content | Rate |
| --- | --- | --- | --- |
| Input (unreliable) | Phone to host | Sequence number, stick vector, button bitmask; 16 bytes | 60 per second |
| Control (reliable) | Phone to host | Join, hero profile, equip, spend point, shop, vote | On action |
| State (reliable) | Host to phone | Health, resource, cooldowns, loot drops, inventory changes, haptic cues | On change, capped at 20 per second |
| Voice (audio) | Both ways | Opus speech | Continuous while talking |

Lost input packets are ignored; the host always uses the newest. Messages carry a version field so an outdated controller can be told to update.

## Join flow

1. The host opens the game's web address on the TV device. The page shows a QR code and a short session code.
2. A guest scans the code with the iPhone camera. It opens the controller (browser during development, the app at release).
3. The controller connects through signalling and sends its hero profile and purchases. The host assigns a slot, colour and number.
4. The guest picks a class on the phone and spawns next to the party.
5. If the phone locks or drops, the hero follows the party on autopilot for 30 seconds, then leaves. Rejoining with the same code restores it.

## Game simulation

- **Fixed tick.** 60 updates per second in the host tab; rendering interpolates.
- **Deterministic.** All randomness comes from a seeded generator. The same seed and inputs give the same run.
- **Scaling.** Enemy count, health and loot scale with the number of heroes in or near a room, re-evaluated when heroes enter or leave, because the party may split up.
- **Camera.** The simulation exposes hero positions and group clusters; the host renderer picks the view: free zoom to fit all heroes down to a readable limit, then a main view on the largest group plus inset windows for far-away groups, then a map-style overview as the last resort.
- **Dungeon generation.** Seeded: hand-built room templates stitched by a graph generator.
- **Performance.** Sprite batching, object pooling and a hard cap on live enemies. A mid-range laptop sets the budget.
- **Latency target.** Under 80 ms from touch to visible reaction, excluding the TV's own processing.

## Voice chat and audio

Game audio plays from the web page through the TV; party voice chat runs through each phone's microphone and speaker.

- **Room-aware routing.** Phones that reach the host over the same local network count as one room and do not play each other's voices. Voice is routed only between rooms.
- **Push-to-talk is the default**, because phone microphones pick up the TV.
- **Controls.** Mute, push-to-talk button, per-player volume, a speaking indicator next to the hero on the TV.
- **Safety.** Voice is optional, nothing is recorded, sessions are invite-only by code.

Voice pays off when some players are not on the couch. Remote play (the host tab streaming its picture over WebRTC through a media server) is an open decision; do not build it before the owner decides.

## Data and persistence

- **Hero profile** (unlocks, stash, cosmetics) lives on the phone; backed up to iCloud by the iPhone app at release, local storage before.
- **Run in progress** is kept in the host browser's storage and mirrored to the phone of the player who started the session.
- **Purchases.** The phone presents its signed App Store transactions; an AWS endpoint verifies them and returns a short-lived unlock token. Fake store until the Xcode phase.
- **Assets** are static files, cached by the browser after the first visit.

## Backend on AWS

The simulation never runs in the cloud.

| Service | AWS building block | Purpose |
| --- | --- | --- |
| Web app and assets | S3 and CloudFront | Serves the host page and the controller client over HTTPS |
| Signalling | Small WebSocket service on Fargate or API Gateway | Session codes and WebRTC setup |
| Relay and voice | TURN and a WebRTC media server (for example LiveKit) on EC2 | Fallback path, voice between rooms |
| Purchase check | Lambda | Verifies App Store transactions, issues session unlock tokens |
| Config and telemetry | S3 and a small ingest endpoint | Balance values, crash and session metrics |

Until an AWS account is connected, playtest builds deploy to GitHub Pages from GitHub Actions.

## Everything runs in the cloud

No step needs the owner's computer.

| Work | Where it runs |
| --- | --- |
| Implementation by the agent | GitHub Actions (`.github/workflows/drive.yml`) |
| Tests and type checks | GitHub Actions (`ci.yml`, and as a gate inside `drive.yml`) |
| Playtest builds | GitHub Pages (`deploy.yml`) |
| Art generation | GitHub Actions, with PixelLab and fal.ai keys as secrets |
| AWS deploys | GitHub Actions with an OIDC role (once the owner connects AWS) |
| iPhone app build and TestFlight upload | GitHub Actions macOS runners (Beta phase) |

## Development order: no Xcode until Beta

| Work | Before Beta | Beta (Xcode phase) |
| --- | --- | --- |
| Gameplay, content, balance | All of it, in the browser | Nothing |
| Host on the TV | All of it | Nothing |
| Controller layout and private screens | Browser on real phones | Wrapped in the Swift shell |
| Networking, join, reconnect, voice | Browsers and bot clients | Audio session handling on iPhone |
| Haptics | Stubbed | Core Haptics patterns |
| Purchases | Fake store | StoreKit, sandbox, TestFlight |
| Profile backup | Local storage | iCloud |

## Trust and safety

- The host validates every action, so a modified controller cannot grant itself items mid-run.
- Host code runs in a browser and profiles sit on phones, so both can be tampered with. Stakes are low in co-op; purchases are checked on AWS.
- No text chat, no user-generated content.

## Testing

- Unit tests run the simulation headless: many seeded runs to check balance and catch crashes.
- A bot client simulates 10 controllers for load and soak tests.
- Playwright opens the host and 10 controller tabs and plays a scripted session end to end.
- Human party sessions of 8 to 10 players at each milestone gate.
