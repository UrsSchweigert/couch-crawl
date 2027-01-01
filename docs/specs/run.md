# The run (game loop)

Your team walks down from the yard through nine floors in three places, each ending in a boss. On every new floor you pick one of three boons, and better gear puts itself on. Behind the third boss waits the last one, the Lantern King, in a bare arena: beat him to win the run and the special reward the team lead has set. What may come after him is planned in `foundry.md`. If everybody is down at once, the run is over: the lead starts a new one, or goes back to the floor below the last boss beaten.

Units: ticks (60 per second) and world units. Extends `enemies.md` and `loot.md`; where they differ (items, floor size, pack count, exit rule), this spec wins.

## Shape of a run

| Floors | Place (biome) | Boss floor | Music |
| --- | --- | --- | --- |
| 1 to 3 | Crypt (as built) | 3 | dungeon-3 |
| 4 to 6 | Mossworks | 6 | dungeon-1 |
| 7 to 9 | Icehouse | 9 | dungeon-2 |
| 10 | The last hall: one bare arena | 10 | dungeon-3 |
| 11 and 12 | The Old Foundry, only after the win (`foundry.md`) | | foundry-1 |
| 13 | The Casting Hall, all four bosses | 13 | foundry-1, in the fight finale-1 |

Up in the yard the village track plays half as loud as the others (owner, 2026-12-31). Each player sets the music for themselves, apart from the other sounds: "Music volume" in the help (H), in the pause of a phone or of the app, and in the app's settings before a game. It goes 100, 75, 50, 25 % and off, and is kept in the browser. "Sound: off" still silences everything.

| | Normal floor | Boss floor |
| --- | --- | --- |
| Sections | 12 x 10, as built | 12 x 10, the goal is an open arena of 2 x 2 sections |
| Packs / elite packs | 36 / 5, two ordinary ones at the stairs | 16 / 2, none in the arena |
| Stairs down open | as soon as they are found | when the boss is beaten |
| Time for a full clear | 6 to 11 min | 7 to 10 min |

Target total: **90 to 120 min**, the story quests included (owner, 2026-12-24; before: up to 90 min). A party that heads straight for the stairs is much faster; clearing packs pays in gear.

- **Stairs** work as now (gather, more than half click), in both directions. Cleared floors stay empty. The stairs from floor 9 to 10 are the exception: "The way to the last hall" below.
- **Camp.** The first time the party reaches floors 2 to 10, the world waits (no enemies, no timers) while each player picks a boon: 30 s at most, ends when all have picked. Unpicked: the first card. With gold for something, also the merchant (`merchant.md`), then 45 s at most.

## Strength of the enemies

Pack size, the party-size health percent and `PACK_POWER` stay as in `enemies.md`. The floor multiplies on top: `health = base x partyPercent x floorHealth`, `damage = base x difficulty x partyPower x floorDamage`, and for elite packs `ELITE_POWER` or `ELITE_PACK_POWER` on top (`enemies.md`).

| Floor | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Kinds of fiend | 1 | 2 | 3 | 1 | 2 | 3 | 1 | 2 | 3 | the King's |
| Health % | 100 | 115 | 125 | 165 | 165 | 165 | 190 | 215 | 215 | 320 |
| Damage % | 90 | 95 | 100 | 225 | 213 | 165 | 201 | 214 | 256 | 360 |

Heroes reach roughly +70% offence and +30% health by floor 9. Relaxed stays the default, and it is meant to be a challenge (owner, 2026-12-22): somebody goes down on most floors. Since #84 (owner, 2026-12-24: "a realistic chance to fail") the aim is that a team of 3 to 10 casual players, who take damage at every choice, wins between 40 and 60 percent of its runs without divine intervention; the danger is in the elite packs and the bosses, not in the ordinary packs. Measured in `../playtests/m1-balance.md`.

