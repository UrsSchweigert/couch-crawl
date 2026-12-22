# Game server

Node service that runs the simulation from `packages/sim` for every session and is the authority for it. Players' game tabs and the team lead's admin controls connect to it over WebSockets. Runs locally and in CI first, on AWS later.

```
npm run dev                        # game server (port 8787) and game app together
npm run dev -w @couch-crawl/game-server
```

- `POST /sessions` creates a session and returns `{"code", "adminKey"}`.
- `CREATE_KEY` set: a `POST /sessions` with the header `X-Create-Key` gets a team session (403 if the key is wrong), one without it a trial, of which only 3 exist at once. Unset: `SESSION_PLAN` decides.
- `GET /health` returns `{"idleSeconds", "players"}`. `idleSeconds` counts since a player was last connected, a team session was created or the server started (players waiting in a trial that never started do not count); the server on AWS stops at 30 minutes (`infra/aws`).
- `ws://host:8787/s/<code>?role=client` joins it. Text frames are reliable messages, binary frames are input packets.
- `GAME_PORT` and `HOST` change where it listens (default `127.0.0.1:8787`).
- On AWS it runs as one bundled file behind Caddy, which holds the certificate (`infra/aws/README.md`).
