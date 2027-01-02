# M1 balance, measured with bots

Measured on 2026-12-22 (commit `735bf4a`, simulation numbers unchanged) with `tools/playtest/balance.ts`: scripted Warriors on generated floors in `packages/sim`, no server, no network. These are bot numbers. They say where the game is likely too hard or too easy; they say nothing about whether it is fun or how it feels. Only people can judge that.

```
npx tsx tools/playtest/balance.ts --seeds 1,2,3,4,5,6,7,8
```

Options: `--sizes`, `--profiles`, `--route full|rush`, `--split n`, `--difficulty relaxed|normal`, `--variant softhits|smallpacks|morebig`. Floor seeds are 1 to 8, the bot seeds follow from floor, party size and slot, so the same command prints the same numbers. The full table takes about 80 s.

## One player: normal and hard (2027-01-02, #151)

`npx tsx tools/playtest/runs.ts --healers --sizes 3 --party wcc,ccc,rcc,bcc,dcc --profiles casual --runs 8 --first 160001 --damage --shop --loot 40 --brief`, and the same with `--difficulty normal`, which the app calls "Hard". One casual bot and the two healers of the computer, floors 1 to 10, eight runs each: a class may be 30 points off, all five together about 15.

| Player | Won, normal | Won, hard | Falls of the player in a run, normal and hard |
| --- | --- | --- | --- |
| Warrior | 6 of 8 | 4 of 8 | 10.1, 20.0 |
| Cleric | 6 of 8 | 2 of 8 | |
| Ranger | 5 of 8 | 4 of 8 | 14.6, 18.6 |
| Battlemage | 8 of 8 | 7 of 8 | 21.5, 31.3 |
| Rogue | **0 of 8** | 0 of 8 | 10.9, 6.9 |
| All | 25 of 40 | 17 of 40 | |

- **Hard is harder and can be won.** Without the Rogue 25 of 32 and 17 of 32.
- **A Rogue with two healers hardly gets past floor 4.** On normal 5 of 8 runs ended there and 3 on floor 7, on hard all on floor 4. What does it is the extra damage for more healers than needed (`MORE_CLERICS`, 110 percent). In memory only, normal, 12 runs on the same seeds: with 50 in place of 110 she wins 4 of 12, with 0 all 12. A number of her own between the two, perhaps about 30, might bring her to where the others are; that is a guess, not measured. Nothing is changed: the two new classes are tuned with #174.
- **Beginners** (they walk and hold the attack) through the two free floors, 12 runs each: Warrior 12 on normal and 12 on hard, Rogue 12 and 11.
- **Every quest can be finished by one player:** a Warrior with two healers freed all fifty, opened all three doors and did 103 of 104 steps of the King's Staff in 8 of 8 runs (`--safe --quests fifty,doors,staff --seek`, where nobody can lose), median 107 minutes. The bots know which keys fit.
- **Not measured:** no healer, one, three or four; hard below the King; practised bots; the quests without `--safe`. Bots see no card and have no thumbs: whether the first minute is clear, only people can tell.

## One player with healers below the King (2027-01-02, #162)

`npx tsx tools/playtest/below.ts --parties parties.json --sizes 3 --party wcc,ccc,rcc,bcc,dcc --healers --runs 8 --first 150001`. One casual bot and the two healers of the computer, as the app is played; up to four tries a floor. The aim is the one of a team: about 1 in 8 at the first try, about half in the end.

| Player | Before: first try, in the end | Now, seeds not looked at before | Now, the seeds of the choice, in the end |
| --- | --- | --- | --- |
| Warrior | 12 and 15 of 16 | 0 and 5 of 8 | 17 of 24 |
| Cleric | 5 and 13 of 16 | 0 and 4 of 8 | 10 of 24 |
| Ranger | 11 and 16 of 16 | 0 and 2 of 8 | 12 of 24 |
| Battlemage | 8 and 16 of 16 | 4 and 7 of 8 | 14 of 24 |
| Rogue | 5 and 11 of 16 | 0 and 5 of 8 | 13 of 24 |
| All | 41 and 71 of 80 | 4 and 23 of 40 | 66 of 120 |

- **Seeds:** before: 130001 to 130016. The numbers were chosen on those and 140001 to 140008, and looked at on 150001 to 150008. Eight parties say little about one class: the Ranger came out low and the Battlemage high there, and both near half on the 24 others. A first choice (350, 260, 250, 235, 255 in the hall) let 1 Warrior and 2 Clerics of 8 through on fresh seeds.
- **What changed:** more damage below the King for one person with the computer's two healers, by class (`MORE_CLERICS_BELOW`, `../specs/enemies.md`). Nothing for teams or for floors 1 to 10.
- **Where they lose:** the Warrior, the Ranger and the Battlemage nearly all get to the hall (67 of 72 on the seeds of the choice) and lose there. Of the Clerics and the Rogues about half (22 of 48) never get there, so the hall is kinder to them.
- **The healers keep apart in the hall**, and go into a patch only for whoever needs them in it. In four fights of a minute, with heroes who cannot be hurt, the two stood within 100 units of each other less than a tenth of the time (before: 64 percent).
- **Practised bots** win the hall at the first try in 92 of 93 fights. Floors 11 and 12 were not measured with them.
- **Nobody stands still for ever any more:** 0 of 513 tries on floors 11 and 12 (before: 6 of 154 of a Cleric or a Ranger). A Bogbelly stood and threw past the edge of a corner that stopped the bot's bolts; now it walks on.
- **Not measured:** one, three or four healers, normal difficulty; teams of players again with the Bogbellies that walk on.

## The Old Foundry and the Casting Hall (2027-01-02, #164)

`npx tsx tools/playtest/below.ts --parties parties.json --sizes 4,6 --runs 16 --first 130001 --profiles casual,practised`; for the app `--sizes 3 --party wcc,ccc,rcc --healers`. Parties of bots that have beaten the King, with all their gear legendary, go on through floors 11 and 12 into the hall. Where all are down they try that floor again, four times at most, as the lead can let them. The owner asked for "very hard"; the aim taken from that: few get through at the first try, and about half in the end.

| Party, casual | All three at the first try | In the end | Floor 11, 12, hall at the first try, of those who came there | Minutes of those who won, at the first try and with tries again |
| --- | --- | --- | --- | --- |
| 4 heroes | 2 of 16 | 10 of 16 | 5 of 16, 6 of 13, 8 of 10 | 28, 38 |
| 6 heroes | 2 of 16 | 7 of 16 | 8 of 16, 3 of 12, 3 of 11 | 28, 40 |
| 10 heroes, nearly these numbers | 2 of 16 | 9 of 16 | 5 of 16, 7 of 12, 6 of 10 | 27, 37 |
| Warrior and two healers of the computer (app), before #162 | 12 of 16 | 15 of 16 | | 31, 31 |
| Cleric and two healers, before #162 | 5 of 16 | 13 of 16 | | 38, 51 |
| Ranger and two healers, before #162 | 11 of 16 | 16 of 16 | | 30, 31 |

- **Practised bots win all of it at the first try:** 16 of 16 with four and with six heroes. As above: no numbers give both.
- **Seeds:** 130001 to 130016, not used for choosing the numbers. Ten heroes were measured on 120001 to 120016, which were, with damage 240 on floor 11 in place of 235 and a hall 6 percent softer.
- **What changed:** with the first guess (damage 270 and 290, elites as on floor 9) nobody got through at the first try, and of 47 parties 3 in the end. Now damage is 235 and 245 percent, `ELITE_POWER` 310 and `ELITE_PACK_POWER` 155. It is steep: with 255 on floor 12 three of nine parties of six got through it in the end, with 245 eight of nine.
- **The hall is harder than before** (`../specs/foundry.md`). Whoever comes through the Foundry has two boons more and gold for lamp oil.
- **Time:** 28 minutes of play, 38 to 40 with tries again, and about 3 more for the camps. People are slower than bots, so the offer says "About 50 minutes" and asks for 75 left in the session.

**Open for tuning after people have played it:**

- Four heroes find the hall easy (8 of 10).
- Not measured: 1, 2, 3, 5, 7, 8 and 9 players, a hero alone, ten heroes with the final numbers, the Battlemage and the Rogue in a team, normal difficulty, and the rules of the hall (`bosses.ts --floor 13`) with its new numbers.

## Battlemage and Rogue (2027-01-01, #168)

Casual bots, whole runs, settings as in the pass below: `npx tsx tools/playtest/runs.ts --damage --shop --loot 40 --brief --profiles casual --runs 32 --first 90001 --sizes 3 --party wcb,wcd`. One letter for each hero: `b` Battlemage, `d` Rogue. The fiends and the three old classes are as before. **32 runs for each party, on the seeds that the values were chosen with,** where the spec asks for 96: each percentage may be 15 to 20 points off.

| Heroes | Party | Won | Falls of one hero in a run |
| --- | --- | --- | --- |
| 3 | `wcr`, to compare | 15 of 32 | Ranger 2.3 |
| 3 | `wcb` | 20 of 32 | Battlemage 3.2 |
| 3 | `wcd` | 10 of 32 | Rogue 2.5 |
| 6 | `wcbwcd` | 19 of 32 | Battlemage 8.8, Rogue 13.8 |
| 6 | `wcrwcd` | 12 of 32 | Ranger 7.8, Rogue 10.8 |

The aim is 40 to 60 percent, at most 10 points from the same size with Rangers, and at most 1.5 times the Ranger's falls.

- **The Rogue's parties win too seldom:** 31 percent with three heroes, 38 percent with a Ranger beside her. She herself falls little more than a Ranger; the party is too slow against the swarms of floors 7 to 9.
- **The Battlemage's party of three wins a little too often:** 63 percent. With his Pillar at 32 in place of 29 it was 41 of 64, and `wcrwcb` won 20 of 32.
- **Not measured with these values:** `wcrwcb`, ten heroes of five classes, one player with two healers of the computer, which is how the app is played, and a second series of seeds.

