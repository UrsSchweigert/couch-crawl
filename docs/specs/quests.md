# Quests (issue #49): the framework, Free the Fifty, The Sealed Doors

Built on 2026-12-22, protocol 24. What differs from the first draft is under "As built".

The team lead ticks quests on the admin page, and the way down gets something extra to do together: fifty prisoners to let out, and old doors whose keys have to be found and matched. One player holds the winch while another opens the cage; one reads a lock while another holds the key. A quest never blocks the way down, and a failed one costs only its reward.

A third tick, "The King's Staff", switches on four small quests, one for each boss, in the same framework: `story.md`, protocol 49.

Extends `run.md`. Units: ticks (60 per second), world units.

## Rules for every quest

- **A quest is a list of nodes**: things on a floor that are used by standing within 48 of them, in sight. No key press, no click. Some need a key, a partner spot or an earlier node.
- Each tick adds 1 work per living hero there, at most 3. With nobody there it drains by 1. A ring fills, as for a revive.
- Finished nodes and found keys are part of the run: they survive going down and back up. Half-done work does not.
- Nodes have no collision and change no wall, door, stairs or boss. Downed and away heroes do nothing.
- Everything works with 1 to 10 heroes. "Alone" below means only one hero is standing and steered.
- **Admin page:** "Quests (from the next new run)": all three ticked since 2026-12-30 (owner; before that none), and the team lead can untick them. The app, `/play/` and `/playphone/` have them all; there `?quests=fifty,doors,staff` picks some and `?quests=none` none. A run that was saved keeps what it had.

| Quest | Admin text |
| --- | --- |
| Free the Fifty | "Free fifty prisoners over nine floors. Keys come from the big fiends." |
| The Sealed Doors | "Three sealed doors. Find the keys that fit, and turn them together." |
| The King's Staff (`story.md`) | "Do each boss a small favour before you meet it." |

## Quest 1: Free the Fifty

| Floor | Plain cage | Winch cage | Prisoners |
| --- | --- | --- | --- |
| 1 to 8, each | 2 prisoners | 3 prisoners | 5 |
| 9 | 2 prisoners | 8 prisoners | 10 |

- **Keys.** Every elite beaten adds one to the party's key ring (nothing to pick up), until keys plus opened cages reach 18. Keys are kept between floors. A floor has 5 elite packs, a boss floor 2. From the tenth minute on a floor the minimap marks elite packs not yet met, while cages outnumber keys.
- **Opening** takes one key and 180 work.
- **Winch cage:** the winch stands 120 from its cage, so one hero cannot do both. The cage fills only while somebody stands at the winch. Alone, the winch stays up for 600 ticks (10 s) after you leave it.
- **Gift at camp:** for each prisoner freed since the last camp, 2 gold per hero goes into the pot.
- **All fifty:** every hero gets a gear piece, at least Epic.

| When | Text |
| --- | --- |
| Start | "Free the Fifty: the King has locked up fifty townsfolk. Big fiends carry the keys." |
| Near a cage, no key (120) | "Locked. A big fiend has the key." |
| Near a plain cage with key | "Stand by the cage to unlock it." |
| Near a winch cage | "One holds the winch, another opens the cage." (alone: "Turn the winch, then run to the cage.") |
| Key found | "A cage key! You have {k}. Each opens one cage." |
| Cage opens | "Thank you! {n} of 50 are free. They leave gold at the next camp."; whoever opened it gets the box (below) |
| Camp | "Freed friends left {g} gold by the fire." |
| All fifty | "All fifty are home. Each of them brought you something." |
| Tracker | "Free the Fifty: {n} of 50 · keys {k}" |

## Quest 2: The Sealed Doors

A tall arch stands alone in a chamber on floors 2, 5 and 8. It has two locks, 120 apart, each with a **mark**: Moon, Leaf, Star, Fish, Bell or Snail (six plain shapes, each with its name).

