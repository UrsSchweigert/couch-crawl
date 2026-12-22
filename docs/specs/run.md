# The run (game loop)

Your team walks down from the yard through nine floors in three places, each ending in a boss. On every new floor you pick one of three boons, and better gear puts itself on. Beat the third boss to win; if everybody is down at once, the run is over and the lead starts a new one.

Units: ticks (60 per second) and world units. Extends `enemies.md` and `loot.md`; where they differ (items, floor size, pack count, exit rule), this spec wins.

## Shape of a run

| Floors | Place (biome) | Boss floor | Music |
| --- | --- | --- | --- |
| 1 to 3 | Crypt (as built) | 3 | dungeon-3 |
| 4 to 6 | Mossworks | 6 | dungeon-1 |
| 7 to 9 | Icehouse | 9 | dungeon-2 |

| | Normal floor | Boss floor |
| --- | --- | --- |
| Sections | 12 x 10, as built | 12 x 10, the goal is an open arena of 2 x 2 sections |
| Packs / elite packs | 30 / 4, incl. 2 exit guards, as built | 16 / 2, no exit guards |
| Seals (packs to beat before the stairs open) | 21 (70%), guards included | 8, then the boss |
| Target time | 6 to 9 min | 7 to 10 min |

Target total: **60 to 90 min** (owner: the floors stay their size, a run can take 90 min). These are estimates from bot runs (a full clear of 30 packs takes bots 4 to 5 min, and people are slower); tune with `SEAL_PERCENT` only.

- **Seals.** The HUD shows "Seals 7/11". A pack counts when it has appeared and none of its enemies lives. With 2 or fewer seals to go, the minimap marks the nearest unbeaten packs. The stairs open at the full count with no enemy within 400 of them.
- **Stairs** work as now (gather, more than half click), in both directions. Cleared floors stay empty.
- **Camp.** The first time the party reaches floors 2 to 9, the world waits (no enemies, no timers) while each player picks a boon: 30 s at most, ends when all have picked. Unpicked: the first card.

## Strength of the enemies

Pack size, the party-size health percent and `PACK_POWER` stay as in `enemies.md`. The floor multiplies on top: `health = base x partyPercent x floorHealth`, `damage = base x difficulty x partyPower x floorDamage`.

| Floor | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Health % | 100 | 110 | 120 | 135 | 145 | 155 | 170 | 180 | 190 |
| Damage % | 100 | 105 | 110 | 120 | 125 | 130 | 140 | 145 | 150 |

Heroes reach roughly +70% offence and +30% health by floor 9, so a fight gets a little longer and sharper, not spongy. Relaxed stays the default.

**One or two heroes** in the session get **Second wind**: once per floor per hero, a downed hero stands up after 4 s with 40% health. It applies before the wipe check. Three or more rely on revives.

## Fiends and traps

Each new fiend is a base behaviour (`swipe`, `lob`, `charge`) with other numbers and a re-dressed model. Base health and damage, before the floor:

| Type | Name | Place | Behaviour | Health | Damage | Difference |
| --- | --- | --- | --- | --- | --- | --- |
| 1, 2, 3 | Mudling, Puffcap, Boulderback | Crypt | as built | 36, 48, 144 | 6, 10, 18 | |
| 4 | Bramblet, a walking thorn ball | Mossworks | swipe | 30 | 6 | speed 1.8 |
| 5 | Bogbelly, a fat toad | Mossworks | lob | 56 | 8 | leaves a slow patch (radius 40, 4 s) |
| 6 | Stumphorn, a mossy stump with horns | Mossworks | charge | 156 | 18 | |
| 7 | Frostling, a snowball imp | Icehouse | swipe | 44 | 7 | |
| 8 | Rime Spitter, a puffin-like bird | Icehouse | lob | 48 | 8 | 2 circles: at the target and 70 ahead of its movement |
| 9 | Snowroller | Icehouse | charge | 168 | 18 | lane 352 long |

| Place | Floor and walls | Light | Props (3 each) | Trap plate |
| --- | --- | --- | --- | --- |
| Crypt | as built | warm braziers | as built | spikes, 20 damage |
| Mossworks | dark olive flagstones, wet brick | soft teal glow-lamps | ferns, broken planters, giant mushrooms | bog: slows to 50% for 3 s, 8 damage |
| Icehouse | blue-grey slabs, packed snow | white-blue lanterns | ice blocks, frozen crates, icicle pillars | frost vent: 14 damage, slows to 50% for 2 s |

