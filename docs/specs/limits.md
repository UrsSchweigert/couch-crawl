# Session limits (M1-13)

| Plan | Players | Time |
| --- | --- | --- |
| trial | 2 | 1 hour |
| team | 10 | 4 hours |

The server sets the plan when it creates a session; no client can. Until payment exists, `SESSION_PLAN=team` on the server makes team sessions (`npm run dev` does), anything else is a trial. Time is wall-clock time from the first start, through pauses, restarts and an empty session. The lobby before the first start has no limit. Known gap until there are accounts: anyone can create another trial. Ten minutes before the end the players and the lead are warned (`timeLeft`); at the end the session ends.

## Atlas pages

The game loads `atlas` and `heroes` at the start and, on top, the page of the place the party is in: `crypt` (Old Clapper), `moss`, `ice` or `final`. It removes a place's textures before it loads the next. `tools/art/test/atlas.test.ts` checks:

| Limit | Value |
| --- | --- |
| Download at the start (`atlas`, `heroes`) | under 8 MB |
| Download of each place page | under 6 MB |
| Graphics memory: the start pages and one place page | under 256 MiB |
| Each page | at most 4096 pixels either way |
