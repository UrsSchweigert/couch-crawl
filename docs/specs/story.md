# The story, and four quests to get to know the bosses

**Proposal of 2026-12-24. The owner, the same day: "plan to build all quests. their duration gets factored in 90 to 120 min". So all four are planned and a run may take 90 to 120 minutes; open choices A to F stand at the suggestions until the owner says otherwise. All of it is built: the three place captions (#73), Afternoons Off (#74) and the other three quests with their things, demonstrations and sounds (#75, #76); see "As built" below.** What exists today is marked as such.

You go down to fetch the town's lights back, and find that everybody who stops you once did a job for the town that nobody thanked them for. Before each boss your team does it a small favour on the way down. That tells you who it is, shows you in safety how it fights, and makes the fight a little kinder. Nobody has to read more than one line at a time, and nobody has to do any of it.

Extends `onboarding.md` (story texts as built), `quests.md`, `run.md`. Units: ticks (60 per second), world units.

## The premise

The Lantern King was the town's night watchman. For thirty years he lit every lamp, and nobody said thank you. So he took all the lights downstairs, made himself a crown of them and hired staff (as built). New: **everything below the town is something it used every day and then forgot.** He did not have to look far for staff. They came because he was the first to ask.

It explains what the game already has:

| In the game | In the story |
| --- | --- |
| Fiends | Damp, moss and snow that moved in when people stopped coming. He pays them in candle ends. Elites are the shift leaders, so they carry the keys |
| The fifty prisoners | Townsfolk who followed their lamps down. He keeps them until somebody says thank you |
| Floor secrets that shrink the bosses | A stolen lamp is hidden behind each. It lent his staff its strength; found, it goes home |
| Mrs. Tallow and her barrow | The candle maker. She sold him his wicks for thirty years and is the only one who asked how he was |
| Shrines | Wayside stones from the days when the watchman still walked down here |

### The places

| Place | What it was | Why it was forgotten | What one sees |
| --- | --- | --- | --- |
| Surface (floor 0) | The yard above the cellar stairs | | Every lamp is out |
| Crypt (1 to 3) | The town's cellar: what is no longer needed is put here | Nobody remembers what is in it | Braziers, barrels, wet things |
| Mossworks (4 to 6) | The town's walled kitchen garden, with glow-lamps so that it grew all year | The market came, and nobody picked the beds any more | Broken planters, mushrooms as big as tables |
| Icehouse (7 to 9) | Where winter ice was stored, and the winter fair was held | The fair was cancelled one year, then every year | Frozen crates, snow, hoofprints in circles |
| The last hall (10) | The watchman's lamp store, where he slept by day | Nobody knew that he lived there | Bare, and full of light |
| The Old Foundry (11 and 12) | Where every lamp of the town was cast | The town bought its lamps elsewhere, and nobody put the fire out | Lakes of slag, cupolas, racks of unsold lanterns |
| The Casting Hall (13) | Where the largest lamps were poured | The same | Casting beds, furnace mouths, and four bosses on their works outing |

### Who is down there

| Boss | Who it is | Why it is there | What it wants | How it fights (as built) |
| --- | --- | --- | --- | --- |
| **Old Clapper** (3), a walking bell in the chain that once held it | The town's supper bell | The town bought a clock and carried the bell to the cellar. The King let it ring again, all day | Its afternoons off | One big toll around itself, then little bells on up to 3 heroes, twice |
| **Mother Morel** (6), a mushroom matron with a stick, a sash and a spore jar | Cook and keeper of the garden. She put out the watchman's supper every night | No one came to eat but him, so when he went down she packed the pots | Somebody to eat up | Spore rain that leaves slow patches, a straight rush, a stamp |
| **The Hoarfrost Hog** (9), in a torn blanket, with a broken collar and a flag stuck in him | He pulled the ice sledge, and ran in the fair's race. Second every year, behind the goose. The flag is the finishing line | He is still in training. Nobody told him that there is no fair | To come first, once | Three rushes, each at another hero; circles on everybody; a stomp |
| **The Lantern King** (10), a stone giant in a watchman's hood | A small man in a very large lot of light | He wanted to see whether anybody would notice | A thank you | Nothing hurts him behind his shield; a puzzle on the floor opens it |

Nobody is evil and nobody dies: a beaten boss goes off duty, as its lines already say.

## How it reaches the players

But for the intro, one line at a time, on the screen when it matters, in the places that exist. Nothing stops the game for a text, and all of it works without sound. The team lead has nothing to explain: the tracker line always says the next thing to do, and a click on it walks there.

| Minute, about | Channel | What | State |
| --- | --- | --- | --- |
| 0 | The intro, scrolling slowly for 40 s (#171, `onboarding.md`) | The town, who took its lights, who works for him, the mission | built |
| 0 | Two captions in the yard, for who skips the intro | The lights are gone; what is below | built |
| 0 | Six villagers, three lines each (`village.md`) | Who took the lamps, who the bosses were, what helps below | built |
| At floors 1, 4 and 7 | One caption on arrival, once a run | What this place was (below) | built |
| Every new floor | The line in the camp | Notes of the King, hints at the boss ahead | built |
| On the way | Tracker, and a line at a thing, own screen only | The quests | new texts, old channel |
| Bosses | A caption when it wakes and one when it falls | Its character | built; another one if the quest is done |
| End | One paragraph | He asks for his old job back | built; one sentence more with the card |

New captions. They wait until `yard2` or a quest's start line has gone, and are dropped if the party has left the floor. As built, with fights, reloads and late joiners: `onboarding.md`, "As built".

| Key | Text |
| --- | --- |
| `placeCrypt` | The town cellar. Whatever nobody needed any more was carried down here. Some of it is still cross about that. |
| `placeMoss` | This was the town's kitchen garden. Nobody has picked anything for years. The vegetables have noticed. |
| `placeIce` | The old ice house. They held the winter fair here, until one year nobody came. Someone is still racing. |

Reading load with all four quests: about 50 short lines in a run of 90 minutes, none over 200 characters. A team that reads none of them can still play and win.

## The four quests: "The King's Staff"

**One tick for the team lead turns on all four.** Each boss's quest belongs to its place, so there are never more than two tracker lines from it: the boss of this place, and the King.

Admin text: "The King's Staff: do each boss a small favour before you meet it."

### Rules for all four

- As in `quests.md`: a step is a thing on the floor, used by standing within 48 of it. No key press, nothing to carry. 1 work a tick for each hero there, at most 3; it drains when nobody is there.
- **Every class can do every step.** With fiends about, some stand and the others keep them away.
- **Earlier steps can be done in any order, and not all are needed.** The last step opens as soon as *one* of those before it is done. So a missed step seldom sends anybody back up.
- **Pair:** two spots 120 apart that must be held together. **Alone,** a spot stays held for 600 ticks after you leave it, as with the winch.
- **A demonstration** follows some steps: for 180 ticks the client draws the boss's attack on the floor in *gold* at its true size. It hurts nobody. Gold, because red means danger.
- **Reward:** a favour in the boss fight, plus 20 gold for each hero into the pot, both with the last step.
- **Nothing can fail.** There is no timer and no wrong move. Skipped, the boss fights exactly as today and says its present lines. Once a boss has fallen, its open steps close.

| Heroes | 1 | 2 | 3 to 5 | 6 to 10 |
| --- | --- | --- | --- | --- |
| Single step | does it | both, twice as fast | 1 to 3 stand, others guard | 3 stand, others guard or go on |
| Pair step | one after the other, 10 s | one at each | one at each, others guard | up to 3 fill, 1 holds, others guard |

### 1. Afternoons Off (Old Clapper, floors 1 to 3)

| Floor | Step | Kind, work | Text near it | When done |
| --- | --- | --- | --- | --- |
| 1 | Read the duty roster | single, 90 | "A duty roster. Stand here to read it." | "Mornings: ring. Afternoons: ring. Evenings: ring. Signed, Old Clapper, tired." |
| 2 | Ring the practice bells | pair, 120 | "One pulls the big rope, another the little ones." | "DONG: step back from him. Ding, ding: keep walking." Demonstration: a ring of 140, then three circles of 40 |
| 3 | Knit the great sock | pair, 180 | "One holds the wool, another knits. It is a very large sock." | "The sock is done. He will not hear himself think. That is the idea." |

- **Favour:** the sock muffles him. Toll has a radius of **110 instead of 140**.
- **Shows:** he is loud, not angry; and that the big toll is only near him.
- **Wakes:** "DONG. Supper is at... mmf. Is that a sock? For me? I still have to ring. But softly."
- **Falls:** as today: "Tell him I want my afternoons back."

### 2. A Place at the Table (Mother Morel, floors 4 to 6)

| Floor | Step | Kind, work | Text near it | When done |
| --- | --- | --- | --- | --- |
| 4 | Fill the salt sack | single, 120 | "Her salt. Stand here to fill the sack." | "Salt, for ten. She always cooks for ten. One comes." |
| 5 | Pull up the great onion | pair, 180 | "One pulls, another pushes." | "It came out in a straight line. So does she: when she bows her hat, step aside." Demonstration: her rush lane |
| 6 | Cook the soup | pair, 180 | "One stirs, another tastes." | "Everybody has eaten up. She will hear of it." |

- **Favour:** the plates are clean, so she does not make a mess either: her spore rain leaves **no slow patches**. The circles still hurt.
- **Shows:** she fights because she cares; and that her rush is a straight line one can step out of.
- **Wakes:** "You ate? All of it? Well. Then this is only to help it settle."
- **Falls:** as today: "He never eats properly either."

### 3. Second Place (the Hoarfrost Hog, floors 7 to 9)

| Floor | Step | Kind, work | Text near it | When done |
| --- | --- | --- | --- | --- |
| 7 | Dig out the scoreboard | single, 120 | "Something is under the snow. Stand here to dig." | "Winter fair. First: the goose. Second: the Hog. The same for eleven years." |
| 8 | Start the old race | pair, 120 | "One waves the flag, another stands at the line." | "Three runs, each at somebody else. Then he has to puff." Demonstration: three lanes, one after the other |
| 9 | Make him a first prize | pair, 180 | "One holds the ribbon, another ties the bow." | "FIRST PRIZE. The goose need not know." |

- **Favour:** he stops to look at his ribbon. After his third rush the next attack comes **300 ticks after that rush began instead of 120** (100 when angry). A rush takes 150 to 200 ticks, so there are about 2 s of calm to hit him. The moment is there today, but too short to notice.
- **Shows:** he is proud, not wild; and that the time to hit him is after the third run.
- **Wakes:** "(Reads the ribbon. Reads it again. Would now like to show you how he won it.)"
- **Falls:** "(Lies down on his ribbon, so that nobody can take it back.)"

### 4. The Thank-You Card (the Lantern King, floors 1, 4, 7 and 9)

| Floor | Step | Kind, work | Text near it | When done |
| --- | --- | --- | --- | --- |
| 1 | Light his first lamp | single, 120 | "An old street lamp, with a page tied to it. Stand here to light it." | "Night 1: lit every lamp in town. Nobody looked up. It was cloudy. That may be why." |
| 4 | Light the garden lamp | pair, 120 | "One holds the ladder, another lights the lamp." | "Year 12: a pot of soup by the garden gate. For me? I ate it. I hope it was for me." |
| 7 | Light the snowed-in lamp | single, 120 | "One more lamp, one more page." | "Year 30: my own lamp went out. I waited to see whether anybody would notice." |
| 9 | Sign the card | party, 180 | "A card for the watchman. Everybody together: {n} of {needed} are here." | "Signed by all of you. His shield opens when you solve the plates. This will keep it open longer." |

- **Party step:** fills by 1 a tick while more than half of the standing, steered heroes are within 110, the stairs' rule and range. Alone, one is enough.
- **Favour:** each time his shield breaks it stays down **180 ticks (3 s) longer**: 15 s instead of 12 with all secrets found. A window still takes at most a third of his health.
- **Shows:** he is lonely, not wicked; and that he can be hurt only while the shield is down.
- **Wakes:** "A card? For me? Signed by... all of you? One moment. I have something in my eye. Defend yourselves."
- **End screen, won, after the text of today:** "The card hangs in the lamp store now, where he can see it from his chair."

Start line, once a run: "The King's Staff: they are not bad, only forgotten. Do each of them a favour on the way." The tracker, one line for each: "Afternoons Off: 1 of 3 · next: the practice bells, floor 2". Done: "Afternoons Off: done, he wears the sock". The end screen: "Favours done: 3 of 4".

### Going back, losing, starting again

| What happens | What it means |
| --- | --- |
| A step was missed | It can be fetched by the stairs until its boss has fallen. With one earlier step done, nothing is lost. With none, the last step says "First one of the steps above" |
| The party goes from floor 9 to 10 | One way (as built). A card not signed by then is gone, and the King is as today. The sign at the stairs adds "The card is not signed yet" while the step is open |
| Lost before the first boss has fallen | A new run, and the quests begin again |
| Restart from floor 4 or 7 | What was done when that boss fell is kept, the King's lamps included. Steps done after it are open again, like the floors they are on |
| Restart from floor 10 | As the party left floor 9: a signed card stays signed |
| Somebody joins late | Sees the tracker and what is done. While settling they do not count for the card, neither on the server nor in the numbers on screen |

## Against the quest system there is

**Reused as it is:** spots from the floor's seed, work, drain and rings, pairs and the latch when alone, bits kept over floors and in the restart (`checkpoint.ts` copies `questDone` whole), tracker with click to walk, minimap marks, news queue, admin ticks, end screen rows.

**Has to change:**

| Part | Change | Size |
| --- | --- | --- |
| `sim/quests.ts` | Node kind `task` with `partner` none, hold or party, and `needs` (one of these nodes must be done). `stepQuests` treats every node that is not a cage as a door today, so it needs a branch of its own. Four entries in `QUESTS`, 13 nodes. Their spots are dealt **after** the door keys, so that cages, doors and keys stay where they are | M |
| `sim/bosses.ts`, `king.ts` | `favour(world, boss)`, read from `questDone` when an attack is made: Toll's radius, no patch, `then` of the third rush, the King's window | S |
| Protocol 42 | `done` from 2 to 6 numbers, `QUEST_LIMITS` and `ALL_QUESTS` (mask 0 to 63), decoder; everything else fits. Server and pages go up together | S |
| Session, admin | One tick sets the four bits. No other change on the server | S |
| `questText.ts`, `questView.ts` | It knows two quests by name: texts, tracker, next step and news for tasks; demonstrations in gold. All words stay in one file (now `questWords.ts`, in German `german/quests.ts`) | M |
| `story.ts`, `storyText.ts` | Three place captions; four other lines on waking, one on falling, one at the end, chosen by `questDone` | S |
| Art | One page `staff`, loaded only with the quest on: roster and scoreboard (one board, two faces), bell stand, little bells, wool basket, salt sack, onion, pot, starting flag, ribbon, lamp dark and lit, card on a desk. Proposed as 13 pictures with the winch for every "hold" spot; as built see below | M |
| Sound | Two made in code: a soft bell (DONG, ding, ding) and a page turning. The rest is there | S |
| Bots | `questBots.ts`: go to the nearest open step, hold a pair, gather for the card | M |

**Data:** `QuestNode {kind: "task", floor, work, partner: "none" | "hold" | "party", needs: number, demo: 0..3}`; `World.quests` (6 bits), `World.questDone[6]`, `questWork` and `questLatch` as now. No new randomness. `hashWorld` mixes them as today, only with a quest on.

### Memory and download (estimates, against `limits.md`)

The page `quests` has 7 pictures in 3 MiB of graphics memory and 0.1 MiB of download, so 13 pictures come to about **5.6 MiB and 0.2 MiB**, compressed about 1.4 MiB.

| | Now | With `staff` | Limit |
| --- | --- | --- | --- |
| Floor 9, original pages, no quest page | 464 MiB | 469.6 | 480 |
| The same with the page `quests` too | 467 MiB | 472.6 | 480 |
| Download at the start | 8.7 MB | 8.7 (loaded later) | 10 |

It fits, but `limits.md` would get a line of its own ("`staff`: under 6 MiB"), because the 4 MiB there are for the page `quests`. Not counted here, as in `limits.md`: better weapons and armour, up to 148 MiB on top. A sock or ribbon drawn on the boss itself is **not** proposed: it would need a second set of the largest pages there are.

### Time

Two quests of today have 33 things and cost six bots 8 minutes. At that rate 13 steps cost about 3; people who read may take 6. The favours give some of it back in the fights. **Runs are already long:** 87 minutes for six bots with all secrets counted as found, 94 when they fetch them, 107 with none, and the goal is now 90 to 120 (owner, 2026-12-24), which leaves room for all four. All of this has to be measured.

## Ten heroes and network delay

- At most two things a floor, each in its own chamber, slim, pale stone and gold like the cages, see-through when they hide the own hero. Lines at a thing only on the screens of those within 120. A demonstration is an outline under the figures, seen within 300, once.
- The server decides. The shortest step is 90 work, 30 ticks with three heroes, longer than a round trip of 200 ms. A demonstration starts when the client sees the bit, so a late one only starts later. The Toll's size comes with the shot, as today, so the red ring is always right.

## Acceptance criteria (headless)

1. Over 200 seeds, floors 1 to 9: every step is reachable on foot, and on a boss's floor without crossing the arena, no two things share a spot, and cages, doors and keys lie exactly where they lie today.
2. With the quest off, a run gives the same `hashWorld` as before, bit for bit.
3. Each quest can be finished by 1, 2, 3, 6 and 10 heroes, by a party of any single class, and with only one of its earlier steps done; with none of them done the last one does not fill.
4. A hold spot counts only while held; alone it stays 600 ticks. The card fills with 1, 2, 2 and 6 of 1, 2, 3 and 10 heroes within 110, and downed, away and settling heroes do not count.
5. Done: Toll's radius is 110, spore rain leaves no patch, the attack after the Hog's third rush comes 300 ticks after that rush began, the King's window is 180 ticks longer and still ends at a third. Not done: all as today.
6. The reward is paid once. After a boss has fallen its open steps do nothing.
7. A restart from floors 4, 7 and 10 gives back the steps as saved, any number of times. A new run clears them.
8. Messages round-trip, masks over 63 and unknown nodes are refused; a late joiner gets all six numbers.
9. Every text exists and has at most 200 characters; with the quest off the captions on waking are those of today.
10. Bots of 1, 3, 6 and 10 finish all four in at least 9 of 10 seeds; six bots need at most 5 minutes more than without (median of 10 seeds).

Only people can tell whether players remember afterwards who the bosses were, and whether the jokes work in a team that hardly knows each other.

## Open choices for the owner

| | Choice | Suggested |
| --- | --- | --- |
| A | One tick for all four, or four ticks | One: less for the team lead to decide, and the King's quest makes sense only with the others |
| B | On or off by default | Off until measured and played. Then on, since a team plays only once and this is where the story is (on since 2026-12-30, owner) |
| C | The favour: a kinder fight as above, or only gold and gear | The kinder fight: it is what teaches the pattern |
| D | Run time: take the extra minutes, or drop the steps on floors 1, 4 and 7 (the roster, the salt and the scoreboard; the lamps stay) | Measure first; dropping them saves 3 of 13 steps |
| E | The three place captions also without the quest | Yes: they explain the settings to everybody |
| F | A line in the wrap-up for the team lead: "Who keeps our lights on without being thanked?" | Yes, on the lead's page only |

## As built: the other three quests (#75, #76, 2026-12-25, protocol 49)

What is not said here is as for Afternoons Off below.

- **For the team lead** the one tick now sets the bits of all four quests. Local play: `?quests=staff`, or one by its name (`afternoons`, `table`, `race`, `card`).
- **The work and the hold** of a pair: push the onion, turn its winch; stir the pot, taste at the table; wave the flag, stand at the line; tie the bow, hold the ribbon; light the lamp, hold the ladder. Alone the line says which comes first.
- **The card** has a ring of 110 and says how many are there and how many it takes. It fills by 1 a tick however many come. Alone: "Stand here to sign it."
- **The tracker** has the line for the boss ahead and always the King's. In his hall that stands only if the card was signed.
- **The Hog's rest** is counted from the start of his third rush, as the spec has it: while he runs, the wait goes on, which it otherwise does not.
- **The last stairs** say "The card is not signed yet" only while it could still be signed, that is with at least one lamp lit.
- **Demonstrations:** Mother Morel's lane for 3 s, along the way the onion came out; the Hog's three lanes, 1 s each, from the middle of the race. The lanes are as long and wide as the red ones.
- **Sounds,** made in code: DONG, ding, ding after the practice bells, and a page turning at the roster, the lamps and the card. Heard within 480.
- **The things** (`tools/blender/staff.py`, `staff_moss.py`, `staff_ice.py`, `staff_king.py`) are models in the look of their place, each to be done and done:

  | Floor | Work | Hold | On the floor between them |
  | --- | --- | --- | --- |
  | 1 | Street lamp with a page of his diary: dark, the page rolled up, a cobweb; then lit, the page open | | |
  | 4 | A trough of salt and an empty sack in a hoop; then the sack full and tied | | |
  | 4 | The lamp in the garden, a bean grown up it: dark; then lit | A double ladder: open; then folded and tied up | Green twine |
  | 5 | An onion as large as a barrel: in the earth, a rope round its neck; then out, with its beard | A winch: a few turns; then the whole rope wound up | The rope |
  | 6 | A copper pot over a fire: green and full; then polished and empty | A small table: bowl, spoon and loaf; then ten clean plates | The table cloth |
  | 7 | The scoreboard: a corner of it out of the snow, a shovel; then 1 the goose, 2 the Hog, eleven strokes | | |
  | 7 | A lamp in a drift: buried; then lit, in a ring it has melted | | |
  | 8 | The starter's flag: rolled up, snowed on; then flying | The starting line: a tape between two posts; then torn through | A rope along the lane, with hoofprints |
  | 9 | The winner's step: a bare hoop with loose ribbon; then a golden rosette with a 1 | A reel of ribbon: full; then empty | The ribbon |
  | 9 | The watchman's desk with a large card: empty lines, the quill in the ink; then ten names, a seal and a candle | | |

  Cloth marks what belongs together: indigo in the Crypt, ochre in the Mossworks, yellow silk in the Icehouse, and the King's midnight blue. One small page for each floor (`staff1` to `staff9`), of which one is loaded; Afternoons Off moved to the first three. The last hall has none.
- **Choices A to F** stay at the suggestion.
- **Bots:** they do all 13 steps in nine of ten runs. With all four quests a run takes 100 minutes for one, 93 for three, 87 for six and 85 for ten; the quests add 2 minutes. Casual parties of 4, 6 and 10 won 56 of 96 runs, before 51 (`docs/playtests/m1-balance.md`).
- **Where they lie:** on the floor of a boss never where only the arena leads, or the favour would always be too late.
- **What is said when a step is done** (#114, 2026-12-26) is no longer the line in the column "When done" above. Whoever did it gets a box with what it was, why it matters and what comes next, the others a shorter note (`quests.md`, "The box after a step"; words in `apps/game/src/questDeeds.ts`). The jokes of that column live on in the texts.
- **What burns** (the lamps, the fire under the pot) has a flame drawn unshaded and gives real light.
- **Not tried:** an online session with several people, a real laptop. Nobody has listened to the sounds.

## As built: Afternoons Off (#74, 2026-12-25, protocol 48)

- **For the team lead** one tick, "The King's Staff: Do each boss a small favour before you meet it.", off by default (choices A and B) until 2026-12-30, on since then (owner). In local play: `?quests=afternoons` for this one alone.
- **In the code:** node kind `task` with `partner` none or hold and `needs`, a mask of nodes of which one has to be done (`packages/sim/src/quests.ts`). Later quests of the staff go behind it in `QUESTS`, in the order of the bosses. Party steps come with the King's card. `done` has three numbers instead of six: each quest to come adds one, and a protocol number.
- **Where things are:** dealt after the door keys; cages, doors and keys lie where they did, and a run without this quest has the same hash as before (tests with numbers worked out by the code before).
- **The hold** is the big rope and the wool; the work is done at the little bells and at the needles, by up to three. Alone: "Pull the big rope, then run to the little ones."
- **The tracker** names the next step on this floor or further down, and one above only if nothing else is open. It is gone once the boss has fallen, done or not; a click names the floor of the step, or walks there. With no earlier step done the sock says "First one of the steps on the floors above."
- **The favour** counts as soon as the sock is done, for every toll from then on. Skipping one earlier step costs nothing: the end screen says "Favours done: 1 of 1".
- **The demonstration** is drawn, 1.5 s for the toll and 1.5 s for the little bells, at the size the boss has without the favour.
- **The things** are rendered models in the oak, dark brass and grit of the Crypt (owner, 2026-12-25: no stand-ins) (`tools/blender/staff.py`, `apps/game/src/staffLooks.ts`), each to be done and done:

  | Floor | Work | Hold | On the floor between them |
  | --- | --- | --- | --- |
  | 1 | Duty roster: the sheet rolled up and tied; then open, the afternoons struck out, with a seal and a candle | | |
  | 2 | Five little bells on a rack: dull; then bright and swinging | Big bell with a knotted rope: hanging; then the bell bright, the rope tied up on the post | A cord with indigo rags |
  | 3 | The great sock on its frame: half of it on two needles; then whole, with a small bell | A skein between two pegs over a basket of wool; then both empty | A strand of the same wool |

  The cord and the strand lie there until the step is done, so a pair can be seen from either end. Dull brass is still to be done, bright brass is done. The name of each thing stands over it while it is to be done.
- **Tried by bots:** under a minute more on floors 1 to 3 (mean 0.3 minutes with 4 and 6 heroes, 0.7 with 10; one run up to 3.4 longer, one up to 2.6 shorter), all three steps in 40 of 42 runs and two in the others, all 42 runs through floor 3 with and without it (`docs/playtests/m1-balance.md`). Bots neither read nor talk, so people will take longer. Whole runs: see above.

## Suggested build order

1. **Story only (built, #73):** the three place captions. No protocol change, no art. Useful even if the quests are never built.
2. (Built, #74.) `task` nodes, `needs`, hold and party; Afternoons Off with its favour, in the simulation, with tests and bots. **Measure the minutes before going on.**
3. (Built, #74, protocol 48.) Admin tick, tracker and texts for Afternoons Off, with rendered things of its own (step 5 for this quest). The owner plays floors 1 to 3 and decides C and D.
4. (Built, #75, protocol 49.) The other three quests, their favours and lines; bots; full runs with 1, 3, 6 and 10.
5. (Built, #74 to #76.) The things and demonstrations, a page for each floor; the two sounds.
6. (Done, #76.) Update `quests.md`, `run.md`, `onboarding.md` and the website.