No green glow or patch may look like the healing circle (patches are brown with bubbles), and no scenery uses warning red.

## Bosses

The boss sleeps in its arena and wakes when more than half of the standing, steered heroes are inside and the seals are done. It runs a **fixed cycle**, one attack every 150 ticks (120 below a third of its health), with 60 ticks of warning. Below two thirds and one third it calls 1 small fiend of its place per hero (at least 3). It cannot be pushed, interrupted or netted; Taunt turns it. The arena does not lock.

| Boss (floor) | Cycle, then repeat | Damage (before floor) |
| --- | --- | --- |
| Old Clapper (3), a walking bell | **Toll**: ring of radius 140 around itself. **Little bells**: circles of 40 on up to 3 heroes. Little bells again | 16, 10 |
| Mother Morel (6), a mushroom matron | **Spore rain**: 5 circles of 50 that leave slow patches. **Root rush**: charge lane. **Stamp**: ring 120 | 10, 18, 14 |
| The Hoarfrost Hog (9) | **Rush** three times, 60 ticks apart, each at another hero. **Icefall**: circles on every hero (max 8). **Stomp**: ring 160 | 18, 10, 16 |

`health = base x (1 + 0.7 x (N - 1))`, bases 2400 / 3600 / 5200. The floor health percent does not apply. N = living heroes in the arena at waking; it only rises when more arrive (current health keeps its share). Ring and circle damage hits everyone inside once.

| N | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Factor | 1.0 | 1.7 | 2.4 | 3.1 | 3.8 | 4.5 | 5.2 | 5.9 | 6.6 | 7.3 |

Six heroes (2 of each class) should need 2 to 3 min per boss.

## Gear

Three slots, one number each, so "better" is never a question: **better gear is put on at once, anything else turns into 10 gold**. No inventory, no screen to manage.

| Slot | Gives | Common | Fine | Rare | Epic | Legendary |
| --- | --- | --- | --- | --- | --- | --- |
| Weapon | damage and healing | +5% | +10% | +16% | +24% | +35% |
| Armour | maximum health | +3% | +6% | +9% | +12% | +16% |
| Charm | shorter skill cooldowns | 4% | 8% | 12% | 16% | 20% |

Rarity colours are white, green, blue, violet and gold, with 1 to 5 pips for colour-blind players.

| Source | Gear (for each hero within 480) |
| --- | --- |
| Elite | 1 |
| Barrel or crate item (10%) | 1, for the breaker only |
| Exit guards, both beaten | 1 |
| Boss | 2, at least Rare (floor 3), Epic (floor 6) |

| Rarity odds % | Common | Fine | Rare | Epic | Legendary |
| --- | --- | --- | --- | --- | --- |
| Crypt | 60 | 30 | 10 | 0 | 0 |
| Mossworks | 20 | 40 | 30 | 10 | 0 |
| Icehouse | 0 | 25 | 40 | 25 | 10 |

Loot is **personal**: a drop has an owner, only that player sees it. It is taken within 40 units, or flies to its owner after 8 s. A small card says "Better armour: +9% health (was +3%)". The slot is chosen at random, evenly.

## Boons

Three cards, pick with 1, 2, 3 or a click: at least 1 of the own class, no duplicates, none already held 3 times. They last for the run. Percentages of one kind add up.

| For | Boon | Per pick |
| --- | --- | --- |
| All | Hearty | +8% maximum health |
| All | Sharp | +8% damage and healing |
| All | Fleet | +5% speed |
| All | Helping Hands | revives 25% faster, revived heroes get +15 health |
| Warrior | Wide Swing | Swing reach +10, +5% damage |
| Warrior | Iron Shout | Taunt: 1 s longer, 15% less damage taken meanwhile |
| Warrior | Thick Skin | 6% less damage taken (the Warrior still heals nobody, itself included) |
| Cleric | Warm Light | Mend +12 |
| Cleric | Broad Circle | Healing Circle radius +20, lasts 1 s longer |
| Cleric | Bright Bolt | Bolt +3 damage |
| Ranger | Full Quiver | Volley +2 arrows |
| Ranger | Strong Net | Tangle net 1 s longer, +15 radius |
| Ranger | Keen Arrows | every 4th arrow deals double |

Maximum health is capped at 252 (the snapshot holds one byte). Speed is part of movement prediction, so the client gets it in `self`.

