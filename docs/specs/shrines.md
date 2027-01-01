# Shrines (M1-31, issue #63; build: #64)

You find a small shrine off the beaten path, press E (or click it), and for three minutes you are faster, brighter or tougher, with a swirl around your feet that everybody can see. It is yours alone. There are enough for about half the party, so "who takes the Hare?" is something to talk about.

Units: ticks (60 per second), world units. Extends `run.md`. **The default set (marked below) and every rule here can be built without an answer.**

## The shrines to choose from

Percentages add to boons and gear of the same kind, they do not multiply.

| Default | Shrine | Effect for 3 minutes | Aura (first idea; as built below) | Line when taken |
| --- | --- | --- | --- | --- |
| **yes** | Hare | +20% speed | pale sky-blue `streak`s running round the feet | "Hare: you run 20% faster for 3 minutes" |
| **yes** | Lantern | own light a third further and 20% brighter; own sight for the minimap 170 to 340 | warm gold `mote`s drifting up slowly | "Lantern: you see further for 3 minutes" |
| **yes** | Ember | +20% damage and healing | orange `glow` sparks rising fast | "Ember: you hit and heal 20% stronger for 3 minutes" |
| **yes** | Tortoise | 20% less damage taken (all reductions together at most 75%) | grey `chip`s circling low and slowly | "Tortoise: you take 20% less damage for 3 minutes" |
| **yes** | Knack | changes one thing of the class (below) | violet `shard`s standing in a slow ring | by class |
| no | Hourglass | skill cooldowns 25% shorter | white `bead`s ticking round in steps | "Hourglass: your skills return sooner for 3 minutes" |
| no | Kinship | you revive twice as fast; whom you help up gets +20 health | pink-white `feather`s falling | "Kinship: you help friends up faster for 3 minutes" |

A health-regeneration shrine is not proposed: it would undo "only the Cleric heals" and the rule that a Warrior or Ranger gets nothing back by themselves.

| Knack, by class | Change | Line |
| --- | --- | --- |
| Warrior | basic Swing hits all round (arc `cos` 0.5 to -1), reach +12 | "Knack: your swing hits all round for 3 minutes" |
| Cleric | Healing Circle radius +40 (90 to 130), lasts 2 s longer | "Knack: your circle is larger for 3 minutes" |
| Ranger | Volley +4 arrows (5 to 9) | "Knack: your volley has 4 more arrows for 3 minutes" |
| Battlemage | the Orb bursts twice as wide (40 to 80) | "Knack: your orb bursts twice as wide for 3 minutes" |
| Rogue | Twin Cut hits up to 5 fiends (2 to 5) | "Knack: your cuts hit up to 5 fiends for 3 minutes" |

The issue draft said the Warrior's sweep goes all round; Big Sweep already does, so it is the basic Swing. Sorcerer and Rogue get theirs when they are built.

## How many and where

| Heroes in the session | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Shrines per floor, `ceil(N/2)` | 1 | 1 | 2 | 2 | 3 | 3 | 4 | 4 | 5 | 5 |
| Share of all hero time under an effect, about | 35% | 18% | 24% | 18% | 21% | 18% | 20% | 18% | 20% | 18% |

(Estimate for an 8.5 minute floor with every shrine taken.)

- Floors 1 to 9, boss floors included. None in the yard or the last hall.
- Each shrine works **once**. It then stays dark, also after going down and back up.
- The count rises at once if somebody joins and never falls on a floor. Away heroes count.
- `generateFloor` places **5 candidate spots** with its own generator (`floor seed ^ SHRINE_SALT`), after everything else; the first `count` are shown. Nothing else on the floor changes.
- One per chamber; not the start, a neighbour of it, the goal, the arena or the secret chamber. Each next chamber is the one furthest from those already chosen. The spot is 100 north of the middle, else 100 south or west (not east, where quest winches stand), at least 60 from barrels, traps and quest nodes. No collision.
- Types: the enabled set shuffled by the same generator, dealt in order. No type twice on a floor (up to 5).

