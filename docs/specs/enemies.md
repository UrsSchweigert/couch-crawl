# Enemies (M1-09)

Small round Mudlings waddle up and swipe, tall Puffcaps lob spore puffs at where you stand, and the big Boulderback lowers its head and charges in a straight line. Every attack shows where it will land well before it does, so "get off the red shape" is all a new player needs to know.

Units: ticks (60 per second) and world units. Health and damage are integers. "Distance" is centre to centre.

## Difficulty

A world is created `relaxed` (the default, for players who are not gamers) or `normal` (`createWorld(seed, room, difficulty)`, fixed for the world's life). The app for gamers offers them as "Normal" and "Hard" before a run (`solo-app.md`, "Balance for one player"); in a session and on `/play/` and `/playphone/` there is no choice, and it is relaxed. The damage and health numbers in this spec are normal's.

| | relaxed | normal |
| --- | --- | --- |
| Mudling / Puffcap / Boulderback damage | 7 / 8 / 12 (75%) | 9 / 10 / 16 |
| Potion | one drinks itself at 35 percent of health or less, while there are any; Q still works | Q only |
| Traps | 20 | 20 |

- **Recovery** is the same on both: only the Cleric has any (`cleric.md`); all others get no health back by themselves.
- **Out of combat:** no living enemy (spawning ones count, dying ones do not) within 400 units of the hero, centre to centre, walls ignored.
- **Downed** heroes get neither: only a revive helps.
- Applied after all damage of the tick (`recovery.ts`), so a hit that takes a hero to 0 is not saved by the potion. The potion's cooldown and no-waste rule are the same either way.

## Floors and doors (M1-11a)

Each floor is generated from its seed (`packages/sim/src/floor.ts`): a 12 by 10 grid of sections, each a chamber or a passage, joined by doorways, about two thirds of those next to a chamber narrowed to a wooden door one hero wide (40 units). Cells are 20 units, walls one cell, passages four. What stands in a chamber depends on the place (#93, `docs/art/README.md`): the Crypt has smaller chambers and casks, the Mossworks planted beds, the Icehouse long halls of two chambers and market stalls. These large things are wall cells: they stop heroes, fiends, shots and sight. A door opens for a living hero within 50 units; a hero can shut it again (E, or a click on the leaf), and it then stays shut until the heroes leave, walk into it or use it. It does not shut on anyone. Enemies cannot open it, and a pack only appears when a hero can walk to it within 640 units. The exit, in the section furthest from the spawn, has open stairs from the start: whoever finds them may take them, whatever stands around (owner, 2026-12-22). There are 36 packs, 5 of them with an elite; two stand at the stairs as ordinary packs. A floor the party has left downwards is empty when it comes back. The own hero carries a light radius; beyond it only braziers light the floor. Each floor leads to the next seed; when every hero is down the run is over (`revive.md`). Where this differs from the single room described below, this section wins.

## Types

| | Mudling (type 1) | Puffcap (type 2) | Boulderback (type 3) |
| --- | --- | --- | --- |
| Radius / base health (Swings) | 12 / 36 (3) | 12 / 48 (4) | 20 / 144 (12) |
| Speed per tick | 1.125 | 0.75 | 0.5625 |
| Starts attack when | distance <= 34 | distance <= 260 | distance <= 200 |
| Warning (windup) | 36 ticks, small wedge | 60 ticks, circle radius 40 on the ground | 54 ticks, lane showing everywhere the charge hits (64 wide, 32 behind to 272 ahead) |
| Damage | 9, target only | 10, every hero in the circle | 16, every hero in the lane, once each |
| Recover / cooldown from windup start | 60 / 96 | 30 (after 30 of windup) / 180 | 90 / 300 |

- **Mudling** walks straight at its target and stops at distance 28. Its facing locks at windup start. When the windup ends it hits if the target's distance <= 24, or <= 44 and `dot(u, facing) >= 0.5`.
- **Puffcap** walks closer when farther than 220, backs away at 0.5625 per tick when nearer than 110, else stands. Firing creates a shot at the target's position. The shot bursts 60 ticks later (hit: distance <= 40), even if the Puffcap has died. The Puffcap shows windup for 30 ticks, then recover.
- **Boulderback** locks its direction at windup start, then charges 6 per tick for 40 ticks and hits heroes within distance 32. The charge ends early at a wall. Then it stands dazed (recover).
- **Back Off** on a windup or charge cancels it: state recover for 30 ticks. A shot already placed still bursts. Other hits do not interrupt.
- All attack damage goes through `damageHero(hero, amount)`, so a dodge avoids it. Damage scales with the party, see `PACK_POWER` below.

## Elites

A few packs on every dungeon floor (`ELITE_PACKS`) are led by one elite Mudling, Puffcap or Boulderback, which stands in for one regular of its kind. Speed, warnings and hit radius are those of its kind; health and damage are in the table below. From floor 2 the small ones wear burrs and shake them off with every third attack, and from floor 5 the throwing ones carry a dead lamp and blow out those of the heroes (`ailments.md`). Some throws of every Bogbelly poison and some of every Rime Spitter confuse. The two packs at the exit never have one, so the way down gets no harder.

**Elite packs are meant to fell heroes** (owner, 2026-12-24, #84): the elite hits hardest, and its followers hit harder than those of an ordinary pack, which stay as they were. Floor 1 is for learning: elites there hit like the rest and only last longer.

| Heroes near the pack | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Health, times that of a regular of the same pack (`ELITE_HEALTH`; was 3 for all) | 3 | 3 | 4 | 5 | 6 | 7 | 9 | 11 | 12 | 13 |
| Damage of the whole elite pack, percent (`ELITE_PARTY_POWER`, on top of the next table; at most 100 on floor 1) | 60 | 60 | 94 | 104 | 102 | 100 | 108 | 114 | 118 | 124 |

| Floor | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Damage of the elite, percent of an ordinary pack's (`ELITE_POWER`; was 100) | 100 | 130 | 200 | 350 | 300 | 350 | 350 | 290 | 350 |
| Damage of its followers (`ELITE_PACK_POWER`; was 100) | 100 | 100 | 125 | 170 | 155 | 170 | 170 | 150 | 170 |

Floors 2 and 3 are a ramp for beginners, who used to end there. Floors 5 and 8 have less because there the elite throws, at several who stand together.

The client draws it 25 percent larger, with a health bar once hurt, and with a cold blue pool of light that shows from afar. Only the 3 elites nearest to the own hero are lit, to protect the frame time. Its name stands above it for whoever is within `PACK_TRIGGER_RANGE`, in the same pale blue. With lighting off (L) or without WebGL the size and the health bar tell it apart.

**Names** (owner, 2026-12-23; `packages/sim/src/names.ts`). Every elite has a name of its own: 48 for each place, of which a run uses 12, picked by the seed of the run, so everybody sees the same. None comes twice in a session, over four runs of it (owner, 2026-12-27: names are to be unique, "per session"): a run is `RUN_STEP` seeds on from the one before, and its seed says which of the session it is. An elite pack met again, after the stairs or a restart from the last boss, has the same leader. The names are made up for this game, fit the place (Cobblechin, Lady Duckweed, Count Coldfeet), have at most 17 characters and can be said aloud on a call; none is a plain first name, which a colleague might have.

## Rules

- **Targets.** Only heroes with health > 0 and not in Stealth (`ranger.md`). Each enemy picks the nearest (tie: lower slot) on spawn, when its target dies or leaves, and on ticks where `(tick + id) % 30 = 0`; it switches only if the new one is more than 40 nearer. A taunted enemy (`warrior.md`) goes for the taunter instead. No target: stand still.
- **Fairness.** At most 3 enemies may be in windup or charge against one hero; others wait at their stop distance. A Puffcap does not fire while a shot aimed for the same `targetSlot` is pending, or 8 shots exist.
- **Timers.** A state entered on tick T with `stateTicks = N` resolves on tick T+N. Facing follows the target while walking and is fixed during windup, charge and recover.
- **Separation.** After movement, living enemies are bucketed in a grid of 48-unit cells. Each overlapping pair (array order) moves apart by half the overlap each; equal centres split in a direction that depends on both ids (splitting along x would leave a pile on one line). An enemy overlapping a hero moves fully out; heroes are never moved (client prediction). Each enemy is corrected at most 2 units per tick, then clamped to the arena by its radius. A charging Boulderback is not moved.
- **Death.** At health 0: state dying for 18 ticks, then removed. A dying enemy does not move, attack, collide or block aim.
- **Order in `step`.** Heroes (as now), shots, enemies in array order, separation, removal, spawner. `tick` advances last.

## The room and its packs (M1-10)

- The room is a text map of 40-unit tiles in `packages/sim/src/room.ts` (`FIRST_ROOM`, 44 by 30). Heroes, enemies and Back Off stop at walls. Tests use `ARENA`, 960 by 540 without walls.
- `world.spawnPacks` is false by default (tests); the server and local mode set it true.
- The room has four spots: two **swarm packs** (Mudlings, Puffcaps) and two **heavy packs** (Mudlings, Boulderbacks). A pack wakes once, as soon as it and a living hero see each other within 460 (`PACK_SIGHT`, about as far as a lamp shines), through a doorway or across open ground (owner, 2026-12-25, #105); not through a wall or a shut door, however near. Where its fiends will stand is only drawn as it wakes, so what counts is the spot and four places 50 around it. Nobody in Stealth wakes one.
- **Awake, it comes for the heroes** and leaves its room, up to 1200 on foot. Of two fiends on their way around a wall the one that came first goes ahead and is not pushed aside, so they do not hold each other up at a door (#99).
- Members appear at the spot + `rng.range(-60, 60)` per axis (at the spot itself if that is a wall), in state spawning for 60 ticks (can be hit, does nothing).
- **Scaling (D13).** N per pack = living heroes within 580 of its anchor, clamped to 1..10, fixed at spawn. `maxHealth = round(base * (100 + 10 * (N - 1)) / 100)`.
- `world.enemies` never exceeds 100, dying ones included; surplus members are not spawned.

| N | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Swarm: Mudlings / Puffcaps | 4/1 | 6/1 | 8/2 | 10/2 | 12/2 | 14/3 | 16/3 | 18/3 | 20/4 | 22/4 |
| Heavy: Mudlings / Boulderbacks | 2/1 | 3/1 | 4/1 | 5/2 | 6/2 | 7/2 | 8/3 | 9/3 | 10/3 | 11/4 |
| Health percent | 100 | 110 | 120 | 130 | 140 | 150 | 160 | 170 | 180 | 190 |
| Damage percent (`PACK_POWER`) | 36 | 110 | 172 | 185 | 234 | 250 | 253 | 275 | 284 | 288 |

**With too few Clerics in the run** everything that goes by `PACK_POWER` does less (`clericShare`, `NO_CLERIC_POWER`): 30 to 45 percent with none, all of it with one for every three heroes (rounded, at least one), and in between on a steep curve (`CLERIC_CURVE`, the share of the Clerics wanted to the power of 0.3), because the first Cleric helps most. A boss goes easier still (`NO_CLERIC_BOSS`), since nobody gets away from it to rest; the second number is its share:

| Clerics | 0 | 1 | 2 | 3 |
| --- | --- | --- | --- | --- |
| 2 heroes | 45 / 20 | 100 | 100 | |
| 3 heroes | 30 / 15 | 100 | 100 | 100 |
| 6 heroes | 38 / 25 | 88 / 86 | 100 | 100 |
| 10 heroes | 40 / 35 | 83 / 82 | 93 | 100 |

**More Clerics than that make it harder only for one person whose other heroes are all the computer's** (`MORE_CLERICS`, owner, 2026-12-31): 110 percent more with twice as many as wanted, and no more beyond that, so 210 with the two healers of the app. They keep each other up, and one player with two of them hardly ever lost anybody. Beginners alone with two of them still get through floors 1 to 3 every time. Two or more people may all be Clerics if they like, at 100 percent. The computer's own heroes are marked (`Hero.helper`, by the bots of local play: the app, the phone page and the page without a server). A bot that stands in for a player of a session is not one of them, so a team never gets the penalty, even while bots play all of it but one.

**Below the King it goes by the class of that person** (`MORE_CLERICS_BELOW`, #162), since with one number one class walked through and another stood no chance. Percent more, only with exactly two healers of the computer, as it was measured; with any other number `MORE_CLERICS` counts there too:

| | Warrior | Cleric | Ranger | Battlemage | Rogue |
| --- | --- | --- | --- | --- | --- |
| The Old Foundry | 145 | 125 | 145 | 140 | 110 |
| The Casting Hall | 325 | 225 | 265 | 240 | 205 |

The charge of a boss takes the share for missing Clerics too, but never does more than usual. Until 2026-12-31 it took none, and Mother Morel ended most parties of three without a Cleric.

Not for one hero alone, whose packs are made for that, and who has a share of their own at a boss (`run.md`). A Cleric who is down or away still counts. It is not told to the players. A pack keeps what it had when it appeared, and a boss what it had when it woke; see `run.md`.

The damage percent is set for a party of two Warriors, two Clerics and two for the damage on relaxed; the floor multiplies on top, and the first two floors of a place have fewer kinds of fiend, see `run.md`. Traps do not scale.

## Walls, sight and the exit

- Swing, the skills and aim assist only reach enemies the hero can see.
- An enemy that cannot see its target walks tile by tile towards it (breadth-first from the target's tile) and starts no attack.
- The exit is open as soon as the run has started. A living hero within 32 of its centre clears the room. 300 ticks later the room starts over: packs back, heroes at the spawn with full health. This stands in for floors until there are more rooms.
- When every hero is down the run is over; see `revive.md`.
- Snapshot header flags: bit 1 exit open, bit 2 room cleared.

## Simulation data

| Where | Fields |
| --- | --- |
| Enemy (extends `Target`) | `id`, `x`, `y`, `radius`, `health`, `type` (0 = test dummy with no behaviour), `maxHealth`, `elite`, `facingX`, `facingY`, `state`, `stateTicks`, `cooldown`, `targetSlot` (-1 none), `hitMask` (slots hit by this charge), `tauntTicks`, `taunter`, `power` (damage percent) |
| Shot | `id`, `x`, `y`, `fuse`, `targetSlot`, `power` |
| Bolt, zone (of heroes) | see `packages/sim/src/bolts.ts` |
| World | `enemies`, `shots`, `bolts`, `zones`, `nextId` (u16, shared by both, skips 0), `room`, `spawnPacks`, `packsSpawned`, `exitOpen`, `clearedTicks` |

`hashWorld` includes all of these.

## Snapshot and client

- Entities stay 10 bytes; protocol version goes up. Order: heroes, shots, circles and nets, the 16 nearest bolts, enemies by distance. 118 fit; in the fullest fights the furthest enemies are left out.
- Enemy: `kind` Enemy, byte 8 (aim, unused by enemies) carries `type` as a raw integer, exposed as `variant`; its top bit marks an elite, and bits 4 to 6 which one of the floor (`nth`), for its name. `health` = `ceil(255 * health / maxHealth)`. `action` = 0 walk or stand, 1 spawning, 2 windup, 3 charge, 4 recover, 5 dying, 8 a boss's warning or an elite's shake.
- Hero: the id holds slot, class (`variant`), Stealth (`hidden`), the looks of the gear, and what an elite or boss has left on them (`ailments.md`).
- Bolts, circles and nets: `kind` Projectile, `action` says which (`Missile`), 0 is a spore; 6 to 8 are the shake, smoke and the Supper bell (`Marked`).
- Shot: `kind` Projectile, position = landing spot, `health` = `fuse` (60 down to 1). A removed shot means the burst: play it there.
- The client draws wedge and lane from position and facing, and fills them from the first snapshot that shows windup using the table durations.
- **Readability.** All warnings are one red (no player has it), outlined and filling up, drawn on the floor above hero arcs and under characters; no other effect uses it. They are on (since 2026-12-30, players asked; off before), and T switches them off for oneself, which the browser remembers; those of the shake, of smoke and of the Supper bell (gold: one gathers in it) always show. The three silhouettes differ in size and shape. White flash on damage; health bar only on a hurt Boulderback or elite; dying is a soft puff, no gore.
- **Delay.** Enemies are interpolated, the own hero is predicted, hits are judged by the server without rewind. At 200 ms round trip a warning loses about 20 ticks, so the shortest (36) still leaves time to step 16 units out. Health changes only when the server says so.

## Acceptance criteria (headless)

1. A lone Mudling next to a still hero removes 6 health 36 ticks after windup starts, then every 96 ticks; walking out or dodging in time takes 0.
2. A shot damages every hero within 40 after 60 ticks and nobody outside; no second shot for that target while it is pending.
3. A charge covers 240 (less at the edge), damages each hero in the lane by 16 once, and misses a hero more than 32 to the side.
4. Back Off during a windup cancels the damage.
5. Ten Mudlings around one hero: never more than 3 in windup.
6. Enemies never target or damage a hero at health 0; with all heroes at 0 they stand still.
7. 30 Mudlings started on one point, after 120 ticks: no pair centre distance below 20; hero positions are unchanged.
8. Packs match the table for N = 1 to 10; two packs with different nearby heroes get different sizes and health.
9. A killed enemy is ignored by Swing and aim assist and is removed after 18 ticks.
10. 100 enemies and 10 heroes: mean `step` time below 4 ms over 600 ticks; same seed and inputs give the same `hashWorld`.
11. A snapshot with 10 heroes, 8 shots and 100 enemies keeps all 118 entities within 1200 bytes and round-trips `type` and state.
