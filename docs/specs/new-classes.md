# Two new classes: Battlemage and Rogue (#168)

## Summary for the owner

**Battlemage: clears groups from the back, and needs the others in front of him.**

- Throws a slow orb of light that bursts and also hurts those standing close by.
- 1 Pillar: moonlight strikes down on a group. 2 Tide: pushes everybody around him away.
- 3 Beam: a ray through everybody in a line. 4 Mark: for a few seconds the whole party hurts one fiend more.
- 5 Moonrise, the big one: one huge blow on a whole group.
- Fragile: little health, slow on his feet, and nothing comes back by itself.
- Against the Ranger: he is clearly better against groups. She is better against a single fiend and a boss, faster, tougher, can walk unseen and can hold a pack with her net.
- His reach is only a little longer than hers: the screen ends there, and nobody should shoot at what they cannot see.

**Rogue: the most damage to one fiend, up close, and quickly in trouble.**

- Two fast cuts with the daggers, for two fiends at most.
- 1 Lunge: a leap at a fiend and back. 2 Trip: those in front stumble and do nothing for a moment.
- 3 Soot: unseen for 4 seconds, and the next blow counts double. 4 Quick Hands: cuts much faster for a while.
- 5 Everywhere at Once, the big one: eight blows from all sides, and nothing can hurt her meanwhile.
- Hurts a fiend more while it is after somebody else. So she and a Warrior are a good pair.
- The fastest of all, with about three quarters of the Warrior's health.
- Against the Warrior: he holds the crowd, protects the others and hits everybody in front. She picks one and finishes it.

**For you to decide** (without an answer we do what is recommended):

1. Players who choose no class: still only Warrior, Cleric or Ranger (recommended), or the new ones too?
   **Decided by the owner on 2027-01-01: all five.**
2. Older computers that need the large pictures: with four or five different classes in a party, show the heroes there a little less sharp (recommended), or allow more graphics memory?
   **Decided by the owner on 2027-01-01: a little less sharp.**
3. The app's start screen needs a painting of each, about 2 USD together (an estimate from the last ones). Yes (recommended), or a picture of the game figure for nothing?
   **Decided by the owner on 2027-01-01: yes, painted.**

All numbers are first values. They have to be measured before a release, because the last balance pass knows only three classes.

---

Units: ticks (60 per second) and world units. Whatever is not named works as in `warrior.md`: one action at a time, early press, dodge (20 of the resource), potions, no health back by itself. New numbers go into `packages/sim/src/classes.ts`. Names shown are English in both languages, like the other skills.

## Battlemage (class 3)

**Role line:** "strikes whole groups from afar. Falls quickly". Health **95**, speed **90**. Resource **Moonlight** (silver bar): 0 to 100, +1 every 9 ticks.

| Action | Key | Effect | Range | Cost | Cooldown |
| --- | --- | --- | --- | --- | --- |
| Orb | Space | flies like a bolt; 12 to the first enemy, 6 to all others within 40 of it | 320 | 0 | 42 |
| Pillar | 1 | on the enemy ahead with the most others near: after 30 ticks 29 to everybody within 80 of that spot | 320, half-angle 60 deg | 30 | 300 |
| Tide | 2 | 10 all around, pushes 96 away and interrupts, like Flash | 110 | 30 | 480 |
| Beam | 3 | 30 to everybody in a lane 20 to each side of the aim; walls stop it | 320 | 30 | 480 |
| Mark | 4 | the nearest enemy ahead takes 15% more damage from everybody for 360 ticks; bosses too | 320, half-angle 60 deg | 20 | 960 |
| Moonrise, ultimate | 5 | as Pillar: after 60 ticks 140 to everybody within 140 | 320, half-angle 60 deg | 0 | 5400 |

- Pillar, Beam, Mark and Moonrise without an enemy ahead only wait and cost nothing. Pillar and Moonrise stay where they were cast; a fall of the caster does not stop them.
- Two Marks on one enemy do not add up; a new one starts the time again and the higher percent counts.
- **Why 320.** On a computer the view ends 226 units to the sides, 255 up and down and 320 towards the corners of the isometric grid, on a phone earlier. The Ranger has 300.

