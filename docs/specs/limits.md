# Session limits (M1-13)

| Plan | Players | Time |
| --- | --- | --- |
| trial | 2 | 1 hour |
| team | 10 | 4 hours |

The server sets the plan when it creates a session; no client can. Until payment exists, `SESSION_PLAN=team` on the server makes team sessions (`npm run dev` does), anything else is a trial. Time is wall-clock time from the first start, through pauses, restarts and an empty session. The lobby before the first start has no limit. Known gap until there are accounts: anyone can create another trial. Ten minutes before the end the players and the lead are warned (`timeLeft`); at the end the session ends.

## Atlas pages

The game always has `atlas` (the room), `fiends` (those of the crypt) and `warrior`, `cleric` and `ranger`, and on top the page of the place the party is in: `surface` (floor 0, loaded at the start), `crypt` (Old Clapper), `moss`, `ice` or `final`. It removes a place's textures before it loads the next. `tools/art/test/atlas.test.ts` checks:

| Limit | Value | Now |
| --- | --- | --- |
| Download at the start (with `surface`) | under 12 MB | 10 MB |
| Download of each place page | under 6 MB | 3.1 MB (`moss`) |
| Graphics memory: the start pages and one place page | under 300 MiB | 282 MiB (`ice`) |
| Each page | at most 4096 pixels either way | 4096 x 3602 (`ice`) |

Graphics memory in MiB, normals at half size included: `atlas` 25, `fiends` 30, `warrior` 63, `cleric` 56, `ranger` 38; `surface` 14, `crypt` 19, `moss` 58, `ice` 70, `final` 26. The limits were 8 MB and 256 MiB until heroes and tiles were rendered at twice the canvas (owner, 2026-12-22).
