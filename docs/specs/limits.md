# Session limits (M1-13)

| Plan | Players | Time |
| --- | --- | --- |
| trial | 2 | 1 hour |
| team | 10 | 4 hours |

The server sets the plan when it creates a session; no client can. Until payment exists, `SESSION_PLAN=team` on the server makes team sessions (`npm run dev` does), anything else is a trial. Time is wall-clock time from the first start, through pauses, restarts and an empty session. The lobby before the first start has no limit. Known gap until there are accounts: anyone can create another trial. Ten minutes before the end the players and the lead are warned (`timeLeft`); at the end the session ends.