**What the player sees.** The staff thrust for every action, the burst of light at its tip. Orb: a violet ball with a moon's edge and a small ring where it bursts. Pillar and Moonrise: a silver circle on the floor at once (never red), then a column of violet light that swells, never a white flash. Tide: one silver wave. Beam: a thin white-violet line. Mark: a turning half moon over the fiend, for everybody, so that a team can say "hit the one with the moon".

**Bot.** Keeps 90 away like every unarmoured class. Moonrise on a boss or 4 in the circle; Mark on a boss, elite or anybody with 150 health or more without one; Tide with 2 within 90; Beam with 2 in the lane to the nearest; Pillar on 2 or more, or on one with 60 Moonlight.

## Rogue (class 4)

**Role line:** "fast, deadly to one fiend at a time. Falls quickly". Health **140**, speed **120**. Resource **Nerve** (copper bar): 0 to 100, +1 every 5 ticks.

| Action | Key | Effect | Range | Cost | Cooldown |
| --- | --- | --- | --- | --- | --- |
| Twin Cut | Space | 18 to the nearest 2 enemies in the arc | 50, half-angle 45 deg | 0 | 30 |
| Lunge | 1 | 30 to the nearest enemy ahead, and back again | 130, half-angle 45 deg | 20 | 240 |
| Trip | 2 | 8 to all in the arc; they stumble and do nothing for 90 ticks. Not bosses | 80, half-angle 60 deg | 20 | 360 |
| Soot | 3 | Stealth for 240 ticks; the first blow within 60 ticks of its end deals double | | 20 | 900, from its end |
| Quick Hands | 4 | for 360 ticks Twin Cut has a cooldown of 18 | | 25 | 1200 |
| Everywhere at Once, ultimate | 5 | for 96 ticks a blow of 25 every 12 ticks, 8 in all, to the enemies within 180 in turn, the nearest first; nothing hurts her meanwhile | 180, all around | 0 | 5400 |