- **Keys.** Each place has four keys with four different marks, lying on its three floors (at least one on the door's floor, at least one not). Two of them match the locks. The run seed decides.
- **Carrying.** Walk over a key to take it. A hero holds one; stepping onto another swaps them. Alone, a hero holds any number. If the holder leaves or is away, the key passes to the lowest slot without one, else it goes back to where it lay.
- **Partner:** a lock shows its mark only on the screens of heroes who hold **no** key; holders see their own key's mark. So somebody reads and somebody turns. If every standing, steered hero holds a key, everybody sees the lock marks.
- **Opening:** both locks must have a hero with the matching key on them together for 120 ticks. Alone, a lock stays turned for 600 ticks.
- **Reward per door:** 20 gold per hero into the pot, and a gear piece for every hero, at least Rare, Rare, Epic.

| When | Text |
| --- | --- |
| Start | "The Sealed Doors: three old doors, and keys lying about. Look at the marks." |
| Door floor | "A sealed door is on this floor." |
| Key taken | The box, once for each key; when taken again "You have the {mark} key." The others, once: "Somebody has picked up a key to a sealed door. Ask which mark is on it." |
| Near a lock, no key held | "This lock wants the {mark} key. Tell the others!" |
| Near a lock, holding the wrong one | "Your {mark} key does not fit here." |
| Near a lock, right key | "It fits! Now both locks at once." |
| Door opens | "The door swings open. Somebody left presents."; whoever opened it gets the box |
| Third door | "All three doors are open. Nobody remembers who locked them." |
| Tracker | "Sealed Doors: {d} of 3 · you hold: {mark or nothing}" |

## What players see

- Tracker under the goal line, for everybody, one line per active quest. Clicking it walks the own hero to the nearest useful node on this floor (the usual mouse way); else "Nothing to do here." Before the party's tenth minute on a floor it leads only to places the party has been to, else "Not found yet: explore the floor." (owner, 2026-12-26).
- Minimap: a small mark for every open cage, winch, key and lock of the floor, from the party's tenth minute on that floor (owner, 2026-12-26), or at once with the floorkeeper's map. A cage, a door or a step that is done has a tick from that moment on (#172, `floorkeeper.md`).
- Banners for 3 s, one at a time; near-lines only on that player's screen. End screen: "Prisoners freed: 45 of 50", "Sealed doors: 2 of 3".
- **Ten heroes:** nodes are flat or slim, of old stone, rusted iron and oak with brass where there is something to do (#117, #118), drawn under figures; a carried key is a small sign by the holder's name. Nothing pauses.
- **Delay:** the server decides. Every timer is at least 1 s. Lock marks are hidden by the client only, which is enough for a game among colleagues.

## Data and determinism

`sim/quests.ts`; a quest is data.

| Item | Fields |
| --- | --- |
| `QUESTS[i]` | `id`, `nodes {floor, kind: cage, door, key; work; needsKey; partner: none, winch, lock; prisoners; reward}` |
| `questSpots(room)` | `{quest, node, part, x, y}[]`; pure, run by server and client |
| `World` | `quests` (mask, set before the run like `puzzle`), `questDone[2]` (bits: 18 cages, 3 doors), `questWork` (this floor), `latch[2]` ticks, `cageKeys`, `keyHolder[12]` (-1 lying, 0 to 9 slot, -2 used), `gifts` (prisoners not yet paid) |

- Spots: `new Rng(room.seed ^ QUEST_SALT)` shuffles the pack spots (not the two at the stairs) and hands them out in a fixed order for **all** quests, on or off. Floor generation does not change. A winch or second lock is its partner 120 east of it, on the chamber's middle row, which no furnishing covers. A secret chamber (`secrets.md`, once built) is left out, or shared as #43 suggests.
- Which floor and mark each door key has comes from the run seed (`room.seed - level`).
- `stepQuests(world)` runs after `stepRevive`; an elite's death calls `questElite(world)`; `startCamp` pays `gifts`. Gear uses `world.rng` through `leaveGear`, heroes in slot order. `hashWorld` mixes every field.

## Protocol (24) and client

| Message | Change |
| --- | --- |
| admin (new) | `{type:"quests", mask: 0..3}` |
| `state` | adds `quests`, what the lead has ticked |
| `floor` | adds `quests`, `questDone`, `questWork: [quest, node, part, tenths][]`, `cageKeys`, `keyHolder`, `elitesAhead: number[]` (pack indexes) |
| `summary` | adds `quests: [quest, done, total][]` |

The decoder checks all ranges; snapshot and inputs are unchanged. `Session` keeps the mask across restarts. Client: `questView.ts`, `questText.ts` (what is due), `questWords.ts` (all words; in German `german/quests.ts`, see `language.md`), tracker in `placeView.ts`, `MouseControl.walkTo(point)`; admin `panel.ts`, `client.ts`.

## As built

**Simulation and messages**

- The `floor` message carries one object `quest`: `active`, `done`, `work`, `turned`, `cageKeys`, `keyHolder`, `elitesAhead`, `gift`, `rubbed`. The hash of a world mixes the quest fields only when a quest is on, so a run without quests is the same as before, bit for bit.
- **Swapping keys takes one second** of standing on the other key; and never happens with a fiend within 320; with empty hands a key is taken at once. Bots showed why: keys lie where packs stand, and whoever fought there or crossed the chamber lost the right key. The key given back lies where it was found, which may be another floor.
- An opened door uses up all four keys of its place.
- Spots keep clear of traps and barrels, and nothing stands between the two halves of a pair.
- The merchant sells the **Spare Cage Key** (60 gold) while cages outnumber keys and the **Door Rubbing** (40 gold) while this place's door is shut. The rubbing lasts for the place: the tracker names the two marks, the minimap, from the tenth minute on a floor, shows only the keys that fit.

**What players see**

- Lock marks are also shown to somebody whose key belongs to another place's door.
- The tracker names the floor of the door when it is not this one: "Moon (floor 2)".
- A click on the tracker says "First a key: the big fiends have them." without a cage key. With a door key in hand it does not lead to another key, which would only swap them: it names the door's floor, or says "Your key may not fit. Ask the others what the locks show."
- Alone with one of the two keys a lock says "It fits! Now find the key for the other lock."; with both "It fits! It stays turned for ten seconds: now the other lock."
- "Your {mark} key does not fit this lock." replaces "here", since it may fit the other one.
- Long lines stand longer than 3 s (60 ms a letter). What just happened comes before the lines about the start and the floor, and is dropped when older than 8 s.
- Others' keys are a plain key sign by the name, the own one shows its mark.
- Cage, winch and arch are Blender renders (`tools/blender/quests.py`; the cage, of rusted iron with an old beggar in it, `cage.py`; arch, lock pillar, winch and key `gates.py`), sorted by depth like other props and see-through when they hide the own hero. Their page is loaded only when a quest is on: 0.14 MiB to download, 2.1 MiB of graphics memory.
- `?quests=fifty,doors` also works with `?watch`.

**Rings and the column of light (#113, 2026-12-26)**

- **The ring** is a band of soft light on the floor (`ringLooks.ts`, `ringView.ts`, `ringTexture.ts`), not a line. It fills clockwise from the top of the screen; the full part is broad and bright, the rest a thin faint line, and a white spark marks the end, so it reads without its colour. Motes rise from the full part. A soft dark band lies under it, for snow.
- The same light is used for work on a quest (gold), how long a winch or lock stays turned (white, a smaller ring inside), a revive (gold to stand in, green once it works), the party at the stairs (in parts, because it counts people) and the help around the picture over a head. The warnings of attacks and the ring of the Supper bell stay as they are: they have to be the clearest thing on the floor.
- **The server tells work in tenths**, the client lets the ring run on evenly between them (`RingClock`); it is at most a tenth off.
- **Unlocked:** when a cage, a door or a step of the King's Staff is done, a column of light comes down on it, stands for a second and is gone after 2.4 s. It is see-through, sorted by depth with the figures, and so behind whoever stands in front. Coming to a floor where things are open already, or back after a lost connection, shows none. A red circle right behind it stays readable (looked at in the Crypt and the Icehouse).
- **Cost:** one painted texture of 1 MiB for all of it, no files, nothing for the compressed art to do. A full ring is about 95 small pictures, one to stand in two, one at the stairs about 30 while it is empty and 45 when full; what is outside the view is not drawn. With the lights off a third fewer dabs, half the motes and no real light. With reduced motion nothing moves but the filling. Without WebGL each of the six colours gets a texture of its own, painted when the game starts.

**The box after a step (#114, 2026-12-26)**

- **Why:** the owner had put up the scoreboard and had "no idea about the significance". The one line that came was a joke for those who knew the story already.
- **For whoever did it** a box over the lower edge of the game, where the card of the first minute is: what was done, why it matters in the story, what comes next. Every cage, sealed door and step of the King's Staff has a text of its own, and each key to a sealed door the first time one has it. All words are in `apps/game/src/questDeeds.ts`; title, text and next are at most 330 letters together.
- **For the others** a note of at most 120 letters in the line at the top, as before.
- **Who did it** is worked out by the page: whose hero was within reach of the thing, or of its other half, up to a second before the server said that it was done. A hero who is down or steered by nobody does not count, and a lost connection or a hidden tab makes that second long past. So there is no new protocol. Whoever only walked past gets the box too. Who looks on gets the notes.
- **It keeps out of the way:** it is not there while a fiend that is awake is within 400, while a warning stands over the skills, or under a panel; its time stands still, and it comes back after 1.5 s of peace. Until then the note for the others stands at the top for the doer too, so that nobody ends a step in a fight without a word. After two minutes of waiting it is dropped, as it is on leaving the floor and, after the last step of a favour, once the boss has fallen. The card of the first minute waits while the box is there.
- **It goes by itself** after 4 s and 60 ms a letter, at most 25 s: about 15 to 24 s. The button "Close (X)" or the X key closes it at once. For a second after the box has gone X is still taken for it, and does not end the practice.
- **Several at once** come one after the other; of the cages only the latest waits.
- **Small windows:** where the panels lie over the game it is beside the party's list and above the skills, in smaller type; held upright it is below the game.

**Measured with bots** (10 seeds for each size, casual, `--safe`, which means nobody can lose; the bots know which keys fit, people have to find out):

| Heroes (N) | 1 | 3 | 6 | 10 |
| --- | --- | --- | --- | --- |
| Both quests finished | 10 of 10 | 10 of 10 | 10 of 10 | 10 of 10 |
| Whole run, median minutes | 112 | 104 | 94 | 93 |
| Gold found / for gear | 195 / 432 | 545 / 1185 | 1036 / 2138 | 1703 / 3270 |

Without quests six heroes take 86 minutes: the quests add about 8, or 1 a floor. They pay 960 gold in a run with six, 600 for prisoners and 360 for doors.

```
npx tsx tools/playtest/runs.ts --runs 10 --sizes 1,3,6,10 --safe --quests fifty,doors --seek
```

## Build order

1. Framework and plain cages with keys, sim tests. 2. Protocol, admin ticks, client, tracker. 3. Winch. 4. Sealed Doors. 5. Quest bots; measure extra minutes per floor and gold.

## Acceptance criteria (headless)

1. Over 200 seeds every node part is reachable on foot, no two nodes share a spot, and positions do not depend on the mask. Each place has four distinct marks, both lock marks among them, keys on at least two floors.
2. A cage without a key does not fill. 18 elites give 18 keys, never more; one floor's surplus is kept.
3. A winch cage fills only with the winch held; one hero cannot hold both at once; alone the latch gives 600 ticks.
4. A door opens only with both matching keys held on both locks; a wrong key does nothing; swapping and a leaving holder never lose a key.
5. 1, 3 and 10 heroes can finish both quests, across floors and after going back up.
6. Each reward and each prisoner gift is paid exactly once. Restart clears everything; a late joiner sees the progress.
7. With quests on and nothing done, stairs, bosses and collision behave as with none.
8. Messages round-trip and refuse bad values; same seed, mask and inputs give the same `hashWorld`; `seek` bots finish both quests in at least 9 of 10 seeds.