## Rules

- **See:** a waist-high model of its type that glows and pulses, broken and dark once used. Within 120: "Hare Shrine: run faster for 3 minutes. Press E or click". Seen shrines are marked on the minimap.
- **Take:** `Use` within 40, newly pressed, standing. A click on the shrine walks there and uses, as for stairs. No passing by accident. Two in the same tick: the lower slot.
- **Duration:** 10800 ticks. It does not run in camp or while the lead has paused.
- **A second shrine** replaces the first with a full 3 minutes; effects never stack. The same type starts again at 3 minutes. The near line says so first: "Replaces Hare (1:40 left)".
- **Downed:** the time runs on, the aura and light go out; what is left comes back with the revive or Second wind.
- **Floor change:** the effect **goes with you** down or up until its time is over. This differs from the issue draft ("ends with the floor"), because the owner asked for 3 minutes and a party leaving by the stairs would cut it short.
- **Restart** clears everything. A rejoin keeps its own; a late joiner has none.
- The Lantern's find goes on the shared minimap like all exploring; light and sight radius are the taker's alone.

## Data and protocol

| Where | Fields |
| --- | --- |
| `Room` | `shrines: { x, y, type }[]` (5; type 1 Hare, 2 Lantern, 3 Ember, 4 Tortoise, 5 Knack, 6 Hourglass, 7 Kinship) |
| `World` | `shrineCount` (this floor), `shrineUsed[level]` (5 bits each) |
| `Hero`, `Build` | `shrine` (0 to 7), `shrineTicks` (0 to 10800) |
| `floor` message | `shrineCount`, `shrineUsed` of this floor |
| `self` message | `shrine`, `shrineUntil` (end tick); `speed` as now |
| `party` message | row becomes `[slot, maxHealth, shrine, ebb]` (`ebb` since protocol 47), sent on every change; 0 while down |
| Unchanged | snapshot, inputs, admin messages |

- Effects go through `strength.ts` (`heroSpeed`, `might`, `armour`, `swingReach`, `circleSize`, `volleyArrows`, `cooldownOf`, `helpingSpeed`, `revivedHealth`), plus the Swing's `cos` in `act` and the sight radius in `stepExplore`. `hero.speed` is recomputed on taking and on running out.
- Protocol version goes up by one; the decoder checks all ranges; `hashWorld` mixes every new field.

## Ten heroes and network delay

- Auras lie on the floor under the figures, within radius 24, outside the player's colour ring, never red or healing green. Types differ by motion and shape, not colour alone.
- At most 10 live aura particles for the own hero and 4 for each other one (46 in all), halved on a slow machine; none off screen.
- HUD chip beside the health bar: shrine name and time `2:41`; in the last 15 s it blinks and the aura thins. Others see only the aura. The taken line shows only to the taker.
- The server decides who gets a shrine. At 200 ms the chip and aura come 200 ms late, which is harmless. Speed comes in `self`, and the late correction is eased as for a slow patch. Drawing of another's all-round swing uses the `party` row.

## Build order

1. `Hero.shrine`, timer and effects in `strength.ts`, tests. 2. Placement, count, activation, floor carry. 3. Protocol, chip, lines, click to use, minimap. 4. Shrine model and auras. 5. Lantern light and sight. 6. Bots take a shrine within 200 once packs there are beaten; `runs.ts --shrines on|off`; balance report.

## Acceptance criteria (headless)