One hero alone, practised, 40 fights each (`npx tsx tools/playtest/bosses.ts --floor 3 --parties b,d --runs 40 --damage`), aim 1 to 15 won:

| Won | Old Clapper | Mother Morel | The Hoarfrost Hog |
| --- | --- | --- | --- |
| Battlemage | 6 | 8 | 4 |
| Rogue | 14 | 15 | 13 |

With nearly these values both beat the Lantern King alone in 20 of 20 fights, as the other classes do.

### What made the difference

| Rogue, three heroes, 32 runs each | Won | Her falls |
| --- | --- | --- |
| The spec's values, the bot runs ahead | 2 | 23.9 |
| The bot lets the Warrior begin | 6 | 7.5 |
| 125 health in place of 95 | 5 | 5.9 |
| The bot strikes from the end of her reach and leads whoever is after her round behind the Warrior | 9 | 3.5 |
| Cuts for 17 in place of 14, Trip every 360 ticks in place of 480 | 16, then 13 on seeds 95001 on | 4.1, 4.4 |
| 140 health, cuts for 18, Soot again after 900 ticks in place of 1200 | 10 | 2.5 |

How she is played matters more than her numbers. A person who runs ahead of the Warrior will fall as often as the first bot did.

## Stronger fiends (2026-12-31, #167 and #161)