- **Blind side**, always on: 20% more damage to an enemy whose `targetSlot` is another hero's. It adds to might, it does not multiply. A boss counts by whom its last attack was for.
- **Lunge moves only the picture.** The server hits at once and her place stays the same. So nothing has to be predicted, and it makes nobody faster on the way (the owner's rule for dodging).
- **Trip** cannot catch the same enemy again for 240 ticks after it gets up, or several Rogues would hold an elite for ever.
- **Soot** is the Ranger's Stealth in `moveHero` with its own times, doors included. 4 seconds are for getting out of trouble; scouting stays the Ranger's.
- During the ultimate she can walk but start nothing else. With nobody in reach a blow is lost. It waits for an enemy within 180. Lunge and Trip wait for one ahead.

**What the player sees.** Twin Cut: two crossing cuts, copper-coloured when the fiend looks at somebody else (the page works that out from its facing). Lunge: the figure darts to the fiend and back in 200 ms, with the scarf behind. Trip: a low sweep, dust, fiends swaying as after a charge. Soot: a grey puff, then half transparent. Ultimate: pale after-images of her at each fiend hit. No blood.

**Bot.** Takes the nearest fiend within 120 that is after somebody else, else the nearest. Ultimate on a boss or 3 within 180; Soot below half health with 2 within 100, then no blow for 60 ticks; Trip with 2 in reach or a windup under way; Quick Hands on a boss, an elite or 3 within 100; else Lunge. The bots of the playtests also let a Warrior begin (they fight within 130 of him), strike from the end of their reach, and below 60% health lead whoever is after them round behind him.

## Against the other classes

Worked out, not measured: no gear, every key used as often as it pays.

| Damage a second | Warrior | Ranger | Battlemage | Rogue |
| --- | --- | --- | --- | --- |
| One fiend or boss | 33 | 32 | 25 | 54, blind side 64 |
| Four close together, all of them counted | 133 | 38 | 63 | 98, blind side 118 |
| Health / speed | 180 / 100 | 100 / 110 | 95 / 90 | 140 / 120 |
| What only they do | Taunt, Guardian | 30 s unseen, net, fire | Mark, blows on far groups | Trip, double blow |

| Heroes | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| All values above | same | same | same | same | same | same | same | same | same | same |
| One Mark adds, damage a second on its fiend | 1 | 3 | 4 | 6 | 7 | 8 | 10 | 11 | 13 | 14 |

Both count as damage dealers: the aim stays a third each of Warriors, Clerics and damage. `neededClass` counts Ranger, Battlemage and Rogue as one role, so that a party still gets a Warrior and a Cleric first, and gives out the one of the three the party has the fewest of; the seed of the run says with which it begins (choice 1: all five). Fiends, packs and `clericShare` do not change.

## Upgrades, shrine, a hero alone

| For | Boon (id) | Per pick, 3 at most |
| --- | --- | --- |
| Battlemage | Heavy Orb (13) | Orb +3, its burst half of that |
| Battlemage | Wide Moon (14) | Pillar and Moonrise radius +10 |
| Battlemage | Long Mark (15) | Mark +3%, 1 s longer |
| Rogue | Long Lunge (16) | Lunge range +20, damage +6 |
| Rogue | Long Stumble (17) | Trip 20 ticks longer, reach +10 |
| Rogue | Soft Spot (18) | blind side +6% |

- **Knack shrine:** "your orb bursts twice as wide" (40 to 80); "your cuts hit up to 5 fiends".
- **Gear** works as it is: weapon, armour and charm have one number each for all classes. The three weapon looks are modelled.
- **`BOSS_ALONE`** needs a row each, or the game breaks at the first boss. Battlemage 120, 180, 150, 500; Rogue 900, 225, 180, 300 (measured; the table with all classes is in `run.md`).
- **The Lantern King's Callings** take every class in the party; two more names and colours on the plates.

## Controls

- Same keys, mouse, controller and phone buttons: four skills and an ultimate. By mouse aimed (`AIMED`): Battlemage 1, 3, 4, 5; Rogue 1, 2. The phone reads that from `cos`; Beam has `cos` 1 and its preview is a line.
- Auto-attack and "step up to a fiend" on the phone work for the Rogue as for the Warrior (`ranged: false`).
- The first minute needs three sentences each: "Press {skill1}: moonlight falls on a group.", "... a wave pushes fiends away.", "... a ray through everybody in a line."; "... you leap at a fiend and back.", "... fiends in front of you stumble.", "... fiends cannot see you, and your next hit counts double."
- The class choice in the browser and the app's start screen go from three to five cards, also at 568x320.

## Data

| Where | New |
| --- | --- |
| `HeroClass` | `Battlemage: 3`, `Rogue: 4` (fits the 3 bits) |
| `Action` | 20 to 31, six per class: **all 5 bits are then used up** |
| `Missile` | `Orb: 13`, `Pillar: 14` (Moonrise is the same with a larger radius); only 15 is left |
| `ClassKit` | `stealth?: { ticks, cooldown }` (Ranger 1800, 7200; Rogue 240, 900), `most?` (targets of the basic attack) |
| `Hero` | `quickTicks`, `danceTicks`, `ambushTicks`; cleared by a fall and by `noAid` |
| `Enemy` | `markTicks`, `markPercent`, `tripPause` |
| `Bolt`, `Zone` | `burst?` (radius); a zone that strikes once when its time is up, with `damage` |
| Snapshot | bit 2 of an enemy's first byte: marked. Still 10 bytes each |
| `self` | `running` carries `quickTicks` and `danceTicks`; `stealthUntil` serves Soot |
| Versions | protocol 56; saved runs format 8 (boons filled up from 13 to 19, new fields 0); `readKeptHero` fills up boons too |

## Reused and new

| Part | Reused | New, rough lines |
| --- | --- | --- |
| Battlemage, simulation | bolts, `crowd`, `prey`, zones, the push of Flash | burst, strike at the end of a zone, lane, Mark in `damageTarget`: 130 |
| Rogue, simulation | `targetsHit`, Stealth, `invulnTicks`, the `Recover` state | limit of targets, blind side, Trip, double blow, Quick Hands, ultimate: 150 |
| Shared | boons, gear, shrines, party scaling, revive | tables, roles, `BOSS_ALONE`, old saves, hash: 120 |
| Bots | moving, fleeing, helping | two skill choices, in `standIn.ts` and `tools/playtest/bots.ts`, which take everybody else for a Ranger today; letters `b` and `d`: 150 |
| Page | swing clip, Stealth look, hit finder, windows | effects, 10 icons, 2 attack pictures, faces, guide, texts with German cards and shrines: 700 |
| Tests | | 600 |
| No code | figures (rendered, 5 layers each) | sounds for 12 actions, 2 paintings, website and guides |

**Order:** 1. classes, actions, old saves, roles. 2. Battlemage. 3. Rogue. 4. bots, first measurement. 5. page, phone, app. 6. balance, then release.

**Graphics memory.** Floor 7 has 0.4 MiB left of 480 with Warrior, Cleric and Ranger, who take 156; all five take 276. Only classes somebody plays are loaded, on floor 0 and at the start too. Original pages are shown at half size once the figures of a party do not fit (every party with four or five classes, some with three), and parties with a new class have limits of their own for compressed pages (owner, 2027-01-01). Numbers: `limits.md`, "Five classes".

## Ten heroes and network delay

- Effects of others at 35 percent, as today. One Mark sign per fiend, one circle per Pillar; ten Battlemages have at most 10 orbs and 20 circles. After-images only for the own hero and the two nearest Rogues.
- Silver, violet and copper lie away from the red of warnings and the green of healing; the signs differ by shape too.
- Nothing new moves a hero but Soot, which the client predicts already. Orb, Pillar and Mark appear when the server says so; the 30 and 60 ticks hide 200 ms of delay. Blind side and Trip are judged on the server alone.

## Acceptance criteria (headless)

1. Every action has its table damage, cost, cooldown and reach; a held key casts once; with no target ahead nothing is spent.
2. Orb: 12 to the first, 6 within 40, none beyond; none through a wall. Pillar strikes once, at tick 30, and misses whoever has left the circle; Moonrise at 60.
3. Beam hits an enemy 20 + radius beside the lane and none further out; not behind a wall.
4. A marked enemy takes 15% more from every class, rounded, for 360 ticks; two Marks are not 30%.
5. Twin Cut hits 2 of 3 enemies in the arc, the nearest. Blind side applies with `targetSlot` of another hero and not with her own or -1.
6. Trip stops a windup, lasts 90 ticks, does nothing to a boss and fails within 240 ticks after it.
7. Soot ends after 240 ticks or with a new press; one blow is doubled, the next is not; the Ranger's Stealth is as before.
8. The ultimate deals 200 to one enemy alone, 25 each to eight; she loses no health in those 96 ticks and can be hurt again after them.
9. Position before and after Lunge is the same. Predicted movement of a Rogue at 100 ms matches within 3 units, in Soot too.
10. Saves of formats 1 to 7 load with 19 boons; Warrior, Cleric and Ranger deal and take the same damage as before; same seed and inputs, same `hashWorld`.
11. Joining without a choice gives Warrior, Cleric and one for the damage in turn, of whom each of the three classes comes up; with a Rogue there, no Ranger is "missing".
12. Each new class alone, by the phone's controls, beats a pack of floor 1 (the existing test).
13. 10 heroes of five classes and 100 enemies step below 4 ms and fit 1200 bytes.

**Measured, not tests** (`runs.ts`, casual, 96 runs each): parties `wcb`, `wcd` and `wcrwcb`, `wcrwcd`, `wcbwcd`, and ten of five classes, win 40 to 60 percent, at most 10 points from the same size with Rangers. Each new class falls at most 1.5 times as often as the Ranger. One player with two healers wins 10 to 15 of 16. Alone, practised, each boss of floors 3, 6 and 9 falls in 1 to 15 of 40. If the Ranger's place falls empty, lower Pillar first; if the Rogue makes bosses too short, blind side.
