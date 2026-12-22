# Playtest scripts

Deterministic bot sessions against the real server session and client netcode, headless (M1-14). `soak.ts` runs one, `soak.test.ts` is the short check in the gate, and

```
npm run soak            # 120 simulated seconds; or: npm run soak -- 600
```

prints server tick time, snapshot size, prediction error and how many sessions one core would carry. Measured on an Apple M1 Pro on 2026-12-22 with 10 players over 60 ms one way, 30 ms jitter and 20ss:

| | server tick, mean / p95 | snapshot, max | per player | prediction error, p95 / max | sessions per core (mean / p95) |
| --- | --- | --- | --- | --- | --- |
| play (3 restarts) | 0.10 / 0.31 ms | 532 bytes | 3.9 KiB/s | 3 / 33 units | 174 / 53 |
| 100 enemies | 0.38 / 0.68 ms | 1112 bytes | 21.7 KiB/s | 0.1 / 12 units | 44 / 24 |

That is the simulation and encoding only, not sockets or TLS, so take the session counts as an upper bound. Server tick times vary from run to run; bytes and prediction error do not.
