# Burrs, a dark lamp and the Supper bell

What elites and bosses leave on a hero, and how the party takes it off again (issue #92). It is
there to make colleagues walk to each other. Nothing here stuns or stops a hero, and floor 1 has
none of it. The numbers are first guesses; balance is issue #84. Code: `packages/sim/src/ailments.ts`.

## The rules

One at a time. Whoever is hit while dodging gets none.

| Way out                  | How                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A friend                 | Stands within 48 for 1.5 s, in sight, no key. They must have none themselves. Stepping away loses it as fast as it was won, as in a revive |
| A Healing Circle         | Counts as such a friend                                                                                                                    |
| Mend                     | At once. It can be cast on somebody at full health who has one; without a target the hurt come first                                       |
| A potion (Q)             | At once, and it can then be drunk at full health too                                                                                       |
| Time                     | It runs out                                                                                                                                |
| Falling, or a new floor  | Clears it                                                                                                                                  |

Then no new one sticks for 3 s. No class is needed for any of this.

| What        | From                                                                           | Warning                                                        | Does                                                                                                              | Lasts |
| ----------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----- |
| **Burrs**   | Small elites (Mudling, Bramblet, Frostling) from floor 2: every third attack   | It shakes itself: a ring of 90 that goes with it, 1.25 s       | 3% of the most health a second (relaxed: three quarters), never the last point; a Cleric's own recovery stops     | 8 s   |
| **Snuffed** | Throwing elites (Puffcap, Bogbelly, Rime Spitter) from floor 5; the King's Sweep | The circle of the throw, with smoke; 1 s                     | Light radius 200 in place of 465; 30% less damage from attacks, skills and arrows. Healing is not reduced         | 10 s  |

The shake itself does no harm. A shove (Back Off) stops it like a windup, and so does killing the elite. A snare does not.

## The Supper bell

In Old Clapper's round it takes the place of the second "Little bells". It hangs over one hero and
goes with them for 2 s, then stands still for 1 s and falls on a ring of 80.

- Needed under it, the marked hero included: 2 of up to 4 heroes on their feet in the arena, 3 of 5 or 6, 4 of 7
  or 8, 5 of 9 or 10.
- Enough: 15% of the own most health from each. Alone: 80%. In between by how many are missing.
  Relaxed takes three quarters. Armour and a dodge count as with any hit.
- The marked hero is hit wherever they are, and always counts as one of those under it, so that
  whoever came to them is not left alone. In the last second one can walk out of the ring; that
  would otherwise be the best answer, and the opposite of gathering.
- Picked at random, never the same hero twice running. With fewer than two heroes in the arena, or
  nobody else to pick, he rings the Little bells instead.
- If the marked hero falls or leaves, the bell is gone. His next attack begins as it falls.

## What the players see

Shape and word, never colour alone. Red stays for attacks and green for healing.

- **On the hero**: burrs sticking to the body with small puffs; or a dark figure with a wisp of
  smoke. Over the head one picture; a circle around it fills while somebody helps.
- **On the elite**: it wears the burrs, or carries a dead lamp.
- **On the floor**: the marks of these attacks show also with the warnings (T) off: the red ring of
  the shake, set with burrs; the red circle with smoke; and the bell's ring in gold, in as many parts
  as heroes are needed, filled by those who stand in it.
- **The card over the skills**: picture, one sentence, and a bar running down. Once the bell stands
  still its hero reads "Stay in the ring!".
- **The list of players**: the word (BURRS, LAMP OUT, BELL, SLOWED).
- **Within 150 of somebody who has one**: "Stand by Anna to help".
- **R** ("Rescue needed"): says what is wrong, and goes to everybody, not to the Clerics alone.
- **Slowed** (Bogbelly's moss) has a picture, a word and a card too: "Slowed! It wears off", since frost vents and bog traps slow, too.

## On the wire (protocol 44)

A snapshot has not grown. A hero's id has the ailment in bits 13 and 14, "somebody is helping" in bit
7 and "slowed" in bit 15. A shot's action says what it is (`Marked`), and the bell's facing byte is
the slot of its hero. The own time left is `ailmentUntil` in `self`, sent when it changes.

## Bots

They stand by whoever has one, or go to a friend with their own; one helper is enough. A Cleric mends
it. With nobody near they drink a potion. They gather under the bell, and its hero waits for them.

## Measuring it

`World.hazards` has a bit for each of the three (`Hazard`): set it to what should be there and play
the same seeds with and without.

First look (2026-12-24, casual bots, relaxed, all secrets found; far too few runs to balance by):

- Six heroes, 8 runs each: 7 won without any of the three, 5 with all; one run got stuck in each.
- Six heroes in 2 runs (15 floors): 18 elites with burrs attacked, only 3 lived to their third attack
  and shook, and nobody got burrs. Two heroes in 2 runs (20 floors): 23 shakes, 12 times burrs. For
  large parties "every third attack" is late (#84).
- A lamp was blown out 35 times in those runs with six heroes, 53 times with two.
- The bell on normal, from an independent review before the marked hero always counted (floor 3, six
  casual bots, 40 fights each): 40 won and 5.35 falls a fight without it, 36 won and 15.75 falls with
  it. On relaxed it made no difference. For #84; nothing was tuned.
- On floor 3 the bell made up 15% of all damage to six heroes (3 runs).

`npx tsx tools/playtest/runs.ts --hazards none` (or `burrs,snuffed,bell`).
