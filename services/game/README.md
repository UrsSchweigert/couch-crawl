# Game server

Node service that runs the simulation from `packages/sim` for every session and is the authority for it. Players' game tabs and the team lead's admin controls connect to it over WebSockets. Runs locally and in CI first, on AWS later.

```
npm run dev                        # game server (port 8787) and game app together
npm run dev -w @couch-crawl/game-server
```

- `POST /sessions` creates a session and returns `{"code"}`.
- `ws://host:8787/s/<code>?role=client` joins it. Text frames are reliable messages, binary frames are input packets.
- `GAME_PORT` and `HOST` change where it listens (default `127.0.0.1:8787`).
- Not there yet: authentication and session limits (M1-13), rejoin (M1-06).