**One kind more on every floor of a place** (owner, 2026-12-22): its first floor has only the small fiend, the second adds the one that throws, the third, with the boss, the big one. Where a kind is missing, others come instead (`packOf`): 2 small ones for a thrower; for a big one 4 small ones, or 2 small ones and a thrower. An elite is then the strongest kind there is. The damage row is uneven for this reason: small fiends alone are the least dangerous, so floors 4, 5 and 7 hit harder. Not floor 2: until #84 it did (180), and beginners seldom got past it.

**One or two heroes** in the session get **Second wind**: once per floor per hero, a downed hero stands up after 4 s with 40% health. It applies before the wipe check. Three or more rely on revives.

## Fiends and traps

Each new fiend is a base behaviour (`swipe`, `lob`, `charge`) with other numbers and a re-dressed model. Base health and damage, before the floor:

| Type | Name | Place | Behaviour | Health | Damage | Difference |
| --- | --- | --- | --- | --- | --- | --- |
| 1, 2, 3 | Mudling, Puffcap, Boulderback | Crypt | as built | 36, 48, 144 | 9, 10, 16 | |
| 4 | Bramblet, a walking thorn ball | Mossworks | swipe | 30 | 9 | speed 1.35, a fifth faster than a Mudling |
| 5 | Bogbelly, a fat toad | Mossworks | lob | 56 | 8 | leaves a slow patch (radius 40, 4 s); some throws poison (`ailments.md`) |
| 6 | Stumphorn, a mossy stump with horns | Mossworks | charge | 156 | 16 | |
| 7 | Frostling, an ice imp | Icehouse | swipe | 44 | 11 | |
| 8 | Rime Spitter, a hunched frost vulture | Icehouse | lob | 48 | 8 | 2 circles: at the target and 70 ahead of the way it last walked, unless a wall is there; some confuse (`ailments.md`) |
| 9 | Snowroller | Icehouse | charge | 168 | 14 | lane 350 long |

The last hall is no place of its own: the King calls Mudlings. New fiends borrow the voice of the one they fight like.

| Place | Floor and walls | Light | Props (3 each) | Trap plate |
| --- | --- | --- | --- | --- |
| Crypt | as built | warm braziers | as built | spikes, 20 damage |
| Mossworks | dark olive flagstones, wet brick | soft teal glow-lamps | ferns, broken planters, giant mushrooms | bog: slows to 50% for 3 s, 8 damage |
| Icehouse | blue-grey slabs, packed snow | white-blue lanterns | ice blocks, frozen crates, icicle pillars | frost vent: 14 damage, slows to 50% for 2 s |

A dodge out of a trap escapes its damage and its slow. No green glow or patch may look like the healing circle (patches are brown with bubbles), and no scenery uses warning red.

## Bosses

The boss sleeps in its arena and wakes when more than half of the standing, steered heroes are inside. It runs a **fixed cycle**, one attack every 150 ticks (120 below a third of its health; the Hog 120 and 100), but never before the last one is over: a rush takes 150 to 200 ticks with its recovery, a ring 120. The warning lasts 60 ticks, 75 for circles larger than 40 and 90 for rings (`fuseOf`), so that a Warrior beside the boss can still walk out. Below two thirds and one third it calls 1 small fiend of its place per hero (at least 3). It cannot be pushed, interrupted or netted; Taunt turns it. The arena does not lock, but the boss stays in it and nothing hurts it while nobody is inside. Damage also grows with the party (`PACK_POWER`), like that of all fiends. What it has called goes with it.

