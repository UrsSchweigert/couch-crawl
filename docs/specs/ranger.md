# Ranger

You shoot from a distance and keep moving. Keys 1 and 2 are a fan of arrows and a net that slows down a whole pack. Key 3 makes you invisible for half a minute: walk past the fiends, or straight through a shut door, and have a look at what is behind it.

Units: ticks (60 per second) and world units. Numbers are in `packages/sim/src/classes.ts`; whatever is not named here works as for the Warrior (`warrior.md`). Arrows are described in `cleric.md`. `scout.md` is an older plan for this class with traps to spot; it is not built.

| Action | Key | Effect | Range | Focus | Cooldown |
| --- | --- | --- | --- | --- | --- |
| Shot | Space | an arrow, 11 damage to the first enemy it meets | 300 | 0 | 30 |
| Volley | 1 | 5 arrows, each for another enemy ahead, 12 damage each | 260, half-angle 60 deg | 35 | 240 |
| Snare | 2 | a net of radius 80 over the nearest enemy ahead, for 240 ticks: those inside move at a quarter of their speed, and no Boulderback starts a charge | 300, half-angle 60 deg | 30 | 480 |
| Stealth | 3 | unseen for up to 1800 ticks (30 s) | | 0 | 7200 (2 min), from its end |
| Dodge, Potion | Shift, Q | as the Warrior | | 0 | 60, 1200 |

- **Health 100.** None of it comes back by itself, at rest or in a fight, on either difficulty (owner, 2026-12-24): only by potion, the Cleric, a revive, Second wind or a new floor.
- **Focus** (violet bar): 0 to 100, starts at 100, +1 every 9 ticks.
- **Volley** (2026-12-30, players asked that every arrow finds a target). The nearest enemy ahead and in sight gets the first arrow, the next one the second, and so on; what is left goes round again, at most 3 for one enemy (`VOLLEY_ON_ONE`), 0.04 rad beside the first so that all can be seen. The rest, or all of it with nobody ahead, flies in the outer places of a fan 0.16 rad apart. Arrows fly straight and hit whoever is first in their way.
- **Snare** without an enemy ahead only waits as an early press and costs nothing.

## Stealth

`STEALTH_TICKS` is how long it lasts (owner: 30 seconds), `STEALTH_COOLDOWN` the wait after it: 2 minutes since the first session with players (2026-12-30), before that 30 seconds.

- Fiends lose and ignore the Ranger, an attack aimed at them alone is broken off, and they do not bump into them. A spore or a charge meant for somebody else still hurts. No pack wakes and no trap goes off.
- **Doors.** The Ranger walks through shut doors, not through walls. The door stays shut, does not open by itself for them and cannot be used. Stairs still work.
- **It ends** after its time, with a new press of an attack or of skill 1 or 2, or when the Ranger goes down. An attack key held since before does not end it, but does not shoot either.
- **Ending in a shut door** puts the Ranger out on the side their middle is nearer to; south or east on a tie.
- It is part of `moveHero`, so the client predicts it. The snapshot has a bit for it, and `self` the tick it ends.
- The party sees the Ranger half transparent; the player sees the seconds left over the hero and on the button.
