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

## Capacity

`capacity.ts` plays whole sessions of bots over real WebSockets against any server and prints, for each session, tick time (mean, p95, worst), late ticks, snapshot rate and round trip, and how busy the machine was (#120). `capacityServer.ts` is the game server with a watch on its ticks; it also keeps about 100 enemies near the party and nobody falls. It is not for players: whoever reaches it can open sessions.

```
npx tsx tools/playtest/capacityServer.ts          # ports 8787 (game) and 8790 (figures)
npm run capacity -- --figures http://127.0.0.1:8790 --sessions 2 --seconds 60
```

- Passed: p95 tick under 4 ms, never under 60 ticks a second for longer than a second, at least 59.5 over the whole run, all bots still playing. A second counts as slow under 58 ticks, since the loop's own steps shift one or two into the next.
- Late: a tick that began more than one tick's length (17 ms) after its time.
- Against an ordinary game server (`--server https://...`, without `--figures`) there are only the figures the bots can see: it does not tell its tick times, and the enemies are those of the floor. Keys come from `CREATE_KEY` or `SESSIONS="<code>:<admin key>"` in the environment, never from the command line.
- `capacity.test.ts` plays two sessions for a few seconds in the gate. The run on AWS: `infra/aws/README.md`, "Capacity test".

## Gold and the merchant

`runs.ts --quests fifty,doors --seek` turns the quests on and lets the bots do them (`questBots.ts`); without `--seek` they walk past. It prints prisoners freed and doors opened for each run, and with `staff` (or `afternoons`, `table`, `race`, `card`) the steps of the King's Staff done, of 13, and the favours, of 4. With `--out` the file is written again after every run, so that a stop loses nothing that is finished. Numbers: `docs/specs/quests.md`. In the browser: `?watch&safe&quests=fifty,doors`.

`runs.ts --loot 50` lets the bots break half of the barrels they see and pick up the gold, `--shop` lets them buy in the camps, `--safe` keeps every run going to its end. The table then has the gold found, for gear and spent, the share broken, and how often each ware was bought. Numbers: `docs/specs/merchant.md`.

## Balance

`runs.ts --damage` makes the bots take damage in every camp and shop, `--lead` lets the lead intervene before a boss when half of the party is down, `--floors 4` ends a run after that floor, `--first 101` starts at another seed, `--brief` prints only the summary, and `--set '{"ELITE_POWER":[...]}'` tries other numbers in memory (which there are is in `numbers.ts`). `--healers`: one player, and the computer plays all others, as in the app. The summary has the falls by elite packs, ordinary packs and bosses. Numbers: `docs/playtests/m1-balance.md`.

Many runs at once: the workflow `balance.yml` plays them on GitHub's runners, see `docs/playtests/m1-balance.md`. It gives every machine a share (`--shard 2/16 --out file.json --minutes 45`) and prints one table of all files (`--merge directory`); `shards.ts` splits and merges.

## Boss fights alone

`npx tsx tools/playtest/bosses.ts --parties w,c,r,wc --profiles practised,casual` puts a party of bots, one letter each, before a boss with the boons and gear of that floor (`--floor 3`, 6, 9 or 10). `--secrets none` makes it tougher, `--heals 0,0` tries other rates of recovery in memory, `--damage`, `--lead`, `--healers` and `--set` are as in `runs.ts`. `--floor 13` is the Casting Hall with all four, for a party in legendary gear; it also counts how often a rule of the hall was broken and whether everybody had safe ground in reach (`hallRules.ts`). Numbers: `docs/playtests/m1-balance.md`.

## Below the King

`npx tsx tools/playtest/below.ts --parties parties.json --sizes 4,6,10 --runs 16` sends parties that have beaten the King through the Old Foundry (floors 11 and 12) into the Casting Hall. Where everybody is down they try that floor again, up to `--tries` times, as the lead can let them. The way to the King takes the longest and does not depend on the numbers below him, so each party plays it once and waits in the file, which is not for the repository. `--from 13` sends them straight to the hall with that gear, `--healers` and `--set` are as in `runs.ts`. Numbers: `docs/playtests/m1-balance.md`.

## Secrets and shrines

`runs.ts --hazards none`, `all` or some of `burrs,snuffed,bell,poison,confuse` leaves burrs, dark lamps, the Supper bell, poison and confusion out or in, to measure the share of each (`docs/specs/ailments.md`).

`runs.ts --secrets none|some|all` sets how many floor secrets count as found, and so how tough the bosses are; `--secrets seek` starts with none and lets the bots solve them (`secretBots.ts`). It prints how many they found, by kind and by run, with the time from setting out to solving. `--shrines on` lets them take the shrines they come by. Every run prints how long the boss fights took. Numbers: `docs/playtests/m1-balance.md`.

## Watching the bots

`npm run dev`, then open the game with `?watch&safe`: two Warriors, two Clerics and two Rangers play from floor 0 to the end screen, about 90 minutes at normal speed. They solve the floor secrets and take shrines on the way. The keys are listed on the page: 1 to 6 or Tab follow a hero, 0 the party, Left and Right change the speed up to 8x, Space pauses.

- `&safe`: the last one standing takes no damage until somebody is up again, so the party is never wiped. Without it a wiped party starts over with the next seed.
- `&bots=strong` or `&bots=new`: other bots than the casual ones.
- `&seed=7`: the same run every time. `&floor=N` and `&puzzle=N` work as in local play.

The bots are in `bots.ts`, shared with `balance.ts` and `runs.ts`; `party.ts` leads them through a whole run, and sets the party down at its goal when nothing has happened for a minute. The game loads both on the dev server only.