## Down, win, lose, again

- Downed and revive as in `revive.md`. A wipe (nobody standing, no Second wind left) ends the run.
- Killing the Hoarfrost Hog wins the run.
- **End screen** (won or lost): floor reached and boss fallen, run time, fiends beaten, revives, and one friendly award per player, each different where the numbers allow (Lifesaver: revives; Medic: healing; Bulwark: damage taken; Pest control: kills; Demolition: barrels; Trailblazer: most ground seen). No damage ranking, no death count.
- **Again:** the lead's Restart goes to the yard with a new seed; gear, boons and gold are gone, classes can be changed. Local mode: Enter, or 20 s.
- **Late join:** one auto-picked boon per camp held, and gear of the rarity rolled for the current place in all slots. A rejoin keeps its own.

## Data

| Where | Fields |
| --- | --- |
| World | `floor`, `seals`, `sealsNeeded`, `campTicks`, `runTicks`, `result` (none, won, wiped) |
| Hero | `gear {weapon, armour, charm}` (0 to 5), `boons` (count by id), `offer[3]`, `picked`, `secondWindUsed`, `slowTicks`, `stats {kills, healing, revives, damageTaken, barrels, explored}` |
| Enemy | `pack` (index, -1 for called), `type` 1 to 9, bosses 10 to 12, `bossStep`, `bossTicks`, `calls`, `scaledFor` |
| Drop | `owner`, `slot`, `rarity`, `ticks` |
| Shot | `radius`, `kind` (spore, ring, patch), `damage` |
| Kind tables | `behaviour`, per floor `health %`, `damage %` |
| Messages | input: `boonChoice`; `self`: gear, boons, offer, speed, slow; `floor`: seals, camp ticks, patches, own drops; `summary` |

`hashWorld` includes all of it; the protocol version goes up. Offers and drops come from the world's seeded generator. `MAX_SHOTS` rises to 16; the boss is listed first in the snapshot.

## Ten heroes and network delay

- Boss and elite warnings are the existing red shapes, only larger; the client draws size and time from `kind` and `radius`. One boss health bar at the top, with the boss's name.
- Gear cards, offers and numbers are shown only to their owner. Others see a short glint over a hero who got Epic or better.
- With 60 ticks of warning, a 200 ms round trip still leaves 48 to step out. Boon picks are reliable messages and cannot be lost; the server picks at 30 s regardless.
- A slow applies in `moveHero`, so it is predicted; a late `self` is eased like other corrections.

## First cut (for the owner's play test) and later

**First cut**, in this order: 1. nine floors with strength table, seals, win/wipe screen, restart, Second wind; 2. boons and camp; 3. gear; 4. three bosses; 5. the two new places (tints and 3 props first, fiends 4 to 9 as recoloured base models first). Dev server only: `?floor=N` starts there, with auto-picked boons and gear.

**Later:** affixes, sets and named legendary effects, somewhere to spend gold, path vote, run length (3, 6, 9 floors) and difficulty for the lead, daily seed, Sorcerer and Rogue boons, biome-specific boss models and sounds, more fiends.

## Acceptance criteria (headless)

1. A floor has 18 (boss floor 10) packs; stairs stay shut at 10 seals and open at 11 with no enemy within 400.
2. A Mudling with one hero near has 36, 56 (rounded) and 68 health on floors 1, 6 and 9.
3. Camp starts only on a new deepest floor, freezes all timers, ends when all picked or after 1800 ticks; offers hold 3 different boons with at least 1 of the class, none at 3 stacks.
4. A higher rarity replaces the slot; an equal or lower one adds 10 gold. Nobody can take another's drop. Health never exceeds 252.
5. Each boss follows its cycle; health matches the factor for N = 1 to 10 and rises, never falls, as heroes arrive; killing boss 9 sets `result = won`.
6. All down sets `wiped`, except that Second wind raises a hero once per floor when the session has 1 or 2.
7. Restart clears floor, gear, boons, gold and stats.
8. Same seed and inputs give the same `hashWorld`; 10 heroes and 100 enemies step below 4 ms and fit 1200 bytes.
9. Bot runs, relaxed: parties of 1, 2, 6 (2 of each class) and 10 finish a run in at least 8 of 10 seeds, each floor within its target time x 0.7 (bots are faster than people), with 6 heroes downed at least once in most runs.
