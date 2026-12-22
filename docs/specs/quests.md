# Quests (issue #49): the framework, Free the Fifty, The Sealed Doors

The team lead ticks up to two quests on the admin page, and the way down gets something extra to do together: fifty prisoners to let out, and old doors whose keys have to be found and matched. One player holds the winch while another opens the cage; one reads a lock while another holds the key. A quest never blocks the way down, and a failed one costs only its reward.

Extends `run.md`. Units: ticks (60 per second), world units.

## Rules for every quest

- **A quest is a list of nodes**: things on a floor that are used by standing within 48 of them, in sight. No key press, no click. Some need a key, a partner spot or an earlier node.
- Each tick adds 1 work per living hero there, at most 3. With nobody there it drains by 1. A ring fills, as for a revive.
- Finished nodes and found keys are part of the run: they survive going down and back up. Half-done work does not.
- Nodes have no collision and change no wall, door, stairs or boss. Downed and away heroes do nothing.
- Everything works with 1 to 10 heroes. "Alone" below means only one hero is standing and steered.
- **Admin page:** "Quests (from the next start)", at most two, off by default. Local play: `?quests=fifty,doors`.

| Quest | Admin text |
| --- | --- |
| Free the Fifty | "Free fifty prisoners over nine floors. Keys come from the big fiends." |
| The Sealed Doors | "Three sealed doors. Find the keys that fit, and turn them together." |

## Quest 1: Free the Fifty

| Floor | Plain cage | Winch cage | Prisoners |
| --- | --- | --- | --- |
| 1 to 8, each | 2 prisoners | 3 prisoners | 5 |
| 9 | 2 prisoners | 8 prisoners | 10 |

- **Keys.** Every elite beaten adds one to the party's key ring (nothing to pick up), until keys plus opened cages reach 18. Keys are kept between floors. A floor has 5 elite packs, a boss floor 2. The minimap marks elite packs not yet met while cages outnumber keys.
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
| Key found | "A key! You have {k}." |
| Cage opens | "Thank you! {n} of 50 are free." |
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
| Key taken | "You have the {mark} key." |
| Near a lock, no key held | "This lock wants the {mark} key. Tell the others!" |
| Near a lock, holding the wrong one | "Your {mark} key does not fit here." |
| Near a lock, right key | "It fits! Now both locks at once." |
| Door opens | "The door swings open. Somebody left presents." |
| Third door | "All three doors are open. Nobody remembers who locked them." |
| Tracker | "Sealed Doors: {d} of 3 · you hold: {mark or nothing}" |

## What players see

- Tracker under the goal line, for everybody, one line per active quest. Clicking it walks the own hero to the nearest useful node on this floor (the usual mouse way); else "Nothing to do here."
- Minimap: a small mark for every open cage, winch, key and lock of the floor, from arrival.
- Banners for 3 s, one at a time; near-lines only on that player's screen. End screen: "Prisoners freed: 45 of 50", "Sealed doors: 2 of 3".
- **Ten heroes:** nodes are flat or slim, gold and white only, drawn under figures; a carried key is a small sign by the holder's name. Nothing pauses.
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

## Protocol (next version, 24 if the merchant ships first) and client

| Message | Change |
| --- | --- |
| admin (new) | `{type:"quests", mask: 0..3}` |
| `state` | adds `quests`, what the lead has ticked |
| `floor` | adds `quests`, `questDone`, `questWork: [quest, node, part, tenths][]`, `cageKeys`, `keyHolder`, `elitesAhead: number[]` (pack indexes) |
| `summary` | adds `quests: [quest, done, total][]` |

The decoder checks all ranges; snapshot and inputs are unchanged. `Session` keeps the mask across restarts. Client: `questView.ts`, `questText.ts` (all texts, ready for German), tracker in `placeView.ts`, `MouseControl.walkTo(point)`; admin `panel.ts`, `client.ts`.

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