1. Over 200 seeds, floors 1 to 9 have 5 reachable spots in different allowed chambers with 5 different types; floors 0 and 10 have none; same seed, same shrines; the rest of the floor is as without them.
2. `shrineCount` matches the table for N = 1 to 10, rises on a join, does not fall on a leave.
3. `Use` within 40 gives that hero and no other the effect for 10800 ticks; beyond 40, downed, held key or used shrine gives nothing.
4. Each effect has the table's numbers, per class for Knack; after expiry every value is as before. A second shrine leaves only the new one.
5. The timer stands still in camp, runs while down, survives stairs both ways, is 0 after restart; a used shrine stays used on return.
6. Messages round-trip and refuse bad values; a late joiner sees used shrines and others' auras; predicted movement under Hare matches the server's.
7. Same seed and inputs give the same `hashWorld`; 10 heroes and 100 enemies step below 4 ms and fit 1200 bytes.
8. Particle store test: 10 auras never exceed 46 live aura particles.
9. Balance, parties of 1, 6 and 10, 10 seeds each: with shrines on, at most 2 more runs won out of 10 than with them off, and median run time within 10%.

## As built (2026-12-23, protocol 31)

- The five default shrines, their effects, counts, placement, activation and floor carry, the chip as a line under the goal, the near line, click to use, map dots, the Lantern's wider light and sight.
- How shrines and auras look: next section (#83).
- Not built: Hourglass and Kinship; another player's all-round swing is drawn as an ordinary one (criterion 8).
- Bots take shrines with `runs.ts --shrines on` (`shrineClaims` in `tools/playtest/secretBots.ts`): the nearest hero without a boon, within 200 and in sight of it, once the packs and fiends within 200 of the shrine are beaten. They do not go looking for shrines. Off by default, so that earlier numbers stay comparable. Criterion 9 with 16 runs each instead of 10: runs won off / on 9 / 11 alone, 8 / 7 with six, 14 / 13 with ten; times within 5% (`../playtests/m1-balance.md`).

## How they look (#83, 2026-12-25, protocol 47)

**Models:** `tools/blender/shrines.py`, page `shrines` (15 pictures), each on a round plinth with a groove of light. Every one has three pictures: waiting, its light alone, and spent. The light is added on top and beats at the type's own pace.

| Shrine | Model | Spent | Light | Aura: sign on the floor | Aura: particles |
| --- | --- | --- | --- | --- | --- |
| Hare | a sitting hare, ears up | one ear broken off | sky blue, quick | gusts that spiral out | streaks of wind that leap round the feet |
| Lantern | a lantern on a crooked branch | the lantern fallen, the hook empty | gold, slow | a sun with rays | motes that drift up |
| Ember | shards of dark stone with fire between them | shards broken, ash | orange | cracks with fire in them | tongues of fire and sparks that rise fast |
| Tortoise | a tortoise with a domed shell | head and legs drawn in | pearl, very slow | plates of a shell | stone plates that rise and settle, each at its place |
| Knack | an open hand that holds a crystal | fingers broken, the crystal shattered | violet | a star with five gems | crystals that grow, and glints |

- **Auras** (`shrineLooks.ts`, `shrineView.ts`): a pool of light, the sign, and particles before and behind the hero, 104 pixels wide. They lie under the enemies' warnings, which are drawn over them. No colour is nearer than 40 degrees of hue to the warnings' red or 30 to healing green (test). Those of others are a quarter fainter than one's own.
- **Running out:** in the last 15 seconds an aura draws in to half its size, thins out and flickers, and the line under the goal blinks (with reduced motion neither flickers nor blinks). The server tells others the last three steps of 5 seconds (`ebbOf`), and the page moves evenly between them. In a pause it waits at the next step.
- **Everywhere:** a boon carried to floor 10 or the yard shows there too. Without WebGL nothing can be tinted, so every type has its texture in its own colour and the pools of light are left out.
- **The Tortoise's** light is pale and would hide the model, so it shines at 0.4 of the others' strength, its aura at 0.75, and its shell is dark.
- **Limits:** 10 particles for the own hero, 4 for each other one (46 in all), 9 for a waiting shrine; a hero's are halved with lighting off; nothing outside the view. Signs, pools and particles are one texture painted in code (`shrineTexture.ts`, 512 x 448, 0.9 MiB). Measured with ten auras: about 3 more draw calls a frame and 0.2 ms of the page's own time, in Chromium without a graphics chip; not measured on a work laptop.
