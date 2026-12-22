# Decision log

Decisions made by the agent (or during setup). Newest first. One or two lines each: what, why, how to undo. Owner decisions live in `docs/decisions.md`.

| Date | Decision | Why | Undo cost |
| --- | --- | --- | --- |
| 2026-12-22 | Enemies and waves as in `docs/specs/enemies.md` (protocol 4); Boulderback stops at 120 while waiting. Waves run only once the team lead starts (local mode: at once). Until M1-12 a hero at 0 health stays down until restart | M1-09 | Low |
| 2026-12-22 | Look D chosen by the owner (D6, D18 changed). Lighting is tested in Phaser (M1-10a) before the art pipeline; study scripts and pictures kept in `tools/blender/study` and `docs/art` | Lighting is unmeasured | Low |
| 2026-12-22 | Warrior numbers and rules as in `docs/specs/warrior.md`; action packed into the snapshot's kind byte (protocol 3). Deferred: the own swing is drawn when the server confirms (about 100 ms), not on the key press; damage numbers wait for enemies (M1-09), a real HUD for M1-11 | M1-08 | Low |
| 2026-12-22 | Team lead controls: the creator of a session gets an admin key; phases lobby, running, paused, ended; heroes can move in the lobby; restart is a fresh world. Known limits until accounts exist (M2): the key stays in the browser that created the session (phone page or in-game panel, not both); a player gone for over 30 s cannot be removed; a client that clears its storage can rejoin unless locked; idle sockets could crowd out a reconnect | M1-07 | Low |
| 2026-12-22 | Join flow: rejoin token per tab and per browser, with a browser lock telling a reload from a second tab; join within 10 s; autopilot walks towards the nearest connected hero; the last 40 departed players are remembered (someone with the link could push them out); an away hero keeps its slot, so a full session stays full for 30 s | M1-06 | Low |
| 2026-12-22 | Isometric view only in the client (2:1, 1.5 px per unit, 960x540, camera centred on the own hero); controls are screen relative and converted to world directions; heroes are labelled "Player N" until the join flow | The simulation stays flat | Low |
| 2026-12-22 | Owner's rule: every new cost is planned and confirmed first, and the cap is raised step by step (`ops/SPEND.md`) | Said by the owner | Owner only |
| 2026-12-22 | IAM user `crawl-agent` with name and tag scoped policies and a permissions boundary (`infra/aws/`), region eu-central-1. Root only on the owner's explicit instruction | Owner asked for a user for the agent, prefix `crawl`, in a shared account | Low: delete the user and `crawl-*` policies |
| 2026-12-22 | `scripts/agent-start.sh` also loads the gitignored `.env` in the clone | Asked for by the owner | Low |
| 2026-12-22 | Client netcode: replay unacknowledged inputs, ease corrections in (15% per tick, snap beyond 120 units), draw others 6 ticks in the past without extrapolation. Server repeats a stale input for 12 ticks only | Stalls made the own hero jump up to 45 units | Low |
| 2026-12-22 | Online mode is `?online` / `?code=` in the address, server on the same host, port 8787 (`GAME_PORT`). `.claude/launch.json` is committed | Enough until the join flow (M1-06); the public site stays local mode | Low |
| 2026-12-22 | Snapshot: 12-byte header, 10 bytes per entity, at most 1,200 bytes (118 entities); all heroes, other entities within 640 units, nearest first. Projectiles will need room (ordering or delta compression) | Minimap needs every hero; one network packet | Low |
| 2026-12-22 | Game server: `ws`, run with `tsx` (no build step), `concurrently` for `npm run dev`; 8-character codes; sessions dropped after 10 minutes empty; 5 s heartbeat; listens on 127.0.0.1 unless `HOST` is set | Fewest moving parts; safe default on the owner's computer | Low |
| 2026-12-22 | The server applies one queued input per tick (target 2, max 6) instead of only the newest | Lets the client replay unacknowledged inputs exactly | Low |
| 2026-12-22 | Protocol 2: input packet is 18 bytes; the reserved byte became flags (bit 0: aim set) and a u16 aim angle was appended. Without aim the simulation applies aim assist | Aim needs only a direction | Low |
| 2026-12-22 | Aim assist: nearest target within 240 units and 60 degrees of the facing direction | First balance guess, constants in `packages/sim/src/aim.ts` | Low |
| 2026-12-22 | Controls use physical key codes; M switches keyboard and mouse scheme until there is a settings screen | Same key positions on QWERTZ and AZERTY | Low |
| 2026-12-22 | M1 work started while M0-05 was blocked | The block was a repository setting, not code | Low |
| 2026-12-22 | With the owner's go-ahead the agent enabled the CI, Deploy and mentions workflows, Dependabot alerts and approval for all outside contributors' workflow runs | Owner: "you can switch things on in github" and asked to protect the repo | Low |
| 2026-12-22 | The agent may run `scripts/ship.sh` but not `git push`; `ship.sh` refuses to run if it differs from `origin/main`, and edits to it are denied in the agent settings | Owner asked the agent to ship by itself; the gate stays outside the agent's control | Low |
| 2026-12-22 | Interactive sessions start in `acceptEdits` mode: file edits run without asking, other commands outside the allow list ask | The owner may be watching on their own computer; adjustable with `AGENT_PERMISSION_MODE` | Low |
| 2026-12-22 | Scheduled cloud runs are off; `drive.yml` stays as a manual fallback without Blender | Two agents pushing to `main` at once would conflict | Low |
| 2026-12-21 | Without `AGENT_PUSH_TOKEN`, `drive.yml` strips workflow file changes from the run's commits, pushes the rest and posts the changes as a patch in an issue; anything not pushed is kept as a git bundle artifact for 14 days | The second run lost 5 commits because one touched `deploy.yml` and even parking was refused | Low |
| 2026-12-21 | The backlog lives in GitHub issues labelled `task`, ordered by the id in the title; `ops/BACKLOG.md` keeps milestones and gates; tasks close through `Closes #n` in the finishing commit | Asked for by the owner; an issue closes only when the work has reached `main` | Low |
| 2026-12-21 | Assets: code first, then PixelLab for pixel art and fal.ai for images, sound, music and speech; no further providers | One key covers many models; fewer accounts and terms to check | Low |
| 2026-12-21 | Sound effects start as code synthesis; model-made audio begins in M2 | Free, repeatable, and the agent cannot judge audio by ear | Low |
| 2026-12-21 | One secure WebSocket per client to the game server on port 443; no direct connections between players, no relay service | The server is the hub now (D8); passes company proxies | Low |
| 2026-12-21 | The existing in-tab simulation stays as local mode for one player | Keeps the GitHub Pages playtest site useful before AWS exists | Low |
| 2026-12-21 | Purchases are session credits on the team lead's account; limits are enforced on the game server | One model for both payment routes (D16) and the trial (D15) | Medium |
| 2026-12-21 | No unlocks or progress for players between sessions; a team record on the team lead's account instead | All content is included (D15) and players have no accounts (D17) | Low |
| 2026-12-21 | `services/relay` became `services/game` (README stub) | The relay is not needed with a game server | Low |
| 2026-12-21 | Voice chat uses a self-hosted LiveKit media server, not direct connections between browsers | 10 participants; admin mute; fallback path for company networks; open source; runs locally and in CI | Medium |
| 2026-12-21 | Voice chat is built in M2, not M1 | M1 proves the game and netcode first; pilots with teams start at the vertical slice | Low |
| 2026-12-21 | Default input is keyboard only with aim assist; the mouse scheme is optional | Players are colleagues on trackpad laptops, many without gaming experience | Low |
| 2026-12-21 | The relay stays as permanent fallback even after direct connections exist (superseded the same day by the game server, D8) | Company networks often block direct connections | Low |
| 2026-12-21 | Relay first: all session traffic goes through a WebSocket relay; direct WebRTC connections move to Alpha (superseded the same day by the game server, D8) | Simplest path that works across home routers and in CI | Low: both sit behind `Transport` |
| 2026-12-21 | Clients are synced by snapshots (20 per second) with prediction of the own hero, not by lockstep | Tolerates loss and drop-in with 10 players | Medium |
| 2026-12-21 | No host migration in 1.0; a lost host tab pauses the session for 2 minutes, then ends it (superseded the same day by the game server, D8) | Migration is costly; saved run state covers reloads | Medium |
| 2026-12-21 | `apps/controller` became `apps/admin`, `services/signalling` became `services/relay` (both were README stubs) | Match the new premise | Low |
| 2026-12-08 | npm workspaces, packages consumed as TypeScript source (no build step for libraries) | Fewest moving parts; Vite and Vitest compile on the fly | Low |
| 2026-12-08 | Input packet is 16 bytes: version, buttons u16, seq u32, stick as two f32 | Matches the system design; room for 16 buttons | Low |
| 2026-12-08 | mulberry32 as the seeded RNG | Tiny, fast, good enough for gameplay; state fits a u32 for save and hash | Low |
| 2026-12-08 | The agent commits locally; the workflow re-runs the check and pushes | A failing run can never break `main` | Low |
| 2026-12-08 | Playtest builds go to GitHub Pages until AWS is connected | Free HTTPS with no account setup | Low |
| 2026-12-08 | Development transport is `BroadcastChannel`, then WebRTC (superseded on 2026-12-21: then the relay) | Lets the prototype be played and tested before any server exists | Low |
| 2026-12-21 | ESLint with typescript-eslint recommended, Prettier width 100; lint bans Math.random and Date.now in packages/sim | Enforces hard rule 2 mechanically | Low |
| 2026-12-22 | The first room is a text map in the simulation, not LDtk or Tiled; packs appear when a hero is within 360 and replace the timed waves; the room starts over 5 s after a hero reaches the open exit | One room needs no editor; floors come later | Low |
| 2026-12-22 | Lit sprites share one atlas; Phaser's light shader is patched at run time for elliptical pools; lighting goes off above 22 ms mean frame time and stays off until L | Lit objects with different textures cost a draw call each; a shader patch is smaller than an own lighting pass | Low |
| 2026-12-22 | Mouse controls on request: click to walk, click an enemy to attack it, right click casts at the pointer; keyboard and mouse work together and the M mode switch is gone. Built on the client from ordinary input packets | The owner asked for mouse play; the server and protocol stay unchanged | Low |
| 2026-12-22 | Floors are generated at random from seeded sections with thin walls and doors (owner asked); the server sends only the seed and the open doors | A seed is cheaper to send than a map and needs no editor | Low |
| 2026-12-22 | On the owner's requests: thin walls 36 units high that fade in front of the hero, doors one hero wide that swing and can be shut (E or click), a light radius around the own hero | The owner playtested and asked; all client or small simulation changes | Low |
| 2026-12-22 | Barrels, crates, drops and traps (#41); seeing armed traps belongs to a later scout-type class; a wipe takes back the gold and items found on that floor | Owner asked; no farming by dying | Low |
| 2026-12-22 | Downed heroes are revived by standing next to them (no key); all down ends the run until the lead restarts. Replaces the restart of the floor and its gold rule after a wipe | Non-gamers need no button; M1-12 | Low |
