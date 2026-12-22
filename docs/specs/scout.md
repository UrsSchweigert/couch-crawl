# Ranger, the scout (M2 vertical slice)

**Not built.** The Ranger in the game follows `ranger.md`; this stays as a store of ideas for spotting traps.

You stand a few steps back and hold Space to pepper enemies with arrows, and you see what nobody else can: the floor traps, and enemies on the minimap. Walk near one and it is chalked for the whole team, so "careful, plate by the door" is how a first-time player helps. Keys 1 to 3 are a spread of arrows, a net that holds enemies still and a flare that makes the party hit harder.

Milestone: **M2 Vertical slice**, as the second of its 2 classes (`docs/02-business-proposal.md`; M1 is one class). It is the brief's Ranger. The passive tree comes later. Units are ticks (60 per second) and world units.

## Actions

| Action | Key | Effect | Reach | Focus | Cooldown |
| --- | --- | --- | --- | --- | --- |
| Quick Shot | Space | 9 damage to the first target on the aim line | 240 | gives 4 on a hit | 30 |
| Fan Shot | 1 | 20 damage to every target in a 30 deg half-angle (cos 0.866) | 200 | 35 | 240 |
| Tangle Net | 2 | lands 160 ahead; 5 damage and root 90 in radius 80 | 160 | 30 | 480 |
| Signal Flare | 3 | 360 ticks: enemies within 200 of the spot take 25% more damage; chalks traps within 400 | self | 50 | 900 |
| Dodge, Potion | Shift, Q | as the Warrior (`warrior.md`) | | 0 | 60, 1200 |

- **Focus** (resource, teal bar): 0 to 100, starts at 100. +1 every 10 ticks, or every 5 ticks while no living enemy is within 120. Plus 4 per Quick Shot that hits.
- Health 100 and speed 180/s, the same as the Warrior, so potion, revive and movement prediction do not change.
- Every effect is instant. **Arrows are not entities** (a full snapshot has no room for them).
- Holding, early press, 12-tick action lock and potion rules are those of `warrior.md`.

## Rules

- **Quick Shot hit.** With `t` = distance along the aim and `p` = distance beside it: hit if `0 <= t <= 240 + radius` and `|p| <= 6 + radius`, or the target touches the hero. The smallest `t` wins, among enemies and containers. Walls block.
- **Fan Shot** uses the Warrior's arc test with its own reach and angle, and breaks containers.
- **Net.** The centre stops at the last free point before a wall. A rooted enemy does not move but may still swipe or lob. A charge or charge windup is cancelled (recover 30). After a root the enemy cannot be rooted for 240 ticks.
- **Flare.** A new one replaces that Ranger's old one. Overlapping flares do not add up. Boosted damage is `round(damage * 125 / 100)`.
- **Aim** uses the existing assist (range 240). Click-to-attack walks up to the class's reach, not to melee range.

## Traps and the team

| Who sees a plate | Not chalked | Chalked |
| --- | --- | --- |
| Ranger | yellow outline (all armed plates) | yellow outline and chalk cross |
| Everyone else | nothing until it clicks | yellow outline and chalk cross |

- A plate is chalked when a living Ranger comes within **120** of its centre with line of sight (no key), or a Flare is cast within **400** (walls ignored).
- Chalk stays until the floor ends, also after the trap re-arms or the Ranger leaves or falls.
- Chalk is a warning only. Trap damage, timing and placement stay as in `loot.md`.

## Enemies on the minimap

A Ranger's minimap shows every living enemy on the floor as a small dot, a larger one for a Boulderback. Other classes see heroes only, as today. Enemies exist once their pack has woken, so sleeping packs do not show.

The server leaves `VIEW_RADIUS` (640) off the snapshot of a Ranger's player. There are never more than 100 living enemies, so all of them fit; the price is bandwidth, up to the 22 KiB/s of the worst case. A downed Ranger keeps seeing them, so they still have something to call out.

## Server and client

**Nothing is secret.** Every client builds the floor from its seed and so already holds the trap positions. This is co-op without PvP, so hiding is a matter of drawing. Real secrecy would need server-only trap placement and is not worth it.

| Server decides and sends | Client only draws |
| --- | --- |
| each slot's class, hits, root, flare, chalked plates, trap phase and damage | unchalked armed plates, shown only if the own class is Ranger (replaces `?scout`) |

| Where | Fields |
| --- | --- |
| Join, roster | `heroClass` (0 Warrior, 1 Ranger). Unknown or missing is 0. Chosen at join, kept with the rejoin token |
| Hero | `heroClass`; `grit`, `gritRegenTicks` renamed `resource`, `resourceRegenTicks`; rest as the Warrior |
| Enemy | `rootTicks`, `rootImmuneTicks` |
| World | `trapsMarked[]` (by trap index), `flares[]` of `slot`, `x`, `y`, `ticks` |
| `floor` message | `marked: number[]`, `flares: [x, y, ticksLeft][]` (integers), sent on change |
| `self` message | `resource` instead of `grit` |

`hashWorld` includes the new fields. A new floor or run clears chalk, flares and roots. The protocol version goes up. Snapshots keep 10 bytes per entity: the `action` values 1 to 4 mean Quick Shot, Fan Shot, Tangle Net, Signal Flare when the roster says Ranger.

**Join screen.** Two large cards, "Warrior: get close" and "Ranger: stand back, spot traps". Warrior is preselected, so Enter still joins at once. Any mix of classes is allowed.

## Ten heroes and network delay

| Heroes (all Rangers) | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hero values | same | same | same | same | same | same | same | same | same | same |
| Quick Shot damage per second, one target | 18 | 36 | 54 | 72 | 90 | 108 | 126 | 144 | 162 | 180 |

- The Warrior does 24 per second; the Ranger trades damage for safety. Enemy scaling is unchanged (`enemies.md`).
- Arrows are 6-tick streaks. Those of other players, their nets and flare rings are drawn at 35 percent in the player colour, under characters. No effect uses warning red; chalk differs by shape (cross), not only colour.
- The Ranger has a bow silhouette that cannot be mistaken for the Warrior.
- The own shot animates on the key press; damage and root show when the server confirms, without rewind. The client draws a net from the caster's position and aim for 90 ticks.
- Chalk arrives reliably, one trip late. The 120 radius gives a Ranger in front a head start, and the 36-tick trap warning still protects everyone.

## Acceptance criteria (headless)

1. Holding Attack for 120 ticks deals exactly 36 to the nearer of two enemies in line at 200 and 230, 0 to the farther, and nothing through a wall.
2. Fan Shot damages every enemy inside its arc and none outside. Each skill takes its Focus and cooldown.
3. A rooted Mudling does not move for 90 ticks and cannot be rooted again for 240 more; a Boulderback windup is cancelled.
4. In a flare a Swing deals 15 and Quick Shot 11; two flares give the same numbers; after 360 ticks they are 12 and 9.
5. A Ranger at 120 from a plate with sight chalks it; at 121, behind a wall, downed, or as a Warrior it does not. A Flare chalks at 400 and not at 401.
6. Chalk survives trap re-arming and the Ranger's removal, and is gone on the next floor.
7. `heroClass`, `marked` and `flares` round-trip; malformed values are rejected or fall back to Warrior.
8. Focus gains 12 in 60 ticks with no enemy within 120, and 6 with one near (from below the cap, no hits).
9. A Ranger's snapshot holds a living enemy further than 640 away, a Warrior's does not; only the Ranger's minimap draws enemy dots.
10. 10 Rangers and 100 enemies: mean `step` below 4 ms, snapshot at most 1200 bytes; same seed and inputs give the same `hashWorld`.
