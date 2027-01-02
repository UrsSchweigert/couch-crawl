# The Old Foundry (after the King)

Whoever has beaten the Lantern King can go further down: into a foundry with lava in it, and at its end all four bosses at once. It is very hard, it is an extra, and the win over the King stays whatever happens there. It is built in two steps: **A**, the four at once, right after the King; **B**, two lava floors in between.

Units: ticks (60 per second) and world units. Extends `run.md`; where they differ, this spec wins for the floors below the King.

**State (2026-12-30):** built are the world with several bosses, the Casting Hall with its conductor (#158), and the offer with the vote, both second summaries and the restart (#159), and the page with four bars (#160). Everything else on this page is still to be built, by the tasks at its end.

## What the owner has said

| | In the owner's words | What follows |
| --- | --- | --- |
| The idea | "adding another two levels and a superboss (for the teambuilding as a choice if the team has more than 120min left in the session and for the app a new boss). in a lava flooded cave selection of palette swapped known enemies - many more elites and very hard!" | Steps A and B |
| The superboss | "all 4 bosses at the same time is the final challenge" | No new boss is made |
| Build the four-boss fight first? | "yes" | Step A before step B |
| With 75 minutes left, or 120? | "75" | One number, for step A as well |
| Does the lead choose, or do the players vote? | "vote" | "The vote" below |
| In the app, part of the full game? | "yes" | Inside the one purchase (D20), no second one |

Everything else here is the agent's default and open to correction, the names above all: the Old Foundry (floors 11 and 12), the Casting Hall (floor 13), All Hands (the fight). None of them was checked against trademarks.

**The story.** The town's lamps and its supper bell were cast here. Then the town bought its lamps elsewhere, and nobody put the furnace out. The King's staff use the Casting Hall for their breaks, because it is warm. The party meets all of them there, off duty and together: their works outing against yours. Nobody is evil and nobody dies, as everywhere (`story.md`).

## The offer

- The King falls: the run is won, with the reward, the summary and the end of the story as they are (`run.md`). **The win is never taken back.**
- **In a team session** the offer comes when the King falls, if at least **75 minutes** of the session are left then: one constant on the game server. A trial lasts an hour and never sees it. There is no extra price: all content is included (D15).
- **In the app and in local play** there is no clock, so it always comes. It lies behind the full game, like everything from floor 3 on.
- It stands on the end screen, under the reward: "One more shift? Two floors through the Old Foundry, then all four of them at once in the Casting Hall. Very hard: almost nobody beats it. About 50 minutes." In a team session also how much time is left. Buttons: "Go down" and "Not today".
- **Going down** takes the party to floor 11 as it stood when the King fell: classes, boons, gear, gold, favours. It waits there for everybody to load, as in the last hall. There is no way back up to him.
- **At the end** a second summary: "All Hands: beaten", or "You fell in the Old Foundry." (or "in the Casting Hall") "Your win stands."
- **If all are down,** the lead can restart from the floor where it happened, with what everybody had as they came down to it. The app offers the same.
- The end of the session comes when it comes, also in the middle of the fight. The end screen then shows the win over the King.

### The vote

The same rule as for the stairs and at the merchant's, so that nobody has to learn a new one.

| Question | Answer |
| --- | --- |
| Who votes? | Every player at the controls, one vote each. The team lead has one as a player and none on the phone; a host who only watches has none |
| What decides? | **More than half of the players at the controls say "Go down".** Whoever has not voted counts as not wanting to |
| How long? | At most 2 minutes, which stand still in a pause. It ends at once when more than half want to, or when that can no longer be reached |
| Changing one's mind | Possible until it is decided |
| A tie | Not more than half: the party stays, and the win stands |
| Nobody votes | The same after the 2 minutes |
| Somebody leaves, or a bot takes over | Their vote is gone and they are no longer counted. It is counted anew at once |
| Somebody joins or comes back | They have a vote |
| Bots that stand in, the app's healers | No vote, and not counted. With no player at the controls nothing is decided until the time is up |
| Two players | Both have to want it |
| The app, one player | One press decides: "Go down" or "End here". No time limit |
| Can the lead overrule it? | Not the vote itself. The lead keeps the controls (D2): a new run, a pause or the end of the session work as always and end or stop the vote |
| Once more after a no? | No. One vote for each King beaten, also after a restart from the last boss |

Everybody sees who wants to go ("4 of 6, 4 needed"), without who has said no. The lead's controls show the same count and the time left, no button.

### How it is built (#159, protocol 51)

| Where | What |
| --- | --- |
| Constants | `OFFER_SECONDS` (75 minutes) and `VOTE_SECONDS` (2 minutes) in `services/game/src/limits.ts` |
| The rule | `decided` in `services/game/src/offer.ts`: a pure function of what each player at the controls has said and whether the time is up |
| The session | The vote runs while the phase is `over`, tick by tick, so it stands still in a pause. After "Resume" the phase is `over` again as long as the run has a result. A word goes with the connection: whoever comes back votes anew, and so does whoever a bot has played for. In a pause no word is taken |
| To the server | `deeper` with `yes`: the last word counts. It also counts as being back at the controls |
| To players and host | `offer`: until which tick, the slots of those who want to go, how many it takes, how many vote, and one's own word. Who has said no is told to nobody, the lead included |
| To the lead | `vote` in the message `lead`, once a second: how many, of how many, how many it takes, seconds left. Missing without a vote, so an older page or server goes on as before |
| Down | `goDeeper`, the phase `running` again, and the checkpoint at once: "Restart from floor 11" leads to the moment the King fell, "floor 12" and "the Casting Hall" to the stairs taken last |
| The win stands | The summary, the reward and the farewell of a session go by the King. A session that ends in the middle of the fight shows floor 10 and the win; the reward can no longer be changed down there |
| Restart of the game server | In the hall the run goes on there, as on any floor. **During the vote** it is as after any win: the session is in the lobby, and the vote is gone |
| Counts | A win counts once for a run. The Casting Hall is floor 13 in "deepest floor" and "party fell"; whether all four were beaten is a figure of its own (`allHands`, `reports.md`) |
| Alone, and in the app | `apps/game/src/below.ts`: "Go down" or "End here", then "Restart from the Casting Hall". The countdown to a new run waits for the choice. The gate of the purchase holds before the first tick on the way down |

After a fall or a win in the hall nobody is asked again.

## All Hands (step A)

**The hall** is floor 13 from the start, so that no saved number changes when floors 11 and 12 come. One bare arena, 960 x 960 (the last hall: 760). For step A it has the last hall's stone in orange light. Lava is never the red of the warnings.

**The four** are those of floors 3, 6, 9 and 10 with their own moves. The King sits in the middle with his plates, the others sleep towards three corners and walk. They wake together when more than half of the party is inside. **All four have to fall.** Whoever falls takes what they threw along; the others fight on. Fiends that were called go with the last one.

**The conductor.** Each boss alone attacks every 120 to 150 ticks; four of them would begin an attack every 35. So one clock for the hall gives them turns:

- One attack begins per beat, in the order Clapper, Morel, Hog, King, each with the next move of its own cycle.
- 110 ticks a beat with four standing, 100 with three, 90 with two. The last one fights at its own angry pace.
- Whoever is still busy with the last attack misses the beat. The Hog's three rushes are one turn.

**What keeps it readable,** in the simulation and tested there:

| Rule | Why |
| --- | --- |
| Never two rings pending | Between two there may be no ground to walk to |
| The Supper bell hangs alone; the clock stops for its 3 s | "Together" and "apart" never at once |
| At most 12 circles pending | For the eye, and for the bots' search for shelter |
| Warnings on the floor are always shown | Elsewhere a player can switch them off |
| Only the King calls fiends (Bramblets), at most as many as now | His ember puzzle needs them; four callers would bury the hall |

**How it is built** (`conductor.ts`, #158):

| Where | What |
| --- | --- |
| `World.conductor` | Ticks to the next beat, and whose turn it is. Only on floor 13, from the moment all four are awake; it is saved with a run and in the hash |
| A beat that has to wait | For the ring, the twelve circles or the bell: the clock stands at the beat, and the same boss goes as soon as there is room. A beat that is missed because the boss is busy (the King without his shield too) stays empty |
| The bell | Waits until no circle hangs and nobody rushes. The Hog holds his next rush back for it |
| The Hog | His second and third rush follow each other without a beat; the others have theirs meanwhile. With his ribbon he rushes twice and then looks at it for 2.5 s |
| The last one | By its own clock, always at the angry pace, first after 1.5 s or when what it threw has landed |
| The way there | `goDeeper(world)`: only in the last hall and only once the King is beaten. Then as on any stairs: a camp with a card and the merchant, the wait until everybody has loaded, and a checkpoint that leads there. With step B the same call leads to floor 11, and `beyond` is plus or minus one everywhere |
| The win | `kingBeaten`: four bosses beaten. `summarise` says "won" from then on, also when the party falls in the Casting Hall. All four beaten counts as a fifth |

**Numbers,** set with bots (#161, and again with the Foundry before it, #164, 2027-01-02; `../playtests/m1-balance.md`):

- Health 110% of each boss's base, the King 125% of his, times the usual factor for the party. Secrets do not count here: nobody is tougher.
- What they get back stays (10, 15, 20 and 3 a second), so that it pays to go for one at a time. For one to three heroes less: 25, 50 and 75%.
- Damage (`HALL_DAMAGE`) 235, 170, 255 and 435 percent for Clapper, Morel, Hog and King, times the party's factor as always: near each one's own floor, but the Clapper hits twice as hard, or nobody would mind him. Until #164 it was 200, 143, 218 and 368 percent with 88% health (the King 100): who comes through the Foundry has two boons more and gold for lamp oil, and won nearly every time. Called Bramblets are as strong as the last hall's fiends.
- Favours done in this run still make each of them kinder.
- Divine intervention weakens all four by a quarter, twice at most, and is counted apart from those on the way.
- No introduction for each; one for the four may come later.

| Aim, with bots | |
| --- | --- |
| Six practised bots | 8 to 12 minutes, 50 to 70% win |
| Casual bots | 10 to 25% win |
| 200 seeded fights | Every rule above holds; in 99.5% of the warnings each standing hero has safe ground within reach as it begins; at least 45% of the hall is free of red at any tick |
| One player with two healers, from the King's fall on | 1 of 8 at the first try, half in the end, as a team; see "One player with healers" |

Before the Foundry was there, 34 fights each reached the length, the rules and the free ground; safe ground was in reach in 98.95 percent of the warnings, and practised bots won every fight. With the numbers of #164 casual parties that come through the Foundry win 8 of 10 with four heroes and 3 of 11 with six (`../playtests/m1-balance.md`, "The Old Foundry and the Casting Hall"). Numbers that beat practised bots leave casual ones no chance.

Bots are not people. Before a release at least one session with people.

**The page** (built, #160):

- **Four bars side by side**, in the order of the turns, whoever has fallen struck through in its place; below them the one line of the King's puzzle, which names him. On a phone and in the app small faces, each in a ring that is its health (`bossView.ts`; the faces are cut from the atlas by `tools/art/faces.py`).
- **The one whose turn is next lights up half a second before.** The clock is in no message: the page follows it by what it sees, and every attack that begins puts it right (`turns.ts`). Against the real clock in 4 fights at least 95% of the attacks are lit in time. Whoever loads the page in the middle of a fight sees the first light after the next attack.
- **Who threw** a circle is not in a message either: it is the boss in its cast as the circle appears, the last to begin of those who throw circles of that size (`throwers.ts`; right for every circle of 3 fights). Colours, pictures on their way and landings go by that.
- **Warnings on the floor** are always shown here, whatever the option says, with the dark edge they have on snow and grass.
- **Sounds:** all four voices are loaded as the hall is entered. The King's music plays from the first blow to the last, also once he has fallen.
- **Pictures:** the hall is loaded alone and on arrival, like the last one, with limits of its own (`limits.md`, "Atlas pages"). Without compressed pages the bosses come at half their size.
- **Light:** the last hall's stone with a tint of its own, which takes the violet out of it, and bright orange light (`places.ts`), also with the lights off.
- **`?measure=hall`** measures it, apart from the three floors by which a computer is judged.

**In the app** the saved run stays until the player has chosen, and goes on in the hall.

### One player with healers (#162)

The same in the app, on `/playphone/` and on `/play/` without a session.

- **The healers in the hall** (`standIn.ts`; a bot that stands in for a player of a team does the same there): whoever fights from afar keeps 110 units from everybody else, so that a circle thrown at one does not hit another, and stays within reach to heal. The circles Morel adds land 110 units from a hero and can still hit the next. They step off Morel's patches and walk around them, but into one for whoever has fallen in it or right beside it, for the bell and for a friend with an ailment. Helping somebody up, the Supper bell and friends with an ailment go before keeping apart. On every other floor they do as before.
- **Harder for one person with healers:** the two healers make hardly a mistake, so at the numbers of a team every class won the hall each time. `MORE_CLERICS_BELOW` (`enemies.md`) has the numbers, by class. They change nothing for a team, for a hero alone, or on floors 1 to 10.
- **Measured with two healers only.** So these numbers count for exactly two. With one, three or four healers it is as above the King (`MORE_CLERICS`): nothing more with one, 110 percent more with three or four, and for a Cleric with one.
- **What hits:** nearly every ring and circle fells a hero at full health there, a Warrior too. The rushes do no more than for a team. Whoever steps out of the red gets through: practised bots won the hall at the first try in 92 of 93 fights.

## Several bosses in the world

Built (step A, first part). Floors 1 to 10 have one boss as before, and are made and fought exactly as before.

| Where | What |
| --- | --- |
| `Arena.bosses` | Who sleeps there, by `EnemyType`. `loneBoss(arena)`: the boss of an arena that has just one, for all that is said or shown of a single one |
| `World.bosses` | A `Boss` for each, in the order of the arena; empty until they are placed. The fallen stay in the list until the party leaves |
| `hallOf(world)` | The King's puzzle, wherever he is in the list; nothing once he has fallen before the others |
| Sleeping | One alone and the King in the middle, others towards the corners |
| `Shot.volley` | Attack number x bosses + place in the list: with one boss the number it always was, with several no two share one, and it tells whose circle it is |
| Falling | While another still stands: only its own circles (and the bell, if it rings one) go. The last one to fall counts for `bossesBeaten`, opens the stairs and leaves the gear |
| Introductions | Only for a boss who is alone |
| The pages | They keep what they were told last of the King's puzzle, so the server says once that it is over when he falls before the others (`hallNews`, puzzle 0) |
| Divine intervention | `interventionsTogether` in place of the counter of each: all who stand lose a quarter, whoever sleeps too. The target is `ALL_BOSSES` (14) for the lead's controls and the players' line. What was used on the way neither helps nor counts |
| The lead's controls | All as one, "All four bosses", with what is left of the four together |
| The hash | Goes over all of them; with one it is the number it was |
| Checkpoints (`checkpoint.ts`) | They are kept when the last boss of a floor has fallen, and have none in them. `RUN_FORMAT` 2 has the new counter (3 came later, with `floorkeeper.md`); format 1 is still read |

Several bosses on any other floor than 13 would each attack by its own clock and call fiends. No two stand in the same place anywhere: one that walks goes around the other, a rush ends before it.

**Saved runs.** `WORLD_FORMAT` 2 had `bosses` in place of `boss`, 3 adds `interventionsTogether` (4 came later, with `floorkeeper.md`). **A run saved in format 1 or 2 is still read and goes on exactly as it would have**, so nobody loses one: one boss becomes a list of one, and the number by which a save knows its floor is made as before for an arena with one boss. Older versions of the game refuse the new format, as they should.

**How it is proved.** `packages/sim/test/fixtures/expected.json` was written with the code from before the change: the prints of floors 1 to 10 for three runs, a visit to each with four heroes, whole fights with Clapper, Morel, the Hog and the King with each of his five puzzles, and two saved worlds played on. None of these numbers has changed since. `severalBosses.test.ts` has four in one arena.

## The lava floors (step B, in brief)

- **Floors 11 and 12,** 12 x 10 sections and 36 packs each. Pools and runnels of yellow-orange slag are blocked cells; walking beside them never hurts. The trap is a slag vent.
- **Five known fiends in a foundry coat,** drawn anew and not only tinted: Bramblet, Frostling, Bogbelly, Rime Spitter, Snowroller. They keep their types, because the snapshot has room for only two more. Floor 11 has the first three, floor 12 all.
- **Elites:** 12 of 36 packs instead of 5, both at the stairs among them, and stronger. Two new habits: a fallen elite leaves a ring that bursts, and a woken elite pack brings the nearest ordinary one along.
- **Then the Casting Hall gets its own look,** and the offer says "two floors, then all four at once. About 50 minutes".
- Pictures and sound cost about 3 to 5 EUR, approved by the owner on 2027-01-01; step A costs nothing. The look,
  the names of the pictures and the entries for the manifest: `foundry-art.md`. The owner sees the drafts before
  anything is rendered for the game.

### The rules as built (#164, protocol 58)

| What | Rule |
| --- | --- |
| The way | King, floor 11, floor 12, Casting Hall. The door behind the party on floor 11 is shut: nobody goes back up into a hall. From 12 to 11 and back as everywhere |
| Arrival on 11 | The party waits for everybody's computer to load, as in a hall (`loadsOnArrival`), because the pages are new |
| Down to the Casting Hall | As from floor 9 to 10: one player at the stairs starts the countdown of 30 seconds, and the whole party goes, whole and on their feet |
| Restart | Every stairs down from floor 9 on is a place to restart from: floor 10, 11, 12, the Casting Hall. In the app too (`apps/game/src/below.ts`) |
| How much of it | 14 to 15 of 100 cells that are not wall: a lake of 15 to 21 cells in two corners of most chambers, or a runnel down one side with a lake at its ends. The middle and the ways from the doors stay free |
| Slag | Cells of `Room.slag`, the two casting beds among them. Nobody walks over them, and touching them never hurts. Eyes, arrows, bolts and throws go across (`blocksSight`, `openWay` in `room.ts`); fiends that throw do so over it, but not past the edge of a corner, where no bolt would come back: they walk on until the line is as wide as they are |
| Plates | Where a runnel crosses a chamber, two iron plates lie over it (`Room.bridges`), each wide enough for a hero and every fiend |
| The trap | A slag vent: 30 damage, no slowing |
| Fiends | Floor 11: Bramblet, Bogbelly, Frostling. Floor 12: also Rime Spitter and Snowroller. Their types and ways of fighting are those of floors 4 to 9 (`FOUNDRY_ROSTER`) |
| Elites | 12 of 36 packs, both at the stairs. Told apart in the upper four bits of the snapshot's type, which hold fifteen |
| A fallen elite | A ring of radius 90 lies where it fell and bursts after 90 ticks (`BURST_*` in `enemies.ts`). It is drawn and announced like every other throw, and hisses before it bursts |
| A woken elite pack | Brings the nearest ordinary pack within 1200 units that can walk to the hero without opening a door (`broughtAlong`). Those at the stairs bring nobody |
| Names | 60 of their own, so that none comes twice in two runs of a session |
| Nothing too narrow | Two open cells side by side are always part of a square of four, as on every floor: ways are found cell by cell, and a hero is wider than one cell. Bots stood still for ever in the first layouts, where a lake came within a cell of a pillar; the computer's healers and the fiends find their ways by the same rule |
| Not here | Secrets, quests, cage keys, the floorkeeper, the lead's divine intervention (only bosses are its aim). Shrines, chests, camps and the merchant are as above. The lines about quests and secrets beside the map are gone |
| Older saves | A run saved when the King had just fallen leads to floor 11 now. One saved in the Casting Hall goes on there. Both are proved with saves written by the version before (`fixtures/before-foundry.json`); the format is the same |

## Tasks

| Id | Task |
| --- | --- |
| M4-13 (#158) | The Casting Hall and the conductor (simulation). **Built** |
| M4-14 (#159) | The offer, the vote, the second summary, the restart (server, protocol, lead's controls, end screen, and the app's offer, saved run and gate). **Built** |
| M4-15 (#160) | The page: four bars, warnings, sounds, loading, graphics memory |
| M4-16 (#161) | Bots, readability tests and numbers for 4, 6 and 10. **Built**; two aims with practised bots and safe ground open, see above |
| M4-17 (#162) | The app: healers (the faces came with #160), numbers for one player. **Built**; the owner plays it, then tuning |
| M4-18 (#163) | The owner plays it with people; tuning |
| M4-19 (#164) | Step B: the two lava floors. **Built**; the owner plays it, then tuning |