The healer, the rewards (#166) and the new abilities (#167) had made it far too easy. The owner: "the enemies need to be much stronger", everybody takes damage at every choice, "a realistic chance to fail", elite packs "should be able to take out a few players", and one hero alone before a boss: "it will be just really hard. no artificial gate please". The aim: casual bots win 40 to 60 percent of whole runs with 3 to 10 heroes. The numbers are in `../specs/enemies.md`, `run.md` and `foundry.md`.

### Whole runs won, relaxed, without divine intervention

| Heroes | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Casual, before | 29 of 32 | 31 of 32 | | 29 of 32 | | | | 26 of 32 |
| Casual, now | 71 of 144 | 72 of 144 | 54 of 96 | 100 of 192 | 46 of 96 | 54 of 96 | 51 of 96 | 107 of 192 |
| Percent now | 49 | 50 | 56 | 52 | 48 | 56 | 53 | 56 |
| Practised, before | 32 of 32 | 32 of 32 | | 32 of 32 | | | | 32 of 32 |
| Practised, now | 24 of 24 | 24 of 24 | | 24 of 24 | | | | 24 of 24 |
| Beginners through floor 3, before | 32 of 32 | 28 of 32 | | 30 of 32 | | | | 31 of 32 |
| Beginners through floor 3, now | 106 of 112 | 98 of 112 | | 107 of 112 | | | | 107 of 112 |

- Seeds: before 70001 on, now 90001, 95001 and 97001 on, none of them used for tuning, on GitHub's runners with `set` (runs 53016501891, 53016526185, 53024472780, 53027133663; practised 53024483623, beginners 53016513822 and 53024494360). `set` played the code before this change; for parties with a Cleric for every three it differs only in roundings of boss damage. The numbers moved a little between these series: the Hog's health (7100, then 6750) and six heroes' elite packs. Nine heroes had won 64 of 96 and got a stronger `PACK_POWER`; only the runs since then are in the table.
- Single series spread from 41 to 68 percent, so a size may lie some points off.
- **Practised bots still never lose,** not even on normal difficulty (16 of 16 at 3, 4, 6 and 10, with nearly these numbers). They see 9 of 10 warnings and dodge. Only at 3 times the damage of before did they fail: 8 of 16 with three heroes, 16 of 16 with six, 14 of 16 with ten. With 1.7 times casual parties already won 1, 2, 1 and 4 of 24. **So no numbers give both,** and those for casual players were kept. Whether real practised teams are as good as these bots, only people can tell.
- **Divine intervention,** 48 runs each: 20, 27, 32 and 32 won with 3, 4, 6 and 10 heroes.
- Teams that look for the secrets and do the quests: with the floor damage of an early trial (4 to 9 at 1.2 times) 9 of 16 with three heroes and 13 of 16 with six, before 16 and 16. Not measured again with the final numbers.

### Heroes felled by one elite pack, casual

| Heroes | 3 | 4 | 6 | 10 |
| --- | --- | --- | --- | --- |
| Floors 4 to 6, now | 0.2 | 0.3 | 0.8 | 3.2 |
| Floors 7 to 9, before | 0.09 | 0.37 | 1.10 | 2.78 |
| Floors 7 to 9, now | 0.5 | 0.8 | 1.5 | 4.2 |

Beginners, who only walk and hit, lose 0.4 of six and 2.0 to 2.2 of ten heroes to one on floors 2 and 3, and on floor 4 most of their parties end, as before.

### Clerics

Casual, whole runs, played on one computer with the final code (three healers' runs: a player and two healers of the computer, as in the app):

| Won | before | now |
| --- | --- | --- |
| Three heroes without a Cleric | 0 of 24 | 6 of 16 |
| Six without | 0 of 24 | 2 of 16 |
| Ten without | 1 of 24 | 4 of 16 |
| Warrior and two healers | 16 of 16 | 12 of 16 |
| Cleric and two healers | | 7 of 16 |
| Ranger and two healers | 16 of 16 | 15 of 16 |

- Without a Cleric it is harder than with one, but possible. Practised bots without one won 16 of 16 at 3, 6 and 10 in a trial.
- **More Clerics than needed count against one person with healers of the computer only** (owner, 2026-12-31, after these runs). The healers' rows above are such runs, played again with it on the same seeds: 12, 7 and 15 of 16, before it 12, 7 and 12 (the boss is now made for all three from its first moment, and the runs part from there; the difference is chance as far as 16 runs can tell). No other table here has a party with more than one Cleric for every three heroes, so none of them changes. Teams with more, without the penalty, casual whole runs, seeds 99001 on, GitHub run 53036100732 with `set` (which played the code before all this, where more Clerics never counted): one Warrior and two Clerics repeated over the party won 15, 23 and 35 of 48 with 3, 6 and 10 heroes, Clerics only 3, 2 and 1 of 48. So a team gets no easy run from more Clerics; ten with six of them, at 73 percent, are above the aim of 40 to 60.
- One Cleric among six won 9 of 24, among ten 8 of 24 (with nearly these numbers).
- With two healers beginners got through floor 3 in 72 of 72 runs. All 96 fights with Mother Morel were won, so what ends such runs are the packs. The King's test (one player with two healers wins every time) holds.
- Pairs through floor 4, 24 each: casual all, with every pair of classes. Beginners: Warrior and Cleric 16, Cleric and Ranger 16, Warrior and Ranger 0 (before: 22, 22 and 0). **A beginner pair without a Cleric hardly gets past floor 3,** but further than before, when 20 of 24 ended on floor 1.

### One hero alone

Measured before the review's changes; 20 fights for each class and boss on the same seeds came out the same to the last number after them.

| Practised, won | Warrior | Cleric | Ranger |
| --- | --- | --- | --- |
| Whole runs, before | 8 of 16 | 16 of 16 | 14 of 16 |
| Whole runs, now | 7 of 16 | 6 of 24 | 4 of 16 |
| Old Clapper, before and now | 20 of 20, 4 of 40 | 18 of 20, 5 of 40 | 19 of 20, 13 of 40 |
| Mother Morel | 1 of 20, 2 of 40 | 20 of 20, 1 of 40 | 20 of 20, 6 of 40 |
| The Hoarfrost Hog | 0 of 20, 0 of 40 | 20 of 20, 4 of 40 | 16 of 20, 8 of 40 |
| The Lantern King | 20 of 20, 40 of 40 | 20 of 20, 40 of 40 | 20 of 20, 40 of 40 |

- Single fights are with the boons and gear a floor gives at least; in a whole run a hero has bought and found more, so there the bosses fall more often.
- Casual bots alone: 0 of 48 whole runs; before, the Cleric won 16 of 16.
- **The King is still easy for a practised hero alone.** The test that a lone Warrior played by the simple bot of the tests wins at least one of ten seeds with every puzzle leaves no room: at 1.2 times his damage one of the five puzzles is not won once in 20 fights, at 1.5 times two.
- Of the lone Cleric's 24 runs 2 did not end: she heals as fast as the boss.

### The Casting Hall (#161)

`npx tsx tools/playtest/bosses.ts --floor 13 --damage --parties wcrw,wcrwcr,wcrwcrwcrw --profiles practised,casual --runs 34 --first 601`: 204 fights.

| Heroes | 4 | 6 | 10 | Aim |
| --- | --- | --- | --- | --- |
| Practised, won | 34 of 34 | 34 of 34 | 34 of 34 | 50 to 70% of six |
| Median minutes of those | 9.0 | 8.3 | 8.2 | 8 to 12 |
| Casual, won | 11 of 34 | 3 of 34 | 4 of 34 | 10 to 25% |
| Falls a fight, practised and casual | 0.7, 8.5 | 4.1, 22.1 | 5.9, 50.3 | |

- Every rule of the conductor held in every tick. At least 84 percent of the hall was free of red (aim 45).
- **Everybody had safe ground in reach in 98.95 percent of 33,860 warnings; the aim is 99.5.** Counted is half a second to see it, then walking and, for whoever can pay for it, a dodge; without the dodge 95.5. What is missing is mostly whoever presses against a boss as his ring begins, with nothing left for a dodge. A longer warning for the Hog's ring brought it to 99.4, but slowed his fight on floor 9, and was taken back.
- **Practised bots win all of them.** With 1100 percent damage and full health they still won 35 of 36, while casual ones won 2 of 48 at half of that and 80 percent health. As above: no numbers give both.

### What bots cannot tell

Whether it is fun, whether the elite packs feel fair, how fast people learn to dodge, and whether four bosses at once can be read. Bots do not talk, but they never get lost either. One session with people is needed before this is called balanced.

## With Afternoons Off (2026-12-25, #74)

Casual bots, relaxed, floors 1 to 3, seeds 60001 to 60014, with the quest on this code (local) and without it on `main` at `1409e65` (GitHub, run 51822014906), compared seed by seed:

| Heroes | Median minutes without, with | More minutes, mean (least to most) | Through floor 3 without, with | All three steps done | Minutes against Old Clapper without, with |
| --- | --- | --- | --- | --- | --- |
| 4 | 25.7, 26.0 | 0.3 (-2.1 to 3.4) | 14, 14 of 14 | 13 of 14 | 1.49, 1.49 |
| 6 | 25.7, 26.2 | 0.3 (-1.5 to 3.1) | 14, 14 of 14 | 13 of 14 | 1.42, 1.41 |
| 10 | 25.3, 25.5 | 0.7 (-2.6 to 2.9) | 14, 14 of 14 | 14 of 14 | 1.38, 1.38 |

- Without the quest the same `main` wins 19, 12 and 20 of 32 whole runs with 4, 6 and 10 heroes (seeds 60001 to 60032): 51 of 96, 53 percent, inside the owner's 40 to 60.
- **Whole runs with this quest alone are not measured;** with all four see "With all of the King's Staff" below. That the quest leaves the aim alone is a conclusion, not a number: nobody is lost on floors 1 to 3 with or without it, the favour ends with Old Clapper, and all that goes further down is 20 gold a hero.
- To measure it once this is on `main`: the same seeds and sizes with `--quests afternoons` in `tools/playtest/runs.ts`; the balance workflow has no input for quests yet.
- One and three heroes (seeds 60001 to 60010, downed heroes spared) do all three steps in 10 of 10 runs each. A single careless hero gets no further than Old Clapper, with the quest as without it.

## The bots

| | new | casual | practised |
| --- | --- | --- | --- |
| Stands about (share of seconds) | 20% | 10% | 0% |
| Sees a red warning; reacts after | never | half of them; 0.5 s | 9 in 10; 0.25 s |
| Skills | none | Big Sweep | all three |
| Dodge | no | no | yes |
| Potion at | never | 35 health | 50 health |
| Walks to a downed teammate within | 300 | 500 | 700 |

`new` stands for a colleague who holds Space and walks. These profiles are our own assumptions, not measured people.

**Weaker than people:** no talking, no plan, no kiting, no holding a doorway, no retreat at low health, a potion only at a fixed threshold, no breaking of barrels on purpose.

**Stronger than people:** they know where every pack is and walk the shortest way, never get lost, never misclick, aim exactly, and act with no network delay. So the floor times are a lower bound.

**Different from people:** bots with the same goal stand on each other, so one charge or spore burst hits several. Keeping them 48 units apart (`new+spread`) cuts damage to new parties of 4, 7 and 10 by 27 to 42%, and by under 10% to casual ones. Read the group rows for new players as pessimistic. Eight floors is a small sample: 2/8 against 3/8 is noise, 0/8 against 7/8 is not. Warrior only.

## On GitHub's runners (#103)

Whole runs are measured there and not on somebody's computer: free for this public repository, 16 machines at a time, without secrets.

```
gh workflow run balance.yml --ref main -f runs=32 -f sizes=4,5,6,7,8,9,10
   -f party=wcrwrr -f sizes=6                 one Cleric among six; several parties with commas
   -f profiles=new -f floors=3                beginners on the first three floors
   -f lead=true                               divine intervention
   -f first=101                               other seeds than last time
   -f set='{"FLOOR_DAMAGE":[120,130]}'        other numbers, without a commit
```

The table is in the summary of the workflow run, and with the single runs in its artifact `balance`. All bots take damage at every choice and buy (`--damage --shop --loot 40`). Seeds are `first` to `first + runs - 1` for each size, profile and party.

- **Read the second line first:** "224 of 224 runs finished". A floor ends after 60 minutes of play as "stuck", and every machine stops after 45 minutes by the clock. What is cut off then are mostly long runs, which are the won ones, so the share won comes out too low: use fewer runs.
- With 32 runs a share is known to about 17 points either way, with 96 to 10.
- Settle numbers on some seeds and check them on others: whatever was tuned on its own seeds looks better than it is.
- `bosses.ts`, single fights, still runs on your own computer; that takes minutes.

## Third round: the aim of the issue (2026-12-25, #84)

The owner's aim: casual bots, who take damage at every choice, win 40 to 60 percent of runs at every size from 4 to 10 without divine intervention. **Now in the game** (`../specs/enemies.md`, `run.md`): packs a little weaker on floors 4, 5 and 7 to 9, Mother Morel and the Hoarfrost Hog about 15 and 25 percent stronger, `PACK_POWER` evened out from 5 to 9 heroes, large parties' elite packs a little weaker, a boss that spares a party with too few Clerics more than a pack does, and one Cleric counts for nearly all of them.

### Whole runs won, relaxed

| Heroes | 4 | 5 | 6 | 7 | 8 | 9 | 10 | all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Casual, of 96 | 44 | 54 | 48 | 44 | 50 | 53 | 47 | 340 of 672 |
| Percent | 46 | 56 | 50 | 46 | 52 | 55 | 49 | 51 |
| Of the rest, stuck by a fault of the bots | 6 | 4 | 8 | 5 | 4 | 7 | 4 | 38 |
| Percent of those not stuck | 49 | 59 | 55 | 48 | 54 | 60 | 51 | 54 |
| Casual with divine intervention, of 96 | 54 | 52 | 50 | 45 | 59 | 54 | 58 | 372 of 672 |
| Practised, of 24 | 22 | 23 | 24 | 22 | 23 | 23 | 24 | 161 of 168 |

- Seeds 20001 on, for seven heroes 30001 on (practised: 20001 on for all): none was used for tuning, but seven heroes had won 57 of 96 with 248 percent and were measured again with today's 253. 96 runs are good for about 10 points either way, so a size at 46 or 56 may lie a little outside of the aim.
- **How it was measured:** on GitHub's runners with `set`, which played the code before this change with the new numbers. Two small differences to what is in the game: boss damage as percent (24.15 in place of 24, 17.5 in place of 17 and so on), and practised bots with seven heroes at 248 percent. With one Cleric for every three heroes the new curve for Clerics changes nothing.
- **Stuck** was a fault of the test bots: a Cleric or Ranger behind a wall from the stairs waited for ever for a Warrior who already stood on them (since the change for #99). Fixed in `tools/playtest/bots.ts`. These 38 runs were **not** played again: had all of them been won, five heroes would be at 60 percent and nine at 62. Twelve such runs from the tuning, played again with the fixed bots, all ended, 8 won and 4 lost. Older tables have such runs too.
- **Practised bots never lose:** 7 of 168 were stuck, none was wiped. For players who dodge and read the warnings there is still no real chance to fail on relaxed.

### Divine intervention

The lead helps when half of the party is down before a boss. On the same seeds the share won goes **from 51 to 55 percent**, 1.1 times a run, and the wipes at bosses **from 54 to 18**. So it does what it is for, but most wipes (240 of 294) are at packs, where it cannot help, and some of the parties saved are wiped by a later pack. Before this round fewer than one wipe in ten was at a boss, now nearly one in five. Stronger bosses still (30, 50 and 45 percent more for the last three) left only 25 to 44 percent of runs won.

### Heroes felled by one elite pack

"Before" is today's game with the numbers for packs of before #84 (commit `6a781a1`), 24 casual and 32 careless runs a size. Careless are the `new` bots, who hold Space, walk and do nothing else; they seldom get past floor 5. Their "now" is 64 runs a size, with ten heroes at 275 percent in place of 280.

| | 4 before | 4 now | 6 before | 6 now | 10 before | 10 now |
| --- | --- | --- | --- | --- | --- | --- |
| Careless, floor 1 | 0.43 | 0.15 | 0.78 | 0.52 | 0.75 | 0.52 |
| Careless, floors 2 and 3 | 0.73 | 0.19 | 2.07 | 0.60 | 4.67 | 2.84 |
| Careless, floors 4 to 6 | 1.50 | 1.93 | 1.60 | 3.21 | 2.27 | 7.31 |
| Casual, floor 1 | 0.01 | 0 | 0.01 | 0.01 | 0.10 | 0.03 |
| Casual, floors 2 and 3 | 0.03 | 0 | 0.11 | 0.01 | 0.08 | 0.17 |
| Casual, floors 4 to 6 | 0.06 | 0.33 | 0.13 | 0.80 | 0.21 | 2.61 |
| Casual, floors 7 to 9 | 0.08 | 0.61 | 0.14 | 1.43 | 0.44 | 3.70 |
| Ordinary pack, casual, floors 7 to 9 | 0.07 | 0.04 | 0.18 | 0.09 | 0.31 | 0.24 |

| Runs, casual, in which an elite pack felled ... and the party went on | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| two or more, percent | 66 | 84 | 95 | 92 | 93 | 98 | 96 |
| three or more, percent | 44 | 64 | 89 | 88 | 88 | 95 | 93 |
| two or more, before | 12 | | 37 | | | | 79 |

- **From floor 4 on elite packs are the danger the owner asked for:** one that a careless party walks into fells two of four, three of six and seven of ten. In a typical casual run at least one fells two or three heroes; with four heroes that is so in two runs of three.
- **On floors 1 to 3 they are not,** less than before #84: those floors are the ramp for beginners. Only a careless party of ten loses a few there.
- **An ordinary pack fells fewer than an elite one** at every size and on every floor, from floor 4 on at most a fifth as many. For casual bots all ordinary packs of a floor together fell fewer than its elite packs from floor 4 on. For careless ones they add up to more with four and six heroes (5.9 against 4.6 and 17.6 against 11.4 a floor on floors 4 to 6), because there are six times as many; before #84 that was 12.5 against 4.5 and 19.5 against 4.0.

### Clerics

Played on one computer with the code as it is now, seeds 20001 on:

| Won | none | one | all wanted |
| --- | --- | --- | --- |
| 6 heroes, of 48 (all: of 96) | 17 (35%) | 21 (44%) | 48 (50%) |
| 10 heroes, of 32 (all: of 96) | 15 (47%) | 16 (50%) | 47 (49%) |

So in casual parties of six fewer Clerics are harder, but possible; with ten it makes no difference that so few runs could show (all wanted, on the same 32 seeds: 14). The curve and the shares were changed after a first look at these same seeds, so this table is not confirmed on new ones. **Open: beginner pairs without a Cleric do better than those with one** (the trial below: 25 of 48 through floor 4 against 10 of 48).

On the way, with the curve before (the root) and a boss at 39 percent without Clerics, six heroes won 20 of 40 without and 25 of 40 with one: fewer Clerics were easier. With the bosses at the damage they have now and no extra mercy from them, six without a Cleric had won 1 of 32 (King 25 and Hog 30 percent up then).

### Beginners and the trial of two

| `new` bots | 1 | 2 | 4 | 6 | 10 |
| --- | --- | --- | --- | --- | --- |
| Through floor 1, of 48 | 48 | 48 | 46 | 47 | 48 |
| Through floor 3, of 64 | | | 58 | 59 | 56 |

(Floor 3: seeds 9001 on, ten heroes at 275 percent in place of 280.) Further down it looks much worse for beginners, with numbers close to those in the game (run 51796632122): 54 of 64 parties of four were wiped on floor 4, and no beginner party of 4, 6 or 10 won a run (0 of 192). Of the beginner pairs of a Cleric and a Ranger, 6 of 24 were wiped on floor 1 already.

| Two heroes through floor 4, of 24 | Warrior, Cleric | Warrior, Ranger | Cleric, Ranger | two Warriors |
| --- | --- | --- | --- | --- |
| casual | 24 | 24 | 24 | 24 |
| new | 7 | 11 | 3 | 14 |

Casual pairs without a Cleric now all beat Old Clapper; after the first round 4 and 6 of 24 were wiped by floor 4. A pair of beginners plays 38 to 43 minutes in the median, of the 60 of the trial.

### A last player who is connected but idle

Solved since by #108: after a warning a bot plays that hero (`docs/03-system-design.md`, "When the last one standing does nothing"). As it was found:

Looked into, not changed. A wipe needs everybody down, and a hero who stands where no fiend sees him is never attacked, so the run waits for as long as he is connected. A lost connection ends that after 30 seconds, and the lead has four ways out (bring to the party, a bot plays, remove, restart from the last boss). Ending the run by itself would need a time without any key on the server, a warning on that player's page and so a new message, and a rule for a player who only waits on purpose: a task of its own, not a number of this one.

## Second round, on GitHub's runners (2026-12-25, #84)

History: the numbers in the game are those of the third round. Aim (the agent's, told to the owner): casual bots win 35 to 55 percent at every size on relaxed without intervention, three in four parties of beginners get through floor 3, going without a Cleric is never easier. Then in the game: floors 1 to 5 did 100, 100, 100, 195, 195 percent damage, packs for 4, 5 and 6 heroes 185, 220, 245, and a party without a Cleric took 52 percent. Measured with this exact combination on seeds it was not tuned on (3001 on; runs 51761395555 to 51761440057 of `balance.yml`):

| New seeds | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Casual, whole runs won of 48, seeds 3001 to 3048 (left out here at first) | 24 | 20 | 22 | 21 | 19 | 13 | 22 |
| The same, seeds 3049 to 3096 | 21 | 21 | 19 | 21 | 20 | 15 | 18 |

| Beginners through floor 3, of 96 | 4 heroes 87 | 6 heroes 81 | 10 heroes 78 |
| --- | --- | --- | --- |

| Won of 48 by Clerics | none | one | all wanted |
| --- | --- | --- | --- |
| 6 heroes (two wanted) | 13 | 28 | 22 |
| 10 heroes (three wanted) | 18 | 22 | 22 |

So 31 to 44 percent with all Clerics in the second half of the seeds, 29 to 47 in both together (nine heroes under the aim), beginners above three in four, and no Cleric never easier than all. **Still open: one Cleric is easier than all wanted** (28 against 22 of 48 with six heroes; the same way on the first seeds), likely because a second Cleric takes the place of somebody who does damage.

| Runs won of 48, seeds 1001 to 1048 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Start of the round (fiends wake on sight) | 10 | 11 | 12 | 14 | 20 | 17 | 21 |
| Nearest to now: floor 3 at 105, ten heroes 295, no Cleric 55 | 26 | 20 | 10 | 27 | 18 | 19 | 20 |

With that nearest set: ten heroes without a Cleric won 11 and with one 12; six without won 9 and with one 27 (six with two Clerics only 10, so the noise is large); beginners got through floor 3 in 39, 44 and 31 of 48 with 4, 6 and 10 heroes. Ten heroes at 280, as now, won 29 of 48 with floors 1 to 3 at 120, so they may come out too easy. How far a pack sees (340 to 380 on floors 1 to 3) changed nothing for beginners. Divine intervention changed little: most wipes are on floors without a boss.

## After the review: Clerics, beginners, steady bosses (2026-12-25, #84)

The first round, kept as history; the numbers here are not the ones in the game.

What was measured on the way, with few runs, method as in the next section:

| Whole runs, casual, seeds 101 to 116 | Won | Same numbers as at `5865910`? |
| --- | --- | --- |
| 4, 5, 6 and 8 heroes, `wcr` | 6, 8, 9 and 9 of 16 | yes, but for elite packs that meet 7 of the 8 |
| 7, 9 and 10 heroes, `wcr` | 13, 11 and 7 of 16 | no: before the even steps, meant to make 7 harder and 10 easier |
| 4 heroes, no Cleric | 4 of 16 | yes |
| 10 heroes, no Cleric | 10 of 16 | no: before the even steps |
| 6 heroes, one Cleric | 10 of 16 | yes (15 of 16 with the share in a straight line, 73% in place of 84%) |
| 10 heroes, one Cleric | 10 of 16 | no: before the even steps (15 of 16 with 63% in place of 77%) |

Sixteen runs are good for about 25 points either way.

**So "41 to 60 percent" in the next section holds only for the parties measured there:** a Cleric for about every three heroes, or none among six. With one Cleric among six, a review found 3 of 16 won on `6e3f30f`; that was the reason for this change.

**Beginners ("new" bots) on floors 1 to 3**, relaxed, seeds 1 to 12, wiped on floor 1 / 2 / 3:

| Heroes | 4 | 6 | 10 |
| --- | --- | --- | --- |
| `6a781a1`, before #84 | 1 / 7 / 0 | 0 / 9 / 0 | 0 / 7 / 3 |
| `6e3f30f` | 1 / 10 / 1 | 1 / 11 / 0 | 0 / 12 / 0 |
| now | 1 / 2 / 0 | 1 / 0 / 1 | 0 / 1 / 3 |

On **normal** difficulty (seeds 1 to 12; ten heroes before the even steps) all 36 beginner parties were wiped by floor 3, 19 of them on floor 1, and no casual one of 36.

## A real chance to fail (2026-12-25, #84)

Measured on `6e3f30f` and just before it; "now" below means that commit, not the game as it is today. The owner's aim: 4 to 10 casual heroes win 40 to 60 percent of whole runs without divine intervention, and elite packs are dangerous on their own. Changed: health and damage of elite packs, damage of the first three bosses, less damage for a party without a Cleric, less for two heroes, less poison (`../specs/enemies.md`, `run.md`, `ailments.md`). Ordinary packs of three and more, the King and the merchant are as before.

**Method.** Relaxed, all secrets counted as found, shrines off, all five effects on. The bots now take the boon that hurts most in every camp, buy damage from the merchant when they can pay, and break 40% of the barrels they see. Seeds start at 1. "Before" is commit `6a781a1` with the same bots.

```
npx tsx tools/playtest/runs.ts --damage --shop --loot 40 --jobs 4 --brief --runs 32 --sizes 4,5,6,7,8,9,10
   ... --sizes 6 --party wr                                     no Cleric
   ... --lead                                                   divine intervention
   ... --profiles practised
   ... --runs 24 --sizes 2 --party wc,wr,cr,ww --profiles casual,new --floors 4      the trial
   ... --runs 24 --sizes 1,2,4,6,10 --profiles new --floors 1                        the first floor
npx tsx tools/playtest/bosses.ts --floor 10 --parties wcrw,wcrwcr,wcrwcrwcrw --profiles casual --runs 40 --damage [--lead]
```

One whole run takes about 70 s of one core.

### Whole runs won, casual

| Heroes | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 6 without a Cleric |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Before | 12/12 | - | 11/12 | - | - | - | 10/12 | 0/12 |
| Now | 15/32 | 13/32 | 17/32 | 19/32 | 29/48 | 15/32 | 15/32 | 13/32 |
| Percent | 47 | 41 | 53 | 59 | 60 | 47 | 47 | 41 |

**How sure:** 32 runs are good for about 17 points either way, 48 for 14. So each size may well lie outside of 40 to 60, 5, 7 and 8 most easily. More reasons for care:

- **Eight heroes are not settled.** Five settings of the elite packs were tried on the same seeds: health x8 and damage 100% won 28/32, x10 and 112% 26/32, x11 and 116% 29/48, x11 and 119% 19/48, x11 and 125% 11/32. The setting kept is the one nearest to the aim, which flatters it; 29/48 is 60.4%, just above it.
- Nine and ten were also set on these seeds (ten: 25/32, 22/32, then 15/32).
- **4 to 7 and the party without a Cleric were measured one step earlier:** since then only elites on floor 1 and packs that meet three heroes or fewer became weaker. They were not run again.

Runs that were neither won nor lost within the limit of 60 minutes a floor: at most one per row.

### Heroes felled by one elite pack, casual

| Floors | 4 before | 4 now | 6 before | 6 now | 8 now | 10 before | 10 now |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | 0.01 | 0 | 0 | 0.02 | 0 | 0.01 |
| 2 and 3 | 0 | 0.22 | 0.07 | 0.58 | 0.98 | 0.04 | 2.88 |
| 4 to 6 | 0.01 | 0.41 | 0.07 | 0.84 | 1.57 | 0.05 | 2.95 |
| 7 to 9 | 0.06 | 0.83 | 0.16 | 1.57 | 1.95 | 0.18 | 3.58 |

On floors 7 to 9 an elite pack fells at least one of four heroes 46% of the time, of six 52%, of ten 60%; two or more 18, 31 and 43%. An ordinary pack fells 0.04, 0.1 and 0.2 heroes. From floor 2 on, all ordinary packs of a floor together fell fewer than its elite packs (six heroes, floors 7 to 9: 2.6 against 6.3), except without a Cleric, where it is about even.

**"A few heroes" per pack holds for ten, for six only late, and for four not at all.** Making it so for small parties would take them below 40% of runs won, unless something else is made easier.

### Divine intervention

The lead helps when half of the party is down before a boss, at the earliest 10 s after the last time.

| Won | 4 | 6 | 10 |
| --- | --- | --- | --- |
| King alone, without | 33/40 | 30/40 | 29/40 |
| King alone, with | 37/40 | 34/40 | 36/40 |
| Whole runs, with (24 runs) | 9 | 14 | 13 |
| Interventions a run | 0.6 | 0.8 | 1.1 |

**At the King it lifts the share won by about 10 to 18 points. Over whole runs no lift can be seen** (38, 58 and 54% against 47, 53 and 47% without): 21 of the 36 lost runs ended on a floor without a boss, where the bots' lead does not call. A lift of 10 points would need several hundred runs to show.

### Practised bots

12/12 with 4, 6 and 10 heroes, and hardly anybody falls (at most 0.4 an elite pack). **For players who dodge and read the warnings there is no real chance to fail on relaxed.** Only one difficulty was measured.

### The trial of two and the first floor

Wiped on floors 1 to 4, with the Supper bell, of 24 runs each:

| | Warrior, Cleric | Warrior, Ranger | Cleric, Ranger | two Warriors |
| --- | --- | --- | --- | --- |
| casual before | 0 | 23 | 3 | 24 |
| casual now | 0 | 4 | 0 | 6 |
| new before | 24 | 24 | 24 | 24 |
| new now | 19 | 18 | 20 | 17 |
| new, median minutes before / now | 18 / 39 | 3 / 35 | 10 / 39 | 13 / 31 |

A pair that holds Space and walks still seldom gets past the fourth floor, but now plays for more than half an hour first.

Beginners on floor 1, wiped of 24, before / now: one 0 / 0, two 5 / 0, four 2 / 2, six 0 / 1, ten 0 / 1. Heroes felled by an elite pack there: four 0.19 / 0.26, six 0.40 / 0.54, ten 0.39 / 0.63. (Ten: measured before their elite packs went from 120 to 135% damage.)

### Poison

It landed 0.7 to 0.9 times a minute on each Warrior on floors 4 to 6. With the second throw of each Bogbelly, then every third one, it is 0.4 to 0.5.

### Does one living hero hold up a run for ever?

Six heroes, five down before a boss. A last hero who plays ended every fight on floors 3, 6 and 9, by helping the others up or by falling. One practised Warrior was still fighting the King after 20 minutes. A last hero who stands idle outside of the arena on floors 3, 6 and 9 is never attacked, so nothing ends. A lost connection leaves the run after 30 s, so this needs a player who is connected and away; the lead can bring that hero to the party, remove the player, let a bot play or restart from the last boss.

### A weakness of the boss tests

`packages/sim` tests that six simulated players beat each boss with one seed. With 40 seeds they now beat Old Clapper 38 times, Mother Morel 30 and the Hog 34. The tests pass and were left alone, but a harmless change can turn one red. Better: at least half of some ten seeds.

### What this does not show

Bots know the way, never get lost and never misclick; they do not talk, plan, hold back or retreat, and they stand on each other. The step from "casual" (about 50%) to "practised" (100%) is larger than anything tuned here, so where real colleagues stand between the two decides their share of wins. Only play sessions can tell.

## One hero alone before a boss (2026-12-31, #167)

Without the faster recovery against one hero (owner: "no artificial gate please") and with the abilities, potions and paid dodge of #167. `npx tsx tools/playtest/bosses.ts --floor 3 --parties w,c,r --runs 40` and floors 6 and 9: practised bots, boons and gear of the floor, three potions. Fights won of 40, in brackets those that took longer than half an hour.

| Boss | Secrets | Warrior | Cleric | Ranger |
| --- | --- | --- | --- | --- |
| Old Clapper | all | 40 | 34 (6) | 40 |
| Old Clapper | none | 39 | 33 (7) | 12 |
| Mother Morel | all | 0 | 40 | 34 |
| Mother Morel | none | 0 | 32 (8) | 12 |
| The Hoarfrost Hog | all | 0 | 35 (5) | 16 |
| The Hoarfrost Hog | none | 0 | 30 (10) | 1 |

The Lantern King against a lone Warrior played by the simple bot of the tests, ten seeds with each of the puzzles 1 to 5: 2, 9, 7, 1 and 7 won; before #167 10, 10, 10, 9 and 10. One player with two healers of the computer wins 10 of 10 with every puzzle and every class.

- "Really hard" is not true yet: the Cleric hardly ever loses, she only takes long, and Old Clapper falls to anybody. For the balance pass.
- The Warrior has nothing against Mother Morel and the Hog, who hit all round.

## Bosses that recover (2026-12-24, #82)

Every boss gets health back while it is awake (`../specs/run.md`, "Bosses"); nothing else was changed. All floor secrets counted as found.

**One hero alone** (practised bot, one fight before the boss with the boons and gear of that floor, seeds 1 to 40, 30 minutes at most): nobody wins, and nobody dies either. The boss stays at 99 to 100% of its health (median of the lowest).

```
npx tsx tools/playtest/bosses.ts --floor 3 --parties w,c,r --runs 40
```

| Won | Warrior | Cleric | Ranger |
| --- | --- | --- | --- |
| Old Clapper before (`--heals 0,0`, 24 runs) | 24/24 | 24/24 | 24/24 |
| Old Clapper now | 0/40 | 0/40 | 0/40 |
| Old Clapper now, two boons for damage and a rare weapon (`--lucky`) | 0/40 | 0/40 | 0/40 |
| Mother Morel now | 0/40 | 0/40 | 0/40 |
| The Hoarfrost Hog now | 0/40 | 0/40 | 0/40 |

**Whole runs** (casual bots, `wcr`, seeds 1 to 24; before: the next section):

| Heroes | 4 | 6 | 10 |
| --- | --- | --- | --- |
| Won before, of 24 | 14 | 14 | 17 |
| Won now, of 24 | 12 (50%), 1 stuck | 16 (67%) | 14 (58%) |
| Boss fights, median min: floor 3 / 6 / 9 / King | 1.8 / 2.8 / 4.2 / 4.2 | 1.7 / 2.5 / 3.4 / 3.9 | 1.6 / 2.4 / 3.3 / 5.5 |

- All three are within the aim of 50 to 70 percent. With 24 runs the share won is known to about 20 points either way, so no difference to before is certain. Every fight with one of the first three bosses that ended was won.
- **Not measured: whole runs with 5, 7, 8 and 9.** The balance pass #84 measures every size again.
- **For #84, two stuck runs nobody has explained:** four casual heroes (`wcr`) on floor 4, which has no boss, one of 24 runs; and a practised Warrior and Cleric at Mother Morel, one of 6 (`--sizes 2 --party wc --profiles practised --runs 6`). Bots or game, not looked into.
- Measured before the review of #82, which changed the recovery only for whoever loses a partner, for a King with one hero left, and for the blow that breaks a third off him.

**Two heroes, the size of the free trial.** Whole runs with a Warrior and a Cleric, only 6 each: casual 6/6 won, practised 5/6 (one stuck at Mother Morel, not looked into), about 100 min. The trial lasts 60 minutes, so most of them will not get to the end. Single fights with Old Clapper, 16 each, before and now:

| Won, and median time of those won | Warrior, Cleric | Warrior, Ranger | Cleric, Ranger | Two Warriors | Two Clerics | Two Rangers |
| --- | --- | --- | --- | --- | --- | --- |
| practised, all secrets found, before | 16, 127 s | 16, 118 s | 16, 107 s | 16, 124 s | 16, 142 s | 15, 111 s |
| practised, all secrets found, now | 16, 174 s | 16, 168 s | 16, 146 s | 16, 167 s | 16, 205 s | 14, 148 s |
| casual, all secrets found, before | 16, 118 s | 6, 106 s | 16, 114 s | 2, 113 s | 16, 155 s | 5, 112 s |
| casual, all secrets found, now | 16, 159 s | 2, 137 s | 16, 173 s | 0 | 16, 231 s | 1, 165 s |
| practised, no secret found, before | 16, 310 s | 15, 302 s | 16, 272 s | 16, 296 s | 16, 349 s | 8, 324 s |
| practised, no secret found, now | 16, 425 s | 12, 486 s | 16, 366 s | 16, 405 s | 16, 521 s | 3, 489 s |
| casual, no secret found, before | 16, 290 s | 0 | 16, 302 s | 0 | 16, 372 s | 1, 274 s |
| casual, no secret found, now | 16, 393 s | 0 | 16, 412 s | 0 | 15, 553 s | 1, 369 s |

- **A pair with a Cleric still wins, and fights a third to a half longer.** A casual pair without one mostly lost before and nearly always loses now: worth a look in #84, and a reason to suggest a Cleric in a trial.
- The same holds deeper down (24 fights each, all secrets found): with a Cleric 24 of 24 on floors 6 and 9; a casual Warrior and Ranger 10 of 24 on floor 6 (19 before) and 1 of 24 on floor 9 (11 before).

## Warrior and Ranger without recovery of their own (2026-12-24, #79)

The Warrior and the Ranger no longer get health back by themselves (before: the Warrior 1 a second at rest, the Ranger 3 a second at rest and 1 in a fight); the Cleric still does. Nothing else was changed. Casual bots, relaxed, every pack beaten, all floor secrets counted as found, seeds 1 to 24, 24 runs a cell; before is commit d4c26a9:

```
npx tsx tools/playtest/runs.ts --runs 24 --sizes 7 --party wcr --jobs 4
```

| Heroes | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 6 without a Cleric (`wr`) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Won before, of 24 | 20 | not run | not run | 16 | not run | not run | 18 | 1 |
| Won now, of 24 | 14 | 15 | 14 | 18 | 18 | not run | 17 | 0 |
| Won now | 58% | 63% | 58% | 75% | 75% | | 71% | 0% |
| Stuck before / now | 0 / 0 | / 1 | / 0 | 1 / 0 | / 0 | | 1 / 0 | 0 / 0 |
| Median of the runs won before / now, min | 85 / 85 | / 86 | / 85 | 83 / 82 | / 84 | | 83 / 84 | 82 / none won |

- **With a Cleric the change is small.** Of the three sizes measured both ways, four heroes won 6 fewer, seven 2 more, ten 1 fewer. With 24 runs the share won is known to about 20 points either way, so none of these differences is certain.
- **Sizes 7, 8 and 10 are above the aim of 50 to 70 percent,** ten already was before the change (75%), seven was not (67%); 4, 5 and 6 are within it. Not tuned here: the balance pass #84 does that once for everything.
- **Without a Cleric a party of six hardly ever wins, and hardly ever did:** 0 of 24 now, 1 of 24 before. Now 17 of 24 are wiped on floors 2 and 3, 17 before. The bots drink 57 to 69 potions a run on each of those floors.
- The `Before` of the next section is older: bosses, circles and the way to the last hall have changed since.

## Team sizes 4 to 10 (2026-12-23, #58)

The aim: every size wins 50 to 70% of runs, and about equally. Casual bots, relaxed, every pack beaten, mixed classes, all floor secrets counted as found (bosses as without secrets), 24 runs a size:

```
npx tsx tools/playtest/runs.ts --runs 24 --sizes 10
```

| Heroes | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Won before, of 24 | 15 | 18 | 19 | 20 | 20 | 23 | 23 |
| Won now, of 24 | 15 | 15 | 16 | 17 | 16 | 17 | 15 |
| Median, min | 85 | 84 | 84 | 84 | 83 | 85 | 82 |

- `PACK_POWER` for 5 to 10 heroes is now 240, 260, 265, 270, 290, 280 (was 225, 240, 240, 240, 235, 230).
- With 24 runs the share won is known to about 20 points either way. For ten heroes 270 gave 19 wins, 280 gave 15 and 290 gave 13; above 275 one bot fight with the King (puzzle 2) was also lost at 290.
- Sizes 4 to 9 were measured before the floor secrets took a chamber's barrels and traps; 10 too.
- Runs with secrets missing: next section.

## Bosses with half the extra toughness, circles that no longer add up (2026-12-23)

Two changes, approved by the owner after the section below: a hero where several circles of one boss attack overlap is hurt once, and each missing secret adds half a boss's health, not all of it (`../specs/secrets.md`). Same bots, seeds (1 to 16) and commands as below, commit 106d480. Before in brackets.

| Six heroes | Won | Wiped on floor (runs) | Length of the runs won | Length with `--safe`, all 16 finished |
| --- | --- | --- | --- | --- |
| all found (x1, King x1) | 13/16 (8/16) | 7 (1), 10 (2) | 87 min (88) | 87 min (86) |
| none found (x2.5, King x5.5) | 11/16 (3/16) | 7 (1), 9 (2), 10 (2) | 105 min (119) | 107 min (126) |
| the bots look for them | 11/16 (5/16) | 10 (5) | 90 min (93) | 94 min (95) |

| Boss fight, median min (`--safe`) | Floor 3 | Floor 6 | Floor 9 | King |
| --- | --- | --- | --- | --- |
| all found | 1.5 (1.6) | 2.2 (2.2) | 3.0 (3.0) | 4.3 (4.4) |
| none found | 3.9 (6.2) | 5.3 (9.0) | 7.4 (11.7) | 14.2 (23.5) |
| the bots look for them | 1.6 | 2.3 | 3.0 | 4.2 |

- **Still over 90 minutes unless the secrets are found.** With none found a run is 19 minutes shorter than before, but at 107 still 17 over the goal of 60 to 90. With all counted as found it is 87; bots that fetch all nine need 94, or 90 in the runs won without `--safe`. People are slower than bots. The four fights take 31 minutes with none found (50 before), the King 14 of them.
- **Nobody was wiped on floor 3 any more,** in any of the three cases (9 of 16 with none found before).
- **More runs are won:** 35 of 48 over the three cases, 16 of 48 before. For one case alone 16 runs are too few to compare closely, but 13 of 16 with all found is above the aim of 50 to 70 percent. Nothing else was changed for it.
- The bots that look found the secret on all 144 floors, each in 41 to 46 s (median by kind).

Ten heroes, only 8 runs a case, so the share won says little; without `--safe`:

| Ten heroes | Won | Wiped on floor (runs) | Length of the runs won | Floor 3 / 6 / 9 / King, min |
| --- | --- | --- | --- | --- |
| all found | 6/8 | 10 (2) | 83 min | 1.5 / 2.2 / 3.0 / 5.4 |
| none found | 4/8 | 10 (4) | 102 min | 3.8 / 5.5 / 7.4 / 14.8 |

## Floor secrets and shrines (2026-12-23)

Before the change above: bosses up to 4x, the King up to 10x, and overlapping circles added up.

Casual bots, relaxed, mixed classes, every pack beaten, 16 runs a case (seeds 1 to 16). With 16 runs the share won is known to about 25 points either way. Game numbers unchanged.

```
npx tsx tools/playtest/runs.ts --runs 16 --jobs 2 --sizes 6 --secrets none
```

with `--secrets all|none|seek`, `--shrines on`, `--safe` or `--profiles casual+spread` as named below. `--safe` keeps the last one standing alive, so that every run is seen to its end: use it for length, never for the share won.

**How long is a run when nothing is found?** Six heroes:

| Secrets | Won | Wiped on floor (runs) | Length of the runs won | Length with `--safe` |
| --- | --- | --- | --- | --- |
| all (bosses x1, King x1) | 8/16 | 7 (1), 8 (3), 9 (2), 10 (2) | 88 min | 86 min, 16/16 finished |
| none (bosses x4, King x10) | 3/16 | 3 (9), 6 (1), 9 (1), 10 (2) | 119 min | 126 min, 16/16 finished |
| the bots look for them | 5/16, 1 stuck | 5 (1), 7 (1), 8 (1), 9 (2), 10 (5) | 93 min | 95 min, 15/16 finished, 1 stuck |

| Boss fight, median min (`--safe`) | Floor 3 | Floor 6 | Floor 9 | King |
| --- | --- | --- | --- | --- |
| all found | 1.6 | 2.2 | 3.0 | 4.4 |
| none found | 6.2 | 9.0 | 11.7 | 23.5 |

- **Nothing found costs a party of six about 40 minutes:** 126 instead of 86, where the estimate was 119 against 85. The four fights alone take 50 of the 126 minutes, the King nearly half of that. People are slower than bots.
- **The wipes on floor 3 come from standing on each other.** The boss drops 3 circles (Mother Morel 5) on different heroes; whoever stands on one spot takes them all in one tick, each about 29 health on floor 3 before armour, and the whole party can fall at once (seen in every one of the 7 wipes looked at). Bots stand on one spot, people less so. With bots that keep 48 apart (`casual+spread`) nobody wiped there: none found won 5/16 (floors 7: 1, 8: 3, 10: 6 wiped, 1 stuck), all found 9/16. So the losses on floor 3 are largely a habit of the bots, but few runs are won either way (3 and 5 of 16 are the same within the noise): with bots that keep apart the King beat 6 of the 11 parties that reached him.
- **Finding all nine takes about 9 minutes a run** (95 against 86 min) and brings the bosses back to x1. The 5/16 of the bots that look for them is within the noise of the 8/16 above.

**How often are they found?** Always, where the bots got to look: they know where a secret is and how it works, so this says that every one can be solved, not that people will find it.

| Heroes | Found, of floors reached | Set out for, and solved | Runs with all nine | Median time, walking there included |
| --- | --- | --- | --- | --- |
| 6 | 129/135 | 128/128 | 10 of 16 | wall 43 s, stones 52 s, lamps 49 s, barrels 37 s |
| 1 | 127/134 | 127/127 | 9 of 16 | wall 49 s, stones 54 s, lamps 43 s, barrels 54 s |

The missing ones are floors on which the party was wiped, or got stuck, before it could look. Alone, 8 of 16 runs were won. Whole runs with 10 were not measured; the test `secretBots.test.ts` has 1, 6 and 10 heroes solve all nine on floors without fiends in at least 9 of 10 seeds.

**Shrines on against off**, all secrets counted as found:

| Heroes | Won off | Won on | Median of the runs won, off / on | Shrines taken | Hero time under one |
| --- | --- | --- | --- | --- | --- |
| 1 | 9/16 | 11/16 | 101 / 100 min | 79/136 | 16% |
| 6 | 8/16 | 7/16 | 88 / 84 min | 172/411 | 7% |
| 10 | 14/16 | 13/16 | 82 / 82 min | 328/690 | 8% |

- No difference that 16 runs could show, and within the limits of `../specs/shrines.md` (criterion 9: at most 2 of 10 more runs won, time within 10%). Bots take only what they pass, 42 to 58% of the shrines; people who go looking get more out of them.
- **Ten heroes won 14 of 16 here, six 8 of 16.** The table above has 15/24 and 16/24 for the same settings. This is a small sample, but ten may again be too safe; not changed.

**Before 2026-12-23 `--safe` was not safe:** when every circle of a boss landed on everybody at once, the run ended all the same. Older `--safe` numbers with wiped runs in them have that fault. A floor may now take 60 minutes, not 40.

## Whole runs, meant to be hard (2026-12-22)

The newest numbers, after the owner's wish for a challenge, with heroes at 82 units a second and one kind of fiend more on every floor of a place (`../specs/run.md`). Two Warriors, two Clerics and two Rangers, casual bots, relaxed, every pack beaten; gear and boons go down with the party. 40 runs:

```
npx tsx tools/playtest/runs.ts --runs 40
```

**27 of 40 runs won (68%)**, 12 wiped, 1 stuck; median 85 min of play.

| Floor | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Runs that got there | 40 | 40 | 40 | 40 | 40 | 40 | 40 | 39 | 38 | 36 |
| Wiped here | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 2 | 9 |
| Downs a run | 0.3 | 0.8 | 1.1 | 2.3 | 2.8 | 2.8 | 2.8 | 5.2 | 10.4 | 19.3 |
| Runs with a down, % | 23 | 55 | 55 | 85 | 93 | 78 | 98 | 100 | 100 | 100 |
| Minutes, median | 8.6 | 9.3 | 7.5 | 8.8 | 9.8 | 8.3 | 9.1 | 9.8 | 9.6 | 3.7 |

- With 40 runs the share won is known to about 15 points either way.
- The Clerics fall most on floors 9 and 10 (6.6 and 10.5 of the downs), the Warriors before that.
- **Bots now need time to see that somebody is hurt** (`healReaction`: new 1.5 s, casual 1 s, practised a third of a second). The tables below had Clerics who missed nothing (`casual+alert`).
- **Other sizes, 10 runs each:** 3 heroes (one of each class) won 8, wiped on floors 7 and 9, 0.1 to 2 downs a floor and 4 at the King. 10 heroes won all 10: 0.5 to 7 downs up to floor 8, 16 on floor 9, 41 at the King, but always somebody left to help. Ten are too safe for the aim of 50 to 70 percent; not changed yet.
- The stuck run is one in which the bots did not finish floor 7 within 40 minutes; why has not been looked into.

## With three classes, 36 packs and open stairs (2026-12-22)

Before the fiends got stronger and the heroes slower; newer than everything below. `npx tsx tools/playtest/balance.ts --seeds 1,2,3,4,5,6 --party <letters>`: relaxed, everything cleared before leaving, classes by slot (`wcr`: Warrior, Cleric, Ranger in turn). The bot Cleric stays behind a Warrior and mends whoever is below 65 percent (`new`: 40), the Ranger keeps 90 away and uses Stealth only to get away when badly hurt, without shooting until recovered.

| Party | Bots | Floors cleared | Median | Lost per minute W / C / R | Healed per minute | Downs a run | Potions a hero |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 Warrior | casual | 6/6 | 434 s | 34 / 0 / 0 | 0 | 0 | 1.2 |
| 2 | casual | 6/6 | 425 s | 63 / 6 / 0 | 41 | 0 | 0 |
| 3 | casual | 6/6 | 418 s | 88 / 6 / 5 | 65 | 0 | 0 |
| 4 | casual | 6/6 | 344 s | 141 / 7 / 9 | 93 | 0 | 0.1 |
| 5 | casual | 6/6 | 362 s | 168 / 9 / 5 | 124 | 0 | 0.1 |
| **6 (2+2+2)** | casual | 6/6 | 364 s | 207 / 7 / 5 | 166 | 0 | 0 |
| 7 | casual | 6/6 | 304 s | 278 / 7 / 6 | 217 | 0 | 0 |
| 8 | casual | 6/6 | 319 s | 296 / 10 / 7 | 240 | 0 | 0 |
| 9 | casual | 6/6 | 348 s | 316 / 22 / 16 | 271 | 0 | 0 |
| 10 | casual | 6/6 | 292 s | 404 / 15 / 14 | 318 | 0 | 0.1 |
| **6 (2+2+2)** | new | 6/6 | 416 s | 428 / 20 / 10 | 325 | 0.3 | 1.5 |
| 10 | new | 6/6 | 350 s | 777 / 25 / 26 | 549 | 1.7 | 1.7 |
| 6, no healer (`wwr`) | casual | 6/6 | 280 s | 271 / 0 / 10 | 0 | 0.7 | 2.3 |
| 6, no healer (`wwr`) | new | 6/6 | 364 s | 497 / 0 / 56 | 0 | 13 | 7.3 |
| 6 Warriors | new | 5/6, 1 wiped | 339 s | 708 / 0 / 0 | 0 | 11.7 | 8.1 |
| 6 Rangers | casual | 5/6, 1 bots stuck | 358 s | 0 / 0 / 102 | 0 | 0.5 | 0.2 |
| 6 Clerics | new | 5/6, 1 timeout | 492 s | 0 / 394 / 0 | 142 | 0.7 | 2.3 |
| 1 Warrior / Cleric / Ranger | new | 6/6 each | 532 / 913 / 755 s | 73 / 62 / 54 | 0 to 2 | 0 | 10 / 0 / 1 |
| 2 Warriors | new | 5/6, 1 wiped | 437 s | 174 / 0 / 0 | 0 | 0.8 | |
| 6 (2+2+2), normal difficulty | casual | 6/6 | 342 s | 379 / 21 / 20 | 335 | 0.3 | 0.3 |
| 6 (2+2+2), straight to the stairs | casual | 6/6 | 78 s | 321 / 15 / 10 | 257 | 0 | 0 |

- **The Warriors need the Cleric.** With one, about three quarters of what the party loses comes back as healing. Without, beginners go down 13 times a floor instead of 0.3 times.
- **With attentive healers nobody goes down.** Bots heal at once and never forget. People will not, so the numbers stop here until they have played.
- **Fewer healers make it faster**, as a Cleric deals less damage: safety is paid in time.
- In the stuck Ranger run the bots wavered between a downed friend and the way on; the game was not at fault. The Cleric timeout has not been looked into.

## Before: normal difficulty

Measured when this was the only difficulty; `--difficulty normal` selects it now.

Route: beat every pack, then take the exit. A run ends at the exit, at a party wipe, or after 10 minutes.

| Bots | Heroes | Cleared | Floor time, median | Damage per hero per minute | Mudling / Puffcap / Boulderback / trap | Downs per run | Revives per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| new | 1 | 0/8 | wiped at 29 s | 215 | 42 / 15 / 43 / 0 | 1 | 0 |
| new | 2 | 0/8 | wiped at 46 s | 184 | 39 / 27 / 33 / 1 | 4.4 | 2.4 |
| new | 4 | 2/8 | 73 s | 160 | 17 / 30 / 52 / 1 | 7.3 | 4.3 |
| new | 7 | 2/8 | 107 s | 143 | 9 / 30 / 59 / 3 | 21.5 | 16.3 |
| new | 10 | 5/8 | 100 s | 161 | 6 / 33 / 59 / 2 | 42.3 | 38.3 |
| casual | 1 | 5/8 | 125 s | 121 | 28 / 21 / 49 / 2 | 0.4 | 0 |
| casual | 2 | 8/8 | 98 s | 77 | 29 / 21 / 49 / 1 | 0 | 0 |
| casual | 4 | 8/8 | 88 s | 83 | 9 / 25 / 61 / 6 | 0.4 | 0.4 |
| casual | 7 | 8/8 | 82 s | 91 | 8 / 23 / 60 / 9 | 1.1 | 1.0 |
| casual | 10 | 8/8 | 80 s | 85 | 6 / 28 / 64 / 1 | 1.9 | 1.9 |
| practised | 1 | 8/8 | 127 s | 16 | 30 / 18 / 45 / 7 | 0 | 0 |
| practised | 2 | 8/8 | 92 s | 20 | 10 / 17 / 45 / 29 | 0 | 0 |
| practised | 4 | 8/8 | 88 s | 18 | 8 / 10 / 48 / 34 | 0 | 0 |
| practised | 7 | 8/8 | 89 s | 15 | 8 / 25 / 40 / 27 | 0 | 0 |
| practised | 10 | 8/8 | 87 s | 23 | 7 / 24 / 47 / 22 | 0 | 0 |

A hero has 100 health and gets none back between fights except by potion, Pep Talk (since replaced by Taunt, which heals nobody), a revive or a new floor.

## Findings

1. **New players alone or in pairs do not finish a floor** (0 of 16). A lone one reaches 2.5 of 14 packs. Even on the shortest way to the exit (`--route rush`), 2 of 8 lone and 4 of 8 pairs get there. The brief calls 1 to 3 players the common case.
2. **The gap between habits is very large.** At four heroes, `practised` takes 18 damage a minute, `casual` 83, `new` 160. One set of numbers cannot serve both ends. The brief's "relaxed by default" difficulty does not exist yet.
3. **The potion key matters most.** Adding one habit to `new` at 2 and 4 heroes: potion 4/8 and 6/8 cleared, sidestepping half of the warnings 0/8 and 3/8, Big Sweep 0/8 and 2/8.
4. **Boulderback is the largest source of damage** (33 to 64% for new and casual), and still 44 to 55% when bots keep apart. Traps hardly matter to anyone who is taking damage elsewhere.
5. **Revive is common only in big new parties** (16 to 38 per floor at 7 and 10), where it keeps the party alive. Casual parties see one or two, practised ones none. A lone hero has no second chance at all.
6. **Party size scales evenly for casual bots:** damage 77 to 91 and floor time 98 to 80 s from 2 to 10 heroes. Ten solo heroes spread over the floor (`--split 1`) clear in 48 s with 8/8, so splitting up is faster and, for casual bots, not punished.
7. **Fights are short.** A stretch with a fiend alive lasts 4 to 9 s in the median at every party size. Whether that is readable is a question for people.
8. **A floor is short, and most of it is optional.** A full clear takes bots 80 to 130 s; going for the exit takes 17 to 30 s and meets about 4 of 14 packs. Nine floors in a 30 to 45 minute run leave about 3 minutes each. People will be slower than bots, by an unknown factor.

## What was tried

In memory only, on top of normal; game code was unchanged then, and the `rest` and `relaxed` variants have since been replaced by the game's own difficulty. Cleared floors out of 8.

| Change | Bots | 1 | 2 | 4 | 7 | 10 |
| --- | --- | --- | --- | --- | --- | --- |
| none | new | 0 | 0 | 2 | 2 | 5 |
| enemy damage two thirds (`softhits`) | new | 0 | 0 | 4 | 6 | 7 |
| smaller packs for 1 and 2 heroes (`smallpacks`, rows 4 to 10 unchanged) | new | 0 | 0 | 1 | 3 | 5 |
| 5 health a second with no enemy within 400 (`rest`) | new | 0 | 3 | 6 | 7 | 6 |
| half damage and rest (`relaxed`) | new | 2 | 7 | 7 | 8 | 8 |
| softhits and potion at 35 | new+potion | 0 | 8 | 7 | | |
| rest and potion at 35 | new+potion | 0 | 4 | 7 | | |
| **relaxed and potion at 35** | new+potion | **7** | **8** | **8** | **8** | **8** |
| relaxed | casual | 8 | 8 | 8 | 8 | 8 |
| relaxed | practised | 8 | 8 | 8 | 8 | 8 |
| 30% more Mudlings and Boulderbacks or Puffcaps and one extra from 4 heroes (`morebig`) | new | | | 0 | 0 | 3 |
| the same | casual, practised | | | 8 | 8 | 8 |

## After: relaxed is the default

Changes 1 to 3 below are in `packages/sim`. Same command and seeds, measured on 2026-12-22 on the working tree.

| Bots | Heroes | Cleared | Floor time, median | Damage per hero per minute | Potions per hero | Downs per run |
| --- | --- | --- | --- | --- | --- | --- |
| new | 1 | 7/8 | 163 s | 123 | 2.5 | 0.1 |
| new | 2 | 8/8 | 125 s | 91 | 1.2 | 0.1 |
| new | 4 | 8/8 | 105 s | 89 | 1 | 0.3 |
| new | 7 | 8/8 | 90 s | 99 | 1 | 0.3 |
| new | 10 | 8/8 | 94 s | 103 | 1.1 | 0.8 |
| casual | 1 | 8/8 | 125 s | 59 | 0.3 | 0 |
| casual | 2 | 8/8 | 98 s | 39 | 0 | 0 |
| casual | 4 | 8/8 | 85 s | 47 | 0 | 0 |
| casual | 7 | 8/8 | 74 s | 48 | 0.1 | 0 |
| casual | 10 | 8/8 | 79 s | 48 | 0.1 | 0 |
| practised | 1 | 8/8 | 126 s | 11 | 0 | 0 |
| practised | 2 | 8/8 | 95 s | 13 | 0 | 0 |
| practised | 4 | 8/8 | 89 s | 9 | 0 | 0 |
| practised | 7 | 8/8 | 84 s | 10 | 0 | 0 |
| practised | 10 | 8/8 | 84 s | 13 | 0 | 0 |

As the trial runs predicted: new bots clear 39 of 40 floors (before: 9 of 40). Casual and practised parties are rarely in danger, which is what `normal` is for.

## Recommended changes

For the designer to decide; in this order.

1. **Add a relaxed difficulty and make it the default**, as the brief says. Enemy damage halved: Mudling 6 to 3, Puffcap 10 to 5, Boulderback 18 to 9. Keep today's numbers as "normal".
2. **Health comes back between fights** in relaxed: 5 a second while no enemy is within 400.
3. **The potion drinks itself** at 35 health in relaxed (the key still works). Together with changes 1 and 2 this takes new bots from 0/8 to 7/8 alone and 8/8 in pairs. Casual bots then take about 50 damage a minute and practised ones about 12, so offer "normal" to teams who want a risk.
4. **Do not raise pack sizes for big parties yet.** It stops new players and barely touches practised ones. If experienced groups find it too easy, change damage or enemy behaviour through the difficulty setting instead.
5. **Do not start with smaller solo packs.** It did not help; health did.
6. **Watch the Boulderback charge in the first human test.** If people are hit by it as often as bots, try 18 to 14 on normal (not measured).
7. **Before M2, decide what side packs are for.** Today a party can skip about two thirds of a floor. Either make them worth visiting or make the exit ask for more than its two guard packs.

Revive numbers (3 s, 40 health, 2 s safe) can stay: nothing here argues for a change. A single self-revive for a lone hero is worth a design thought; it was not measured.

## What to check with people

- Do people who do not play games press Q? Do they step out of the red shapes?
- How long does a floor take them, and do they find the exit?
- Is a 4 to 9 s fight readable with 10 heroes on screen?

## Rooms by place (#93, 2026-12-24)

24 whole runs before and after the new rooms, the same seeds: `npx tsx tools/playtest/runs.ts --runs 24 --sizes 6` (six casual bots, relaxed, all secrets found, no shrines). The floors differ for the same seed, so this compares averages, not run by run.

| | Before | After |
| --- | --- | --- |
| Won, wiped, stuck | 16, 8, 0 | 17, 6, 1 |
| Median length | 87 min | 85 min |
| Downs on floors 1 to 3 | 0.4, 1.5, 0.4 | 0.3, 1.9, 0.5 |
| Downs on floors 4 to 6 | 2.8, 4.7, 0.3 | 2.6, 4.0, 0.2 |
| Downs on floors 7 to 9 | 3.7, 7.9, 5.0 | 3.2, 5.8, 4.0 |
| Downs on floor 10 | 19.9 | 18.5 |

- About as hard as before. With 24 runs, 16 against 17 wins is within chance. No numbers were changed for it; tuning is #84.
- An earlier version of the rooms, with a pillar and beds where parties arrive, gave 19 won, 4 wiped, 1 stuck.
- Runs that got stuck, none of them at one of the new large things:
  - Seed 7, floor 8 (earlier version): the Cleric bot swung between following a Warrior and walking to the stairs, in front of an open door (#99).
  - Seed 3, floor 9 (room seed 308): a hero lay in a doorway, and the bots who came to help stopped 35 away behind the corner, where they could not see him, so nobody revived him. Not in #99 yet.
  - A review found more, which are the game's and not the bots': fiends that block each other at a door, and fiends that stay away from heroes who stand still (#99).

## With all of the King's Staff (#75, 2026-12-25)

Casual bots, relaxed, that do all four quests: `runs.ts --quests staff --seek --damage --shop --loot 40 --first 60001`, run in the cloud session. "Spared" is with `--safe`, so that every run goes to its end; ten runs each.

| Heroes, spared | Median minutes | From, to | Steps done, of 13 |
| --- | --- | --- | --- |
| 1 (bosses do not heal, see below) | 99.8 | 93.9, 107.7 | 13 in 9 of 10 runs, else 12 |
| 3 | 93.2 | 89.7, 96.4 | the same |
| 6 | 87.0 | 83.3, 94.3 | the same |
| 6, without the quests, same seeds | 86.4 | 83.7, 90.5 | |
| 10 | 84.7 | 79.9, 89.9 | the same |

- The quests add 2.1 minutes in the median to a run of six, from 3.8 fewer to 6.1 more. Asked was at most 5.
- The target is 90 to 120 minutes. One and three heroes are within it; six and ten are 3 and 5 minutes short, as they were without the quests. Bots neither talk nor read, so people should take longer.
- One hero cannot beat the first three bosses, who heal faster than one can hurt them. Those runs were made with that healing off (`--set '{"BOSS_ALONE":[0]}'`), which the game did not do then. (Since 2026-12-31 it never heals faster against one hero, and the option is gone.)

| Heroes, not spared, 32 runs each | 4 | 6 | 10 | Together |
| --- | --- | --- | --- | --- |
| Won, with the quests | 20 | 16 | 20 | 56 of 96, 58 % |
| Won before, without them | 19 | 12 | 20 | 51 of 96, 53 % |
| Median minutes of a won run | 85 | 86 | 84 | |
| Favours done, of 4, on average | 3.5 | 3.1 | 3.1 | |

Still within 40 to 60 percent together; four and ten heroes are at 63. The difference to before is within chance, so no number was changed.

In one seed the party met Mother Morel before the soup. A check of 900 boss floors found one where a favour lay behind the arena and always came too late; since then none does. These runs were made just before that repair, and before the light of the lamps.

## The healer and rewards (#166, 2026-12-31)

Casual bots, relaxed, that look for every secret, do all quests, shop and take the most damage: `runs.ts --quests fifty,doors,staff --seek --damage --shop --loot 40 --first 1001 --secrets seek`. The same 40 seeds before and after; ten heroes before: the first 24 of them. Gear and gold are those of the runs that reached floor 10.

| Heroes | 3 | 4 | 6 | 10 |
| --- | --- | --- | --- | --- |
| Won, before | 30 of 40 | 29 of 40 | 25 of 40 | 17 of 24 |
| Won, after | 39 of 40 | 39 of 40 | 35 of 40 | 36 of 40 |
| Median minutes, before and after | 109, 109 | 105, 104 | 104, 104 | 100, 103 |
| Heroes with three legendary pieces, before | 49% | 35% | 17% | 11% |
| The same, after | 100% | 100% | 100% | 100% |
| Mean rarity of 5, before and after | 4.78, 5.00 | 4.70, 5.00 | 4.57, 5.00 | 4.47, 5.00 |
| Gold earned, before and after | 3091, 3287 | 3764, 3860 | 5025, 5240 | 7251, 7564 |
| Gold left over, before and after | 98, 658 | 171, 597 | 499, 1105 | 1382, 1986 |

- A team that looks for the secrets now ends with legendary gear, whatever its size.
- **Easier than the aim of 40 to 60 percent.** It was above that before as well, at 62 to 75 percent. The numbers of the fiends were left alone: they are raised with the new abilities (#167), when every number changes once more.
- Gold is left over, because nothing more can be polished. Something to buy late in a run is missing.
- These bots know where each secret is and how it works. Teams that miss some end with less. That was not measured.
- In the first runs after the change 4 of 40 parties of three got stuck: a bot went back and forth between its chest and its Warrior. Bots now give up on a chest after ten seconds; the four seeds were then won.
