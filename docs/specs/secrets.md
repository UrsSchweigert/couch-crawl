# Floor secrets (M1-20, issue #43)

Every floor from 1 to 9 hides one secret. You notice a draught, a sign in violet slime or a ring of odd stones, work it out together in under a minute, and the whole party sees the next boss get smaller: "Secret found, 1 of 3: Old Clapper grows weaker." Nobody ever needs a secret to go on.

Units: ticks (60 per second), world units, cells of 20. Extends `run.md`; where they differ (boss health, the King's window), this spec wins.

## As built so far (2026-12-23)

- All four kinds; the hollow corner is the chamber's north-west one. The guide wisp (a floating light that led the party there) was built and is gone again (owner, 2026-12-24: the mark on the map is enough). Chime and motes are not built yet. Bots that seek are built (`--secrets seek`, criterion 10 is a test).
- The tougher bosses are built (the table below). The boss's name carries the factor, and the line under the goal reads "Secrets found: 1 of 9 · Old Clapper x1.5 · King x3". The panel before the boss shows to a hero in the arena while it sleeps. The gold banner and the count on the end screen are not built.
- Playtests count all as found unless told otherwise (`runs.ts --secrets all|some|none`), so the balance numbers are those of a party that finds everything. With none found six bots need 107 min instead of 87 (`../playtests/m1-balance.md`).
- The map's "?" shows after 5 minutes on the floor, not on seeing the chamber or after 4 minutes (owner, issue #62, later than this spec). With it, once a floor, the line "The ? on the map marks what is hidden here" for 4 s.
- The line near an object shows within 120; "Something is hidden on this floor" for 4 s on arriving; "Secrets found: N of 9" from the first one on.
- Protocol 32 (floors are generated differently; the hollow wall uses the fields there already are: `step` 1 means it has fallen).

## How they look and sound (#78, 2026-12-25)

- **Everything is a rendered model** (`tools/blender/hideaways.py`), once for each of the three places in its stone, wood, metal and growth (grit in the Crypt, moss and grass in the Mossworks, snow and icicles in the Icehouse), with the floor dark where it touches it. One page a place (`secrets-crypt`, `secrets-moss`, `secrets-ice`), of which only that of the place the party is in is loaded. The game's lights fall on them, and what stands casts shadows. Nothing is drawn as a flat shape any more. Braziers and other decoration keep away from them.
- **The signs** are invented and painted in violet slime that lies on the stone, breaks at its joints and has worn off in places: a bell for Old Clapper, a ladle for Mother Morel, two tusks for the Hog, a lantern for the King. The four counting stones bear one each, in this order; what there is only one of (lamp, chest, wall, barrel) bears that of the place's boss. One to four studs of bone on each stone tell the order, so nobody has to know the signs. The stones are a few old flags in the floor with a ragged edge, broken pieces and grit, grass or snow in the joints: no disc and no rim.
- **Not solved yet:** lamps and chest have a picture of light from the side and a rim from behind (`...Shape`), added faintly, so that their form and sign show in the dark without a glow. The slime of the stones glows a little, and strongly with small flames once a stone has been trodden in its turn. A lit lamp's flame, light and sparks shrink with the time it has left and gutter in the last seconds. Dust trickles from the pale wall. A few violet motes rise from chest and barrels.
- **Solved: witchfire** on every object: the four stones, the three lamps, the open chest, the three wrecks. Tongues of many heights that lick, lean and tear off (high at the back, low in front, so that the sign can be read; on the stones out of the joints in uneven clumps, seldom before the studs), embers that rise, a flickering violet light on floor, walls and heroes. The objects catch fire one after the other. It burns as long as the run lasts, also when the party leaves the floor and comes back: what is shown follows from `found` alone.
- **Unlike a warning:** violet (at least 40 degrees of hue from the warnings' red, a test), upright flames instead of flat shapes, and all light on the floor lies under the red.
- **Screams:** when a secret is found, every boss it weakens screams: that of the place unless it has fallen, then the Lantern King, 2.4 s later. Each has a clip of its own, as loud for everybody wherever they are. The clients see it from `found` (`apps/game/src/screams.ts`); no message was added. Somebody who joins later does not hear old ones.
- **Limits:** at most 88 flames and embers at once (four stones), about half with lighting off, standing still with reduced motion; at most four lights; each page under 3 MiB of graphics memory and 0.3 MB of download. Without WebGL there is no light on the objects, but the fire has its colours.
- Code: `secretView.ts`, `secretLooks.ts` (how it burns, tested), `witchTexture.ts` (its shapes, painted in code), `screams.ts`. `chalk` in the simulation still means "a barrel of the secret".

## Boss toughness

"Tough" is health only (owner's default). Each secret missing adds a quarter of the base health. Until 2026-12-23 it added all of it (4x with none found, the King 10x), then half (2.5x and 5.5x); the owner had it halved both times, first because runs took two hours, then after the first session (2026-12-30, #166). Damage, attacks, speed and called fiends stay as in `run.md`.

`health = base x (1 + 0.7 x (N - 1)) x tough`, bases 3000 / 4600 / 6750 / 5200.

| Secrets found in the boss's place | 0 | 1 | 2 | 3 |
| --- | --- | --- | --- | --- |
| `tough`, bosses of floors 3, 6, 9 | 1.75 | 1.5 | 1.25 | 1 |

| Secrets found in the run | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `tough`, the Lantern King | 3.25 | 3 | 2.75 | 2.5 | 2.25 | 2 | 1.75 | 1.5 | 1.25 | 1 |
| His shield stays down, s | 25.5 | 24 | 22.5 | 21 | 19.5 | 18 | 16.5 | 15 | 13.5 | 12 |

- **The window grows with him:** `window = 720 + 360 x (tough - 1)` ticks. With 12 s a much tougher King would need too many puzzle rounds. A window still takes at most a third of his health.
- A secret found while a boss is awake counts at once: maximum health, health and the King's `least` shrink by the same share. The window length is fixed when a puzzle is solved.
- A secret found after its place's boss has fallen still counts for the King. Unsolved ones can be fetched later: the stairs go both ways, until the party goes down to floor 10 (`run.md`, "The way to the last hall").

## Which secret, and where

- **One per floor 1 to 9.** Each place gets three different kinds of the four, in an order shuffled by the run seed (`floor seed - level`, as for the King's puzzle). Floors 0 and 10 have none.
- Placed by `generateFloor` with its **own** generator (`floor seed ^ SECRET_SALT`), after everything else, so the rest of the floor does not change.
- The **secret chamber** is a chamber that is not the start, the goal, the arena or next to the start, nor half of a hall in the Icehouse or a small chamber in the Crypt (#93), preferably off the shortest way to the goal, else any eligible one. Its furnishings, barrels and trap are removed; its pack stays.
- Every floor seed must yield a secret. Where the chosen kind finds no place (barrels), it becomes Counting stones.

| Kind | What is there | How it is solved | Line on screen |
| --- | --- | --- | --- |
| 1 Hollow wall | A corner of the chamber walled off (4 x 4 cells inside); 2 cells of that wall are paler brick, with dust trickling from them. A chest stands behind | A hero stands within 30 of the middle of the pale part for 90 ticks: it falls in. Then a hero walks to the chest (within 30) | "This wall sounds hollow. Lean on it" |
| 2 Counting stones | 4 round stones (radius 24) near the chamber's corners, with 1 to 4 studs, the numbers shuffled | Stand 30 ticks on each in the order of the dots. A wrong one takes one step back, once per step onto it | "Step on the stones: one dot first" |
| 3 Three lamps | 3 cold lamps in three corners | Touch (within 30) lights a lamp for 480 ticks; all three lit at once. Alone: about 4 s of walking | "Light all three lamps before the first goes out" |
| 4 Marked barrels | 3 barrels with a sign in violet slime on them: one in the secret chamber, two in chambers at most 3 doorways from it | Break all three, with any attack. No loot, no time limit | "Break the three barrels with a sign in violet slime" |

- Downed and away heroes do not count for standing, leaning or touching. Every class can do every kind.
- **Solved, and then together** (#166). One hero can do every riddle, but the secret is for several: once it is solved, a ring of light (radius 70) appears in the middle of the secret chamber, and enough of the party have to stand in it together for 2 s. Stepping out starts the 2 s anew. The "?" on the map shows the ring to whoever is elsewhere. Then the floor's bit is set in `found`, for good, everybody is healed and there is a chest with a name (`loot.md`).
- Counted are the heroes somebody steers, the downed among them too: they are helped up first. Bots neither count nor are asked for, so whoever plays alone with healers never sees the ring.

  | Heroes in the party | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | Needed in the ring | none | 2 | 2 | 3 | 4 | 4 | 5 | 5 | 6 | 6 |

- Leaving a floor resets an unsolved secret, chalk barrels included (a cleared floor otherwise shows all barrels broken). A solved one is shown solved (wall open, lamps, stones, chest and broken barrels in witchfire).
- A new run sets `found` to 0; a restart from the last boss beaten, to what it was when that boss fell. A restart from floor 10 keeps what was found until the party left floor 9.

## Hints (never required, never a gate)

| When | What the players get |
| --- | --- |
| Arriving on a floor | "Something is hidden on this floor" for 4 s |
| A hero within 200 of the secret chamber's middle | A soft chime (once per player per floor) and drifting motes over its objects |
| A hero within 120 of one of its objects | The kind's line, on that player's screen |
| The chamber has been seen, or 14400 ticks (4 min) on the floor | A "?" at the chamber on everybody's minimap, until solved |

## Leading the party there (owner, 2026-12-22)

The secrets are hidden, but players must be led to them: most are not gamers, and a secret nobody finds only makes the bosses harder. What stays secret is how it is solved, not where to go.

- **The minimap "?"** shows the way, after five minutes on the floor, or at once with the floorkeeper's map (`floorkeeper.md`). Once it is found a golden tick stands there (#172). Nothing in the dungeon itself leads there (owner, 2026-12-24).
- **The first line** says that there is something: "Something is hidden on this floor."
- Nobody has to follow: the stairs never wait for a secret.

## What the party sees

- **HUD**, under the gold: "Secrets 1 of 3 · Old Clapper x1.5 · King x3". After a boss has fallen its part goes. On floor 10: "Secrets 5 of 9 · King x2".
- **On arriving** where one is hidden, for 4 s: "Something is hidden here. It weakens the bosses and brings better gear".
- **Solved, while the ring waits** (`secretView.ts`): the witchfire burns already, a ring of violet light lies in the middle of the chamber and fills once enough stand in it. Under it, for everybody who sees it: "Stand in the ring together: 2 of 4"; at the top, for everybody, and the words there do not fade while the ring waits: "Solved! Now stand in the ring of light together: 2 of 4".
- **Found:** for 5 s, for everybody: "Secret found, 2 of 3: Old Clapper grows weaker"; the count is that of the next boss it helps with.
- **Before the boss:** while it sleeps and a hero is in the arena (on floor 10: from arrival until he wakes), a panel at the top: "2 of 3 secrets found: Mother Morel is weaker, but still 1.25 times as tough. Missed ones can still be fetched." With none found: "0 of 3 secrets found here. Mother Morel is 1.75 times as tough. ..."; with all: "All 3 secrets found: Mother Morel is as weak as can be". On floor 10 the last sentence is left out: there is no way back. It never pauses or blocks anything.
- **As the fight begins**, for 8 s under the boss's bar, if any were found: "2 of 3 secrets found: Mother Morel is weaker" (not for the King, whose puzzle is explained there).
- **At the stairs to floor 10**, once they are open: "3 of 9 secrets are still missing: The Lantern King is 1.75 times as tough". The countdown there says that what is not found by then, on this floor or above, is gone (`run.md`).
- **Boss bar:** the name carries the factor ("Old Clapper x1.5"). The end screen shows "Secrets found: 7 of 9".
- **Ten heroes:** one secret per floor, objects lie flat or stand in corners, violet (no warning red, no healing green), and lines are shown only to those close by.
- **Network delay:** the server decides everything. Timers (30 ticks and more) are longer than a round trip. The hollow wall only ever opens, so a late client is held back briefly and never put inside a wall. Lamps are sent as end ticks, so a countdown does not drift.

## Data

| Where | Fields |
| --- | --- |
| Room | `secret?: { kind, chamber: Point, spots: Point[], order: number[], cells: number[], containers: number[] }` (spots: stones, lamps, chest or lean spot; cells: the pale wall) |
| World | `found` (9 bits, bit `level - 1`), `secret: { lean, step, stands[slot] [spot, ticks], lit[3], ring, gather }` for the floor (`gather`: ticks together in the ring) |
| Boss | `tough` (the factor its health is made for) |
| `floor` message | `secret: { found, beaten, step, lit (tenths), hint, ring }`; `ring` is `[inside, needed, tenths]` or null; chalk barrels use `broken` |
| `summary` message | `secrets` (0 to 9) |
| Unchanged | snapshot, inputs, admin messages |

- The protocol version goes to 21, and the decoder checks the new fields. `hashWorld` includes all of the above.
- Opening the wall (`openSecret(room)`, shared by server and client) gives the room **new** `walls` and `solid` arrays, so hero ways, minimap and prediction notice it.
- `toughness(found, boss)` is the only place that turns `found` into a factor.
- Client only: chime, motes and lines, from the generated room and hero positions.

## Bots

- Balance runs set `found` directly: `runs.ts --secrets none|some|all` (0, one per place on floors 1, 4 and 7, all nine). Add `two` (floors 1, 2, 4, 5, 7, 8).
- With `all`, `some` and `none` the count stays as set, also when a bot solves a secret by accident.
- `--secrets seek`: the bots start with none. `secretPosts` in `tools/playtest/secretBots.ts` says who stands where: the first hero leans on the wall and goes to the chest, or treads the stones in order; one lamp each for up to three heroes (fewer take turns); everybody goes for the nearest chalk barrel; then all go to the ring. `FloorPlan` goes there once the floor's packs are done and nothing is chasing them, before the boss, and gives up after 2 minutes. They know where it is, so their times are a lower bound.
- `bossWorld(level, players, seed, puzzle, found)` for tests. The floor time limit of the playtests goes from 40 to 60 minutes.
- Dev server: `&secrets=0` to `9` sets how many count as found (lowest floors first).

## Run length (the estimate; measured on 2026-12-23)

Six bots kept alive (`--safe`), 16 runs each, with the factors above: 107 min with none found, 87 with all counted as found, 94 with bots that look for them. Boss fights 1.5, 2.2, 3.0 and 4.3 min with all found; 3.9, 5.3, 7.4 and 14.2 with none.

With the older factors (4x and 10x), measured with six bots kept alive (`--safe`), 16 runs each: 126 min with none found, 86 with all counted as found, 95 with bots that look for them. Boss fights 1.6, 2.2, 3.0 and 4.4 min with all found; 6.2, 9.0, 11.7 and 23.5 with none. Details: `../playtests/m1-balance.md`. The estimate before that, also with the old factors:

Base: 85 min median for six casual bots. Assumed boss fights today: 1.5, 1.7, 2.0 and 3.5 min (measure these first); about 1 min to fetch each secret.

| Found | None | 1 per place | 2 per place | All 9 |
| --- | --- | --- | --- | --- |
| Boss / King factor | 4 / 10 | 3 / 7 | 2 / 4 | 1 / 1 |
| King fight, min | 22 | 16 | 10 | 3.5 |
| Run, min (bots) | 119 | 111 | 103 | 94 |

- **With the halved factors, runs still take more than 90 minutes when secrets are missing** (107), and about 90 to 94 when the party fetches them all. People will be slower still. The levers left are the secrets' share again and the four base healths; open in `ops/QUESTIONS.md`.
- Balance aim: with all nine found the bosses are as today, and 4 to 10 casual bots who take damage at every choice win 40 to 60% of runs (#84). No win rate is promised for none found.

## Build order

1. Measure today's four boss fight times with bots (6 heroes, 10 seeds); correct the table above.
2. `found`, `toughOf`, boss health, King window; `bossWorld` takes `found` and the existing boss tests use all nine; `--secrets none|some|all`.
3. Protocol 21, `summary`, HUD line, boss panel and bar. The factors are now visible and testable in play (with `&secrets=`).
4. Placement and Counting stones: room, world state, stepping, floor message, client objects, hints.
5. Three lamps, then Chalk barrels (containers flagged, no loot, restored on return).
6. Hollow wall (changes collision: walls copy, prediction, redraw).
7. The minimap "?", chime and motes; `seek` bots; full runs for all cases; update `run.md`, the balance report and the questions.

Until step 6 a place with a Hollow wall uses Counting stones instead.

## Acceptance criteria (headless)

1. Over 200 run seeds: floors 1 to 9 each have one secret, floors 0 and 10 none; a place never repeats a kind (from step 6); same seed, same secret; walls, packs, doors and containers outside the secret chamber and the chalk barrels are as without secrets.
2. Every secret is reachable on foot; the hollow corner cuts off no door, stairs or pack spot; its chest is unreachable until the wall is open.
3. Each kind is solved with 1 hero and with 10, and each class can solve it. Stones: a wrong one steps back once. Lamps: two lit and one out does not solve. Downed and away heroes count for nothing.
4. Boss health matches `base x factor(N) x tough` for found 0 to 3 (King 0 to 9) and N = 1 to 10. Finding one during a fight keeps the health share and shrinks `least`.
5. The King's window has the ticks of the table; one window never takes more than a third; bots still beat each puzzle with all nine found.
6. `found` survives stairs both ways and is 0 after a restart; an unsolved secret is fresh on return; a solved one stays open and gives no second count.
7. The stairs and every boss work with `found = 0`.
8. Encode and decode round-trip the new fields; bad values are refused; a late joiner gets `found` and the open wall; a predicted hero walks through the opening like the server's.
9. Same seed and inputs give the same `hashWorld`; 10 heroes and 100 enemies still step below 4 ms; the floor message of an idle secret does not change from tick to tick.
10. `seek` bots solve the secrets of 9 floors in at least 9 of 10 seeds, with 1, 6 and 10 heroes.
