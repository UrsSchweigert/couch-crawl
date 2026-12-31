# Cleric, the healer

You stay behind the others and throw light at the fiends. Whenever a friend's bar runs low you press 1, and they are patched up: no aiming needed, the most hurt friend is found for you. Your own health comes back by itself, and your Mana shields you from a part of every hit.

Units: ticks (60 per second) and world units. Numbers are in `packages/sim/src/classes.ts`; whatever is not named here works as for the Warrior (`warrior.md`): holding, early press, one action at a time, dodge, potion, revive.

| Action | Key | Effect | Range | Mana | Cooldown |
| --- | --- | --- | --- | --- | --- |
| Bolt | Space | light that flies and deals 9 to the first enemy it meets | 280 | 0 | 36 |
| Mend | 1 | heals one hero 35 at once and 30 more over 360 ticks, 5 every 60 (until 2026-12-31: 45 at once) | 360 | 20 | 60 |
| Healing Circle | 2 | a circle of radius 130 for 300 ticks; heals everybody inside 6 every 24 ticks, 72 in all (until 2026-12-30: radius 90, 4 each time) | 360 | 45 | 720 |
| Flash | 3 | 15 damage all around, pushes 96 away and interrupts like Back Off | 100 | 30 | 480 |
| Dodge, Potion | Shift, Q | as the Warrior | | 0 | 60, 1200 |

- **Health 85** (60 until 2026-12-31). Recovers 1 every 6 ticks at rest and 1 every 15 ticks in a fight (an enemy within 400).
- **Mana** (blue bar): 0 to 100, starts at 100, +1 every 6 ticks (every 7 until 2026-12-31).
- **Mana shield.** Always on, no key: Mana takes 30% of every hit, in whole points and after all other protection. It stops at 20 Mana, so that one Mend is always left. Health lost is what counts in the statistics.
- **Mend goes on.** After the first 35 the hero gets 5 health a second for six seconds, more with the Cleric's gear and boons like every heal. A new Mend starts that anew and does not add to it. It ends with a fall and at the stairs, and goes on if the Cleric leaves the game. Warm Light adds to the first part only.
- **Who is healed.** The hero under the pointer when the key is pressed, if hurt and in range; else the one who has lost the largest share of their health, the Cleric included. Walls do not matter. The downed cannot be healed, only revived.
- **Healing Circle** lies where that hero stands at that moment and does not follow them.
- **No waste.** Mend and Circle with nobody hurt in range only wait as an early press, cost nothing and do not hold up the Bolt.
- **Mouse.** A left click on a hurt friend is a Mend for them. A click on an enemy walks into range and shoots.
- The health bars of all heroes are always shown to a Cleric.

## Bolts and arrows

Light and arrows are entities of the simulation (`packages/sim/src/bolts.ts`), so everybody sees them. They move 12 per tick, hit within 7 of an enemy's edge, break barrels without stopping, and end at a wall, a shut door, an enemy or their range. At most 60 exist. Aim assist reaches as far as the weapon; with the keys, if nobody is ahead, it takes the nearest enemy behind, so one can shoot while backing off.