**Every boss slowly recovers while it is awake** (owner, 2026-12-24; #82), also when nobody is in its arena, never above its full health and never past a third already broken off the King. The rate is fixed: the size of the party, missing secrets and an intervention do not change it, so it matters less the larger the party.

| Health a second | Old Clapper | Mother Morel | The Hoarfrost Hog | The Lantern King |
| --- | --- | --- | --- | --- |
| Against any number of heroes | 10 | 15 | 20 | 3 |

- **A lone hero can beat every boss, and it shall be really hard** (owner, 2026-12-31: "they can. it will be just really hard. no artificial gate please"). Nothing but the difficulty stands in the way. Until then the first three got back 75, 100 and 130 a second against one hero alone (#82), more than anybody could take off. How often a lone bot wins now, and with which class, is in `docs/playtests/m1-balance.md`. What the bosses, and the fiends they call, do to one hero goes by class (`BOSS_ALONE`), because one number let the Cleric win asleep and the Warrior never at Morel and the Hog. It counts when the boss is made for one: nobody else stands in the arena as it wakes, and nobody is on their way there whom the computer plays or leads (a bot, a player who was cut off or has only just joined). Friends who are down change nothing. Not in the Casting Hall:

  | Percent of `PACK_POWER` for one | Clapper | Morel | Hog | King |
  | --- | --- | --- | --- | --- |
  | Warrior | 1000 | 90 | 75 | 100 |
  | Cleric | 1200 | 1000 | 750 | 1000 |
  | Ranger | 140 | 210 | 170 | 600 |
  | Battlemage | 120 | 180 | 150 | 500 |
  | Rogue | 900 | 225 | 180 | 300 |

  Their charges stay at what they do to anybody, or below.
- **The King** does not recover at all from the only hero left in the run.

| Boss (floor) | Cycle, then repeat | Damage (before floor; raised in #84) |
| --- | --- | --- |
| Old Clapper (3), a walking bell | **Toll**: ring of radius 140 around itself, 110 with his favour done (`story.md`). **Little bells**: circles of 40 on up to 3 heroes. **Supper bell**: hangs over one hero and falls on a ring of 80; the others have to stand under it, too (`ailments.md`) | 21, 14 |
| Mother Morel (6), a mushroom matron | **Spore rain**: 5 circles of 50 that leave slow patches, none with her favour done. **Root rush**: charge lane. **Stamp**: ring 120 | 26, 36, 36 |
| The Hoarfrost Hog (9) | **Rush** three times, one right after the other, each at another hero; with his favour done the next attack comes 300 ticks after the third began. **Icefall**: circles on every hero (max 8). **Stomp**: ring 160 | 34, 19, 32 |

**Damage of a boss** is `base x difficulty x PACK_POWER[N] x clericShare x floorDamage` for its rings, circles and the King's hammer and for the fiends it calls. Its share for want of Clerics is smaller than that of a pack (`NO_CLERIC_BOSS`, `enemies.md`) and set when it wakes. Whoever leaves changes nothing; when more come than ever stood there it is worked out again and can only fall. A boss made for one hero has `BOSS_ALONE` in place of `clericShare`; when more come, its share changes to theirs. However many come, at any size, `PACK_POWER[N] x share` never gets less than it was, or friends who only look in would make the rest of the fight easy. **A charge (Root rush, Rush) is the exception:** it goes by neither the size of the party nor the floor. It does its base damage times difficulty times the share, but never more than all of it, and nobody who comes lowers it. An intervention weakens both. The Supper bell goes by the heroes' own health.

`health = base x (1 + 0.7 x (N - 1)) x tough`, bases 3000 / 4600 / 6750; `tough` is 1.75, a quarter less for each floor secret of the place found (`secrets.md`; the King: 3.25, a quarter less for each of the run). The floor health percent does not apply. N = living heroes in the arena at waking; it only rises when more arrive (current health keeps its share). Ring and circle damage hits everyone inside once, also where several circles of one attack overlap; the next attack counts anew.

| N | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Factor | 1.0 | 1.7 | 2.4 | 3.1 | 3.8 | 4.5 | 5.2 | 5.9 | 6.6 | 7.3 |

Six heroes (2 of each class) should need 2 to 3 min per boss.

### Introductions (#67)

When a boss wakes, everybody is first shown a film of 6 seconds with its name, over the whole play area (`packages/sim/src/intro.ts`, `apps/game/src/intro.ts`).

- **The world waits** for 390 ticks as in a camp: nobody moves, no timer runs, nobody can be hurt, and the run's time stands still. The boss counts as awake, so its music begins. A pause by the lead holds the film too.
- **Only bosses whose film is made** have one (`FILMED`: all four since 2026-12-24; the owner sees each film first), and only their files are fetched.
- **Once a run and boss**: not again after leaving the arena or the floor, nor after a restart from the last boss beaten. A new run shows it again.
- **Only the team lead can end it**, for everybody: "Skip for everybody" on the lead's own game page and "Skip the introduction" on the controls (command `skip`). In local play the player is the lead.
- **Everybody sees the same moment**: the server names the tick at which it ends (`intro` in `floor`), and the film jumps to where it should be.
- **Loading**: the files are fetched on the boss's floor and dropped once the boss has fallen. A film that is not there within the first second is not shown: its still is, with the same camera; without a still there is the name on a dark ground. With reduced motion there is only the still, which does not move, and no film is fetched.
- **The camera** moves in the game, on every frame; the film itself has 12 pictures a second and a camera that stands still. Rendered with `tools/blender/film.py`, made into WebM, MP4 and WebP with `tools/blender/film.sh`.

## The way to the last hall

Floor 10 only (owner, 2026-12-23; #72), an exception to "everybody goes where they like":

- **The party goes down as a whole.** The first standing hero who takes the stairs down on floor 9 (Use within 48) starts a countdown of 30 s (`DEPART_TICKS`). Everybody sees it at the top of the screen, with the words that what is not found by then, on this floor or above, is gone. A click counts only once the stairs are open: whoever used them while the Hog still stood has to do so again. Before anybody clicks, the sign at the stairs says how many of the run's secrets are missing and how tough that makes the King. Nothing takes it back: not walking away, and the stairs up do not work meanwhile. The fight goes on, a pause holds it, and a party that falls before its end has lost as ever.
- **It ends sooner** as soon as every hero who can act is within 110 of the stairs, clicked or not. Downed, disconnected and settling heroes (`onboarding.md`) are not waited for. Alone, or with everybody there, there is no countdown.
- **Everybody comes along**, also who is down or disconnected. A disconnected player's hero leaves after 30 s as everywhere; whoever comes back then stands in the hall.
- **Everybody is whole there:** up and at full health, what the camp and the soup add included; also after a restart onto floor 10.
- **The door back up is locked.** The sign says so, and the map shows no way up.
- **The hall is loaded on arrival** (`limits.md`), behind a loading screen, and camp and merchant are as on every new floor. After the camp the world waits, as in a camp, until every connected player's page has said that it has the hall (`loaded`), but no longer than 30 s from the arrival (`LOAD_TICKS`). A long camp may use that up, so at least 10 s are left when it ends (`LOAD_LEAST_TICKS`); with the longest camp, merchant included, the fight can begin 55 s after the arrival at the latest. A page that is reloaded meanwhile, or a new player, is waited for too, within the same time. After that nobody is waited for. In local play the own computer is waited for in the same way; bots never are.
- `?floor=10` in local play (the built game too) starts there without the camp and the wait; `?floor=1` to `10` and `&class=cleric` do the same for any floor and class, never in a session.

## The last boss: the Lantern King

Floor 10 is one plain square room of 720 x 720 units with nothing in it: no walls, doors, barrels, traps or packs, only the locked door at its south end and the King asleep in the middle. He wakes like the other bosses and carries a shield of light. **While the shield is up nothing hurts him.** A puzzle takes it down while the fight goes on. The puzzle itself never hurts anybody, and a mistake costs a little time, not the round.

**Five puzzles, one per run,** picked by the seed of the run. Eight round plates of radius 40 lie in a ring of radius 150 around him, so that all of them fit on the screen of somebody beside him (the minimap shows them too); which of them are used changes every round. The line stands at the top of the screen while the shield is up:

| No. | Puzzle | The line on screen | Rule |
| --- | --- | --- | --- |
| 1 | Echo | Watch the plates light up, then step on them in the same order | `2 + round` plates light one after another, 45 ticks each. Then any hero steps on them in that order. A wrong plate goes back one step and shows the order again. It counts once per step onto it, after 72 ticks of standing there, longer than anybody takes to walk across |
| 2 | Together | Stand on all glowing plates at the same time | `P` plates, held together for 90 ticks. Stepping off drains the progress at a quarter of the pace, so whoever steps out of a red circle and back loses little |
| 3 | Callings | Each glowing plate wants the class written on it | `P + 1` plates, each with the name and colour of a class that stands in the party. A hero of that class on it for 90 ticks lights it for good. When the last one of a class goes down, its plates ask for another class |
| 4 | Embers | Beaten fiends drop embers: carry them to the glowing bowls before they go out | `P + round` embers to any of 3 bowls. Walk over an ember to take it, one per hero; it burns 900 ticks on the floor or in the hand. Whoever goes down drops theirs. More fiends come when neither fiend nor ember is left |
| 5 | Hammer | Lure his hammer onto the glowing plates, then run | `1 + round` plates. Every 150 ticks a hammer circle (radius 60, 90 ticks of warning) falls on a hero: the taunter, else somebody on a glowing plate, else the nearest. A glowing plate under its middle breaks |

`P = 1, 1, 2, 2, 3, 3, 4, 4, 5, 5` for 1 to 10 standing, steered heroes: about half the party solves, the other half fights. It follows the party at once when somebody goes down.

- **The window.** When solved, the shield is down for 720 ticks (12 s), 180 more with the card signed (`story.md`), and 360 more for each time secrets still missing make him tougher (`secrets.md`): "His shield is broken: hit him!". The King sits dazed and does not attack. Then the next round starts. His health never drops past the end of a third (2/3, 1/3, 0) in one window; when it gets there early, the window ends at once. So there are always at least three rounds and a strong party cannot skip the puzzle.
- **While the shield is up** he follows a cycle, one attack every 130 ticks: **Lantern fall** (circles of radius 40 on up to 3 heroes) and **Sweep** (a ring of radius 100 around himself, which also blows out lamps, `ailments.md`). With puzzle 5 the hammer takes the place of both. Damage before the floor: 7, 8, hammer 9; his fiends are the main danger. One second into every round and then every 360 ticks he calls 3 small fiends per 2 heroes, at least 1. No boss ever has more than 3 + 2 per hero of them alive, and at most 16.
- **What each class is for.** Warriors taunt the fiends (and the hammer) away from the plates, Clerics keep those who stand still alive, Rangers thin out the fiends from a plate. None is needed: every class can do every part of every puzzle.
- **Alone** there is one plate, one fiend at a time (two with the embers) and the second wind.
- `health = 5200 x (1 + 0.7 x (N - 1))`, `N` as for the other bosses. Six heroes should need 3 to 6 min; bots need nine to twelve rounds.
- Rounds get harder up to the third and stay there.

**The special reward.** The team lead types it on the admin page (at most 80 characters, plain text: line breaks and control characters are taken out, and it is only ever shown as text). It can be changed until the run is won and holds for the whole session. Players are not told what it is until they have won: then it stands large on the end screen. The server sends it to players only in the `summary` of a won run. Empty: "Eternal glory, and the next round is on the team lead". Local play sets it with `?reward=...` in the address.

## Gear

Three slots, one number each, so "better" is never a question: **better gear is put on at once, anything else turns into 10 gold**. No inventory, no screen to manage.

| Slot | Gives | Common | Fine | Rare | Epic | Legendary |
| --- | --- | --- | --- | --- | --- | --- |
| Weapon | damage and healing | +5% | +10% | +16% | +24% | +35% |
| Armour | maximum health | +3% | +6% | +9% | +12% | +16% |
| Charm | shorter skill cooldowns | 4% | 8% | 12% | 16% | 20% |

In the pickup note and the gear list a rarity is a word in its colour (white, green, blue, violet, gold) with 1 to 5 pips. On the ground it has no colour: the gear lies in a plain chest, and 1 to 5 pips under it, all of the same gold, say how good it is.

| Source | Gear (for each hero within 480) |
| --- | --- |
| Elite | 1 |
| Barrel or crate item (10%) | 1, for the breaker only |
| Boss | 2, at least Rare (floor 3), Epic (floor 6), Legendary (floor 9; Epic until 2026-12-31) |
| Secret found, boss | a chest for the hero with the weakest gear, up to three in a large party (`loot.md`) |

| Rarity odds % | Common | Fine | Rare | Epic | Legendary |
| --- | --- | --- | --- | --- | --- |
| Crypt | 60 | 30 | 10 | 0 | 0 |
| Mossworks | 20 | 40 | 30 | 10 | 0 |
| Icehouse | 0 | 25 | 40 | 25 | 10 |

Loot is **personal**: a drop has an owner, only that player sees it. It is taken within 40 units, or flies to its owner after 8 s or when the party leaves the floor. A small card says "Better armour: +9% health (was +3%)". The slot is chosen at random, evenly.

## Boons

Three cards, pick with 1, 2, 3 or a click: at least 1 of the own class, no duplicates, none already held 3 times. They last for the run. Percentages of one kind add up.

| For | Boon | Per pick |
| --- | --- | --- |
| All | Hearty | +8% maximum health |
| All | Sharp | +8% damage and healing |
| All | Fleet | +5% speed |
| All | Helping Hands | revives 25% faster, revived heroes get +15 health |
| Warrior | Wide Swing | Swing reach +10, +5% damage |
| Warrior | Iron Shout | Taunt: 1 s longer, 15% less damage taken meanwhile |
| Warrior | Thick Skin | 6% less damage taken (the Warrior still heals nobody, itself included) |
| Cleric | Warm Light | Mend +12 |
| Cleric | Broad Circle | Healing Circle radius +20, lasts 1 s longer |
| Cleric | Bright Bolt | Bolt +3 damage |
| Ranger | Full Quiver | Volley +2 arrows |
| Ranger | Strong Net | Tangle net 1 s longer, +15 radius |
| Ranger | Keen Arrows | every 4th arrow deals double |
| Battlemage | Heavy Orb | Orb +3 damage, its burst half of that |
| Battlemage | Wide Moon | Pillar and Moonrise radius +10 |
| Battlemage | Long Mark | Mark +3%, 1 s longer |
| Rogue | Long Lunge | Lunge range +20, +6 damage |
| Rogue | Long Stumble | Trip 20 ticks longer, reach +10 |
| Rogue | Soft Spot | blind side +6% |

Maximum health is capped at 252 (the snapshot holds one byte). Speed is part of movement prediction, so the client gets it in `self`.

## Down, win, lose, again

- Downed and revive as in `revive.md`. A wipe (nobody standing, no Second wind left) ends the run.
- Beating the Lantern King (floor 10) wins the run and shows the special reward.
- **End screen** (won or lost): floor reached and boss fallen, run time, fiends beaten, revives, and one friendly award per player, each different where the numbers allow (Lifesaver: revives; Medic: healing; Bulwark: damage taken; Pest control: kills; Demolition: barrels; Trailblazer: most ground seen). No damage ranking, no death count. Once the run is won or the session has ended, a last quiet line names the website, "For a team of your own: wickwardens.com" (#141; `namesWebsite` in `apps/game/src/summary.ts`): a plain link, no form, nothing asked, and the site is not told where the visitor comes from. It is not shown to a party that has just lost and can try again, nor to the host, and the lead can switch it off (Setup, "Website at the end"). Solo play in the browser shows it after a win. While the party is asked about going on below the King it waits, and so it does after a fall there, where the hall can be tried again.
- **New run:** the lead's "New run" goes to the yard with a new seed; gear, boons and gold are gone, classes can be changed. Local mode: Enter, or 20 s.
- **A restart of the game server** (#119) takes a booked session's run back to the start of the floor it was on; `docs/03-system-design.md`, "What outlives a restart".
- **Restart from the last boss beaten** (owner, 2026-12-23; `packages/sim/src/checkpoint.ts`). Once a boss has fallen, the lead's controls also have "Restart from floor 4" (7, 10), in a run, in a pause and after a wipe, with a second tap. The party arrives there as if it had taken the stairs in the moment the boss fell: camp with a boon and the merchant, everybody on their feet.
  - **Below the King** (#159, #164, `foundry.md`): every stairs down from there on is such a moment, so the button is "Restart from floor 11", "floor 12" or "the Casting Hall". The win stands.
  - **Floor 10** (#72): the state is taken again when the party leaves floor 9 for it, because it cannot fetch anything after that. What was found, bought or picked up since the Hog fell, on any floor, is kept. Before the party has gone down, the button leads to the moment the Hog fell, as elsewhere.
  - **Kept as it was then:** class, gear, boons, awards so far and a running shrine boon of each player; gold, secrets found, bosses beaten, quests with their keys, the map of the floors above, the run time. Gear lying there, the boss's own above all, counts as taken.
  - **The floors are the same** (same seed), so what the party has learned helps; packs, drops and boon cards are rolled anew.
  - **Players, not numbers:** each player gets back their own, also if they left and came back. Who has joined since is treated as a late joiner. Quests are those of that run, not what the lead has ticked meanwhile.
  - **The session's time goes on.** The pace line counts the run as if the time since that state was taken had not been played.
  - The game server holds one such state: the latest boss beaten replaces it, and so does every way down from floor 9 on; a new run does not touch it, a won run and the end of the session clear it. Local play without a lead does not have it.
- **Late join:** one auto-picked boon per camp held, gear of the rarity rolled for the current place in all slots, and the three potions of a camp from floor 2 on. A rejoin keeps its own; with camps missed meanwhile it gets their boons and three potions too.

## Data

| Where | Fields |
| --- | --- |
| World | `floor`, `campTicks`, `runTicks`, `result` (none, won, wiped) |
| Hero | `gear {weapon, armour, charm}` (0 to 5), `boons` (count by id), `offer[3]`, `picked`, `secondWindUsed`, `slowTicks`, `stats {kills, healing, revives, damageTaken, barrels, explored}` |
| Enemy | `pack` (index, -1 for called), `type` 1 to 9, bosses 10 to 12, `bossStep`, `bossTicks`, `calls`, `scaledFor`, `share` (of `clericShare` or `BOSS_ALONE`, not sent) |
| Drop | `owner`, `slot`, `rarity`, `ticks` |
| Shot | `radius`, `kind` (spore, ring, patch), `damage` |
| Kind tables | `behaviour`, per floor `health %`, `damage %` |
| Messages | `boon`; `loaded`; `self`: gear, boons, offer, speed (halved in a patch); `shop` (`merchant.md`); `floor`: camp, depart, load, shop, drops, holiday surprise (`holidays.md`); `hall`: the puzzle; `reward` (admin only); `website` (admin only) and the same field in `state`: whether the end screen names the website; `summary` |

`hashWorld` includes all of it; the protocol version goes up. Offers and drops come from the world's seeded generator. Puffcaps still stop at 8 shots, a boss's come on top; the boss is listed first in the snapshot.

### A run saved at any moment

For the offline game on a phone, which the system may close whenever it likes (`packages/sim/src/moment.ts`). `packWorld(world)` gives the whole world between two ticks as plain data for JSON, `unpackWorld(data)` the same world again, or `undefined`. With the same inputs it goes on tick for tick as if it had never stopped, luck included. The run kept from a staircase or a boss (`checkpoint.ts`) is something else: it brings a party to the start of a floor.

- **The floor is not in it**, only its seed and level and a number made from the floor itself. If a later version generates another floor from that seed, the save is refused instead of putting heroes into walls. An earlier floor that is generated otherwise by now only loses its map, and is as if nobody had been there.
- **Older formats:** format 1 had one boss at most, format 2 has a list of them, format 3 counts the interventions against several together (`foundry.md`), format 4 the floorkeeper's maps, format 5 has the Mend over time and the named chests, format 6 the fourth ability, the ultimate and the potions, format 7 which heroes are the computer's own (`helper`; before that every bot was). All older ones are still read.
- **Refused** is also what has any other `WORLD_FORMAT`, does not match its check number, or holds anything the game could not have made. `WORLD_FORMAT` goes up when the meaning of a field changes; a new, renamed or missing field is refused by itself, and the types do not let one be forgotten in `moment.ts`. Two worlds saved once in each format that is still read, what became of them, and how floors 1 to 10 are made and fought are kept in `packages/sim/test/fixtures`: when a change of the rules makes them go on otherwise, `moment.test.ts` fails and says how to decide between raising the format and writing down the new outcome.
- **Numbers that were lowered since** do not spoil a save: health and resource come back at most as high as they can be now. Fiends and bosses keep the strength they were made with, also a boss in the middle of its fight, until that fight ends.
- **Not in it**, because the world does not know it: what the app keeps beside the world (the player's name, settings, which slots are the healers', whether the game was paused). The bots that stand in remember nothing, a new `HeroWays` is enough for them.
- Only generated floors can be saved. Save between two calls of `step`.
- **Size and time** (2026-12-29, a cloud computer; a phone takes longer): 100 fiends and 10 heroes against a boss on floor 9 are 90 kB and take 1.7 ms to save and 36 ms to restore, for which all floors so far are generated once. The longest seen in whole runs of 3, 6 and 10 heroes was 119 kB. The maps of the floors above are a large part: 38 of the 90 kB.

## Ten heroes and network delay

- Boss and elite warnings are the existing red shapes, only larger; the client draws size and time from `kind` and `radius`. One boss health bar at the top, with the boss's name.
- Gear cards, offers and numbers are shown only to their owner. A glint over a hero who got Epic or better, for the others to see, comes later.
- With 60 ticks of warning, a 200 ms round trip still leaves 48 to step out. Boon picks are reliable messages and cannot be lost; the server picks at 30 s regardless.
- A slow applies in `moveHero`, so it is predicted; a late `self` is eased like other corrections.

## First cut (for the owner's play test) and later

**First cut**, in this order: 1. nine floors with strength table, win/wipe screen, restart, Second wind; 2. boons and camp; 3. gear; 4. three bosses, then the Lantern King; 5. the two new places (tints and 3 props first, fiends 4 to 9 as recoloured base models first). Dev server only: `?floor=N` (1 to 10) starts there, with auto-picked boons and gear; `&puzzle=1` to `5` picks the last boss's puzzle, and in local play `&class=warrior`, `cleric` or `ranger` the class.

**Later:** affixes, sets and named legendary effects, path vote, run length (3, 6, 9 floors) and difficulty for the lead, daily seed, Sorcerer and Rogue boons, biome-specific boss models and sounds, more fiends.

## Acceptance criteria (headless)

1. A floor has 36 (boss floor 16) packs; the stairs down are open from the start, on a boss floor when the boss is beaten.
2. A Mudling with one hero near has 36 health on floor 1; a Bramblet 50 (rounded) on floor 6, a Frostling 95 on floor 9. The first floor of a place has one kind of fiend, the second two, the third three.
3. Camp starts only on a new deepest floor, freezes all timers, ends when all picked or after 1800 ticks (with the merchant when all are done, or after 2700); offers hold 3 different boons with at least 1 of the class, none at 3 stacks.
4. A higher rarity replaces the slot; an equal or lower one adds 10 gold. Nobody can take another's drop. Health never exceeds 252.
5. Each boss follows its cycle; health matches the factor for N = 1 to 10 and rises, never falls, as heroes arrive; killing the boss of floor 10 sets `result = won`. He takes no damage while his shield is up, one window never takes more than a third, and bots solve each of the five puzzles with 1, 6 and 10 heroes.
6. All down sets `wiped`, except that Second wind raises a hero once per floor when the session has 1 or 2.
7. A new run clears floor, gear, boons, gold and stats; a restart from the last boss beaten equals taking the stairs when it fell, any number of times.
8. Same seed and inputs give the same `hashWorld`; 10 heroes and 100 enemies step below 4 ms and fit 1200 bytes.
9. Bot runs, relaxed, casual, damage at every choice, no intervention: parties of 3 to 10 win 40 to 60 percent (#84, #167; measured, not a test). One hero alone: "One hero alone before a boss" in `docs/playtests/m1-balance.md`.
10. Every boss recovers at its rate up to its full health, the King up to the end of his third, and the blow that breaks a third off is never undone.
