# Burrs, a dark lamp, poison, confusion and the Supper bell

What fiends and bosses leave on a hero, and how the party takes it off again (issues #92 and #102). It is
there to make colleagues walk to each other. Nothing here stuns or stops a hero, and floor 1 has
none of it. Balanced in issue #84 (`../playtests/m1-balance.md`). Code: `packages/sim/src/ailments.ts`.

## The rules

One at a time. Whoever is hit while dodging gets none. This is for burrs and a dark lamp; poison and
confusion each have only some of these ways out, see below.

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
| **Poison**  | Bogbelly (floors 4 to 6): the second throw of each and then every third one   | The circle of the throw, with green bubbles; 1 s               | 5% of the most health a second (relaxed: three quarters), never the last point; no own recovery | 6 s   |
| **Confused** | Rime Spitter (floors 7 to 9): the third throw of each and then every fourth, both of its circles | The circles of the throw, with swirls; 1 s | Keys, clicks and the dodge go the opposite way | 4 s   |

- **Poison** goes with a potion, a Mend or a Healing Circle, or by itself. A friend who stands by does
  nothing for it.
- **Confusion** goes by a friend who stands by, or by itself. Neither a potion nor a Cleric's spells
  help, and a potion at full health is not used up for it. After it no other
  confusion sticks to the same hero for 75 s of play, whatever ended it; falling and the stairs do not
  shorten that. Nobody is confused while a boss is awake: none is thrown, and one still in
  the air only hurts. Whoever is confused as it wakes is rid of it: at once if it is introduced, when nobody
  is moved, else 0.4 s later, as after a friend's help.
- **Elites** that carry a dead lamp throw that and nothing else; an elite Bogbelly on floor 4 has none yet and poisons.
- **Clicks while confused**: a click walks as far the other way and stops there. A walk under way turns
  round, and ends as the confusion ends, so nobody runs back. A click on an enemy out of reach walks away from it; one within
  reach is struck, and a door or chest at hand opens. Aiming is as always.

The shake of an elite with burrs does no harm in itself. A shove (Back Off) stops it like a windup, and so does killing the elite. A snare does not.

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
- What is seen: an old bronze bell with iron teeth round its mouth, let down on a chain. It swings wider and faster as
  the time runs out, is pulled up a little, and falls in the last 11 ticks. It stands for half a second in dust and
  light and is hauled up again; the own hero is seen through it. Rendered (`tools/blender/bell.py`); its motion is in
  `apps/game/src/bellMotion.ts`. The simulation knows none of this. The small picture on the card is still a sign.
- If the marked hero falls or leaves, the bell is gone. His next attack begins as it falls.

## What the players see

Shape and word, never colour alone. Red stays for attacks and green for healing.

- **On the hero**: burrs sticking to the body with small puffs; or a dark figure with its dead lamp
  smoking on a hook at the shoulder; or green bubbles that rise; or swirls about the head. Over the head one picture; a circle of light around it fills while somebody helps.
- **On the elite**: it wears the burrs, or carries a dead lamp.
- **On the floor**: the marks of these attacks show also with the warnings (T) off: the red ring of
  the shake, set with burrs; the red circle with smoke, bubbles or swirls; and the bell's ring in gold, in as many parts
  as heroes are needed, filled by those who stand in it.
- **The card over the skills**: picture, one sentence, and a bar running down. Once the bell stands
  still its hero reads "Stay in the ring!".
- **The list of players**: the word (BURRS, LAMP OUT, POISONED, CONFUSED, BELL, SLOWED).
- **Within 150 of somebody who has one**: "Stand by Anna to help". With poison only a Cleric is told: "Heal Anna of the poison".
- **R** ("Rescue needed"): says what is wrong, and goes to everybody, not to the Clerics alone, but for poison. Only a Cleric reads "I am poisoned! Heal me!"; everybody else "Rescue needed!".
  A call made while down, under the bell or with an ailment ends by itself once none of these is left, so a second trouble or a fall keeps it on. Wounds and the slow do not count: a call for healing stays on until R is pressed again.
- **Slowed** (Bogbelly's moss) has a picture, a word and a card too: "Slowed! It wears off", since frost vents and bog traps slow, too.

- **On the card** for the own hero: "Confused! You walk backwards", and against poison what helps right now:
  "Poisoned! Drink (Q)"; while the potion cools "Heal yourself (1)" for a Cleric, "Find a Cleric" if there is another one on their
  feet, else "It wears off".

## On the wire (protocol 45)

A snapshot has not grown. A hero's id has the ailment in bits 13 and 14, "somebody is helping" in bit
7 and "slowed" in bit 15. A shot's action says what it is (`Marked`), and the bell's facing byte is
the slot of its hero. The ailment's two bits hold four values; the fifth, poison, is "somebody is helping"
with no ailment, since nobody helps with it by standing there. The own time left is `ailmentUntil` in `self`, sent when it changes.

**Confusion does not make the own hero jump.** `moveHero` turns the stick round, on the server and in
the client's prediction alike, by the ticks that are left. Both know the tick beforehand: the
first 0.4 s of it change nothing (`TURN_NOTICE_TICKS`), and a friend's help, or a boss that wakes without an introduction, ends it 0.4 s later. A
test at about 120 ms there and back stays within 4 units of the server; without the notice it is
off by 19. On a slower link than 0.4 s the correction is eased in as any other.

## Bots

They stand by whoever has one, or go to a friend with their own; one helper is enough. A Cleric mends
it. With nobody near, and against poison at once, they drink a potion. Confused
ones press the opposite keys; those of the playtests only after their reaction time. They gather under the bell, and its hero waits for them.

## Measuring it

`World.hazards` has a bit for each of the five (`Hazard`): set it to what should be there and play
the same seeds with and without.

First look (2026-12-24, casual bots, relaxed, all secrets found; far too few runs to balance by):

- Six heroes, 8 runs each: 7 won without any of the three, 5 with all; one run got stuck in each.
- Six heroes in 2 runs (15 floors): 18 elites with burrs attacked, only 3 lived to their third attack
  and shook, and nobody got burrs. Two heroes in 2 runs (20 floors): 23 shakes, 12 times burrs. For
  large parties "every third attack" is late. Since elites live longer (#84), six casual heroes get burrs
  0.2 times a floor on floors 2 and 3, 0.8 on 4 to 6 and 1.6 on 7 to 9.
- A lamp was blown out 35 times in those runs with six heroes, 53 times with two.
- The bell on normal, from an independent review before the marked hero always counted (floor 3, six
  casual bots, 40 fights each): 40 won and 5.35 falls a fight without it, 36 won and 15.75 falls with
  it. On relaxed it made no difference. For #84; nothing was tuned.
- On floor 3 the bell made up 15% of all damage to six heroes (3 runs).
- Before #84, when the first throw poisoned and then every second one: poison and confusion (3 whole runs each, casual, relaxed): six heroes were poisoned 55 to 65 times a run
  and confused 14 to 25 times, two heroes 19 to 32 and 16 to 18 times, nearly all of it one Warrior.
  Since then a hero has 75 s of rest: the worst-hit one of two casual bots is confused 7 to 9 times on the
  three floors of the Icehouse (about 35 minutes, 6 runs), of six 5 to 8 times, of six "new" ones 6 to 12 times. Poison did little harm, since the bots
  drink or mend soon. Of 20 runs of six heroes 12 were won with both and 10 without: no difference to be seen.
- Runs that get stuck (six "new" bots, relaxed, `--safe`, 24 seeds, before the 75 s): 8 with confusion, 5 without. On floor 9 that is
  the switch `--safe`: five have fallen far away, and the last one, who cannot be hurt, stands alone before a boss that
  heals. Of the falls before it looked at in four such runs, one was a party confused all at once by three Rime
  Spitters; in the others hardly anybody was confused.

`npx tsx tools/playtest/runs.ts --hazards none` (or some of `burrs,snuffed,bell,poison,confuse`).
