# Session limits (M1-13)

| Plan | Players | Time |
| --- | --- | --- |
| trial | 2 | 1 hour |
| team | 10 | 4 hours |

The server sets the plan when it creates a session; no client can. Until payment exists, `SESSION_PLAN=team` on the server makes team sessions (`npm run dev` does), anything else is a trial. Time is wall-clock time from the first start, through pauses, restarts and an empty session. The lobby before the first start has no limit. Known gap until there are accounts: anyone can create another trial. Ten minutes before the end the players and the lead are warned (`timeLeft`); at the end the session ends.

## Atlas pages

The game always has `atlas` (the room), `living` (small plants and critters) and the heroes that are played (on floor 0 all three). On top come the pages of three floors: the one the party is on, the one before and the next one, also across places. All else is freed. Lists: `apps/game/src/pages.ts`. `tools/art/test/atlas.test.ts` checks:

| Limit | Value | Now |
| --- | --- | --- |
| Download at the start (with `surface`) | under 10 MB | 8.3 MB |
| Download a floor adds to the one before | under 7 MB | 5.2 MB (floors 6 and 9) |
| Graphics memory: three floors and all three heroes | under 600 MiB | 579 MiB (floors 9 and 10) |
| Of that, the quest page (`quests`), only with a quest on; not in the 579 | under 4 MiB | 3 MiB |
| Of that, one holiday page (`fest-...`), only in its season | under 2 MiB | 0.8 MiB at most (`fest-lunarnewyear`) |
| Each page | at most 4096 pixels either way | 4096 x 4018 (`stumphorn`) |

Graphics memory in MiB, normals at half size included, with all three heroes; a party without a Warrior has 63 less, without a Cleric 56, without a Ranger 38:

| Floor | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| MiB | 219 | 244 | 367 | 392 | 419 | 403 | 429 | 454 | 460 | 579 | 579 |

This is what fiends and bosses at twice the canvas cost, and the owner's choice (2026-12-22: "all bosses", "yes. always keep three floors"); before, one place at a time was loaded and the limit was 300 MiB. Not yet tried on an office laptop with shared graphics memory. If it is too much there, the cheapest cuts are the floor before and the bosses' second pages.

While the game runs, pictures are decoded beside it (`pageLoader.ts`): on an M1 Pro the largest page stops the game for 30 to 50 ms, seldom 90, instead of 200 to 240 ms.

Weapons and armour of the heroes (`warrior_w1` and so on, #65) come on top once they are rendered: only the looks somebody wears are loaded, and freed 10 s after the last one is gone; the plain weapons are loaded at the start. Not yet measured, because the art is not there yet.

## Compressed art (M1-33, default since 2026-12-23)

The game loads BC7 copies of the pages (`tools/art/compress.py`), a byte a pixel instead of four, so the graphics memory in the table above is about a quarter; three floors are kept, as before. The download is larger, Brotli-packed: about 19 MiB at the start instead of 8, and about 32 MiB for floor 9's figures instead of 7. The owner chose this, so the download limits above hold for the original pages only. A floor that is not there within 0.3 s is covered by a loading screen. The copies are used by `scripts/solo.command` and on AWS. The originals are used on GitHub Pages, where the copies were not made, on a computer without BC7, and with `?original`. Not yet tried on an office laptop.
