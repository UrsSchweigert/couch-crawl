# Game server

Node service that runs the simulation from `packages/sim` for every session and is the authority for it. Players' game tabs and the team lead's admin controls connect to it over WebSockets. Runs locally and in CI first, on AWS later.

```
npm run dev                        # game server (port 8787) and game app together
npm run dev -w @couch-crawl/game-server
```

- `POST /sessions` creates a session and returns `{"code", "adminKey"}`.
- `CREATE_KEY` set: a `POST /sessions` with the header `X-Create-Key` gets a team session, one without it or with a wrong one nothing (403); booked links need no key. Unset: `SESSION_PLAN` decides.
- `POST /sessions/<code>/invitations` with `{"from", "players": [{"name", "address"}]}` and the header `X-Create-Key` sends invitation mails and answers `{"results"}`, one of `sent`, `refused`, `failed`, `unsure`, `off` for each player, or 429 when a limit is reached. Without `MAIL_SOCKET`, so also locally, nothing is sent and every result is `off`.
- `src/mailMain.ts` is the program behind `MAIL_SOCKET` that sends through SES. It runs only on AWS. Neither may log a name or an address.
- Voice chat: with `LIVEKIT_URL` (as the tabs reach it), `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` set, the server makes the voice rooms, hands out tokens and `GET /voice` answers `{"voice": true}`. `LIVEKIT_API_URL` is for a server that reaches the media server another way. The keys of `livekit-server --dev` are refused for any address but this computer's. `npm run dev:voice` starts everything with a local media server (`brew install livekit`); `npm run e2e:voice` tests it on ports of its own.
- `GET /health` returns `{"idleSeconds", "players"}`. `idleSeconds` counts since a player was last connected, a team session was created or the server started (players waiting in a trial that never started do not count); the server on AWS stops at 30 minutes (`infra/aws`).
- `ws://host:8787/s/<code>?role=client` joins it. Text frames are reliable messages, binary frames are input packets.
- `DECISION_FILE` names the file in which mutes, removals and the switch of the shared link of booked sessions outlive a restart (`docs/03-system-design.md`, "What outlives a restart"). Unset: nothing is written.
- `RUN_FOLDER` names the folder in which the runs of booked sessions outlive a restart (same section). Unset: nothing is written.
- `GAME_PORT` and `HOST` change where it listens (default `127.0.0.1:8787`).
- On AWS it runs as one bundled file behind Caddy, which holds the certificate (`infra/aws/README.md`).
