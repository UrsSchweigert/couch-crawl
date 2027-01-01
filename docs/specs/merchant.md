# The camp merchant (issue #51)

At every camp Mrs. Tallow is there with her barrow. Anybody can point at a ware and say "shall we?", everybody sees what it is, for whom and what it costs, and with more than half agreeing it is bought from the party's gold. Nobody has to buy anything, and the camp never waits longer than 45 seconds.

Built on 2026-12-22; wares 4 and 5 came with the quests (#49), ware 3 waits for #43. What differs from the first draft is under "As built".

The floorkeeper by the stairs down sells his maps, of this floor and of the next, with the same vote, but on the floor: `floorkeeper.md`.

Extends `run.md` (camp, gold). Units: ticks (60 per second). Gold stays **one shared pot**, as today.

## What a run earns (from `loot.ts`, `gear.ts`, `floor.ts`)

| Source | Gold |
| --- | --- |
| Barrel or crate, 30% | 5 to 20, mean 12.5 |
| Barrel or crate, 10% gear | 10 if it is no better than what the breaker wears |
| Elite (1 piece) and boss (2 pieces) per hero within 480 | 10 for each piece that is no better |

A normal floor gives **492 gold** on average if everything on it is broken (100 seeds, one hero).

**Measured with bots**, 10 whole runs for each size, without buying. Casual bots break hardly any barrel by themselves, so they were told to go for half of those they see (`--loot 50`), which breaks 27 to 35%. How many people break is not known: this share is an assumption.

| Heroes (N) | 1 | 3 | 6 | 10 |
| --- | --- | --- | --- | --- |
| Gold from barrels and crates | 946 | 1132 | 1162 | 1304 |
| Gold for gear nobody needed | 570 | 1195 | 2049 | 3043 |
| Run total | 1516 | 2327 | 3211 | 4347 |
| Per camp (9 camps) | 168 | 259 | 357 | 483 |

**With buying**, at the prices below; the bots want one polish (the cheapest), then the wick, then the soup:

| Heroes (N) | 1 | 3 | 6 | 10 |
| --- | --- | --- | --- | --- |
| Income of a run | 1642 | 2347 | 3294 | 4165 |
| Spent | 1548 | 2294 | 3248 | 4090 |
| Wares a camp (of 3) | 2.1 | 2.2 | 2.4 | 2.3 |
| Camps with soup / wick / polish, % | 71 / 79 / 58 | 59 / 69 / 88 | 64 / 72 / 100 | 49 / 83 / 100 |

The first prices (soup 30 + 10 N, wick 60 + 10 N) left ten heroes with 2.9 of 3 wares in every camp, so there was nothing to choose. The runs used `--safe`, where the last one standing takes no damage: they measure gold, not whether the wares make the game too easy.

```
npx tsx tools/playtest/runs.ts --runs 10 --sizes 1,3,6,10 --safe --loot 50 [--shop]
```

## Wares

| No. | Name | Price | N = 1 / 3 / 6 / 10 | Effect | Card text |
| --- | --- | --- | --- | --- | --- |
| 0 | Barrow Soup | 20 + 15 N | 35 / 65 / 110 / 170 | Everybody: +20% maximum health (cap 252 holds), damage and healing on this floor | "Hot soup all round. 20% more health, damage and healing until the next stairs." |
| 1 | Spare Wick | 50 + 25 N | 75 / 125 / 200 / 300 | One extra revive for the floor: the first who would stay down gets up after 4 s with 40% | "One of you gets up again without help. Once." |
| 2 | Mend and Polish | by new rarity | | A **chosen hero's** lowest gear slot rises two rarities, for good; to legendary only from epic (ties: weapon, armour, charm) | "{name}'s {slot} becomes {rarity}." |
| 3 | Chalk Note | 40 | | Secret hint (#43): the secret's line and minimap "?" for everybody | "Somebody scribbled where the secret is." |
| 4 | Spare Cage Key | 60 | | Quest clue or ingredient (#49), Free the Fifty: one key | "Fits a cage. Do not ask where she got it." |
| 5 | Door Rubbing | 40 | | #49, Sealed Doors: marks this place's two right keys on the minimap (from the tenth minute on a floor) | "Shows which keys the door wants." |

| Polish to | Common | Fine | Rare | Epic | Legendary |
| --- | --- | --- | --- | --- | --- |
| Price | 20 | 40 | 80 | 140 | 220 |

Until 2026-12-31 the soup gave 15% health only, polish one rarity at 30, 50, 100, 180 and 300 gold. After the first session the owner wanted much more power for gold (#166).

- A typical camp affords about two of soup, wick and one polish.
- Wares 0, 1, 3, 4, 5: once per camp. Polish: once per hero per camp.
- Cards 3 to 5 appear only when their feature exists and applies. Until secrets and quests are built they are data entries that are never offered.
- The natural Second wind (1 or 2 heroes) is used before the Wick.

## Proposing and buying

- Under the boon cards: "Mrs. Tallow's barrow · pot: {gold} gold", the ware cards, and a button "Done".
- **Click a card to propose it.** Polish first asks "For whom?" with the party's names.
- Everybody sees on the card: "{proposer} proposes this for {everybody or name}: {price} gold", a button "Yes", and "{yes} of {needed}".
- **Bought when more than half of the steered heroes have said yes** (the proposer counts), as on the stairs. Alone: at once. Two: both.
- One proposal per card. Another target replaces it and clears its votes. A yes can be taken back.
- On purchase, a line for everybody for 4 s: "Bought: {ware} for {name or everybody}, {price} gold. Pot: {rest}."
- A card that cannot be bought is greyed with the reason: "The pot needs {n} more", "Bought", "All {name}'s gear is legendary".
- Greeting, once per run: "Mrs. Tallow: Gold is no use in a pocket, dears. Have some soup."
- Mouse does everything. Keys 4 to 9 propose or say yes; 0 is Done.
- The camp ends when every hero who is not away has picked a boon and pressed Done, or after 2700 ticks (1800, as now, if nothing is affordable at its start). "Done" is automatic when nothing can be bought. Open proposals lapse.

**Ten heroes and delay.** At most six cards, one proposal each, so ten people cannot flood the panel. Nothing is added to the game view. The server counts and buys; price and pot are checked at the deciding yes, and a repeated message does nothing.

## Sim, protocol, client

| Where | Change |
| --- | --- |
| `World` | `proposals {ware, by, target, yes (slot mask)}[]`, `bought {ware, target, price}[]` (this camp), `soup`, `wick` (this floor) |
| `Hero` | `shopped` |
| `sim/merchant.ts` (new) | `WARES {id, price(world, target), available(world, target), apply(world, target)}`, `propose`, `vote`, `doneShopping` |
| `boons.ts` | `stepCamp` waits for `shopped`; a late joiner is done |
| `resetRoom` | clears all of the above before `startCamp` |
| `strength.ts`, `revive.ts` | `maxHealth` takes the soup; `hasSecondWind` also true while `wick`, which is used up on standing (needs `spawnPacks`) |
| `hashWorld` | mixes all new state |
| Protocol 23 (as drafted) | client `{type:"shop", act: "propose", "yes", "no" or "done", ware, target}` with `decodeShopMessage`; `floor` adds `proposals`, `bought`, `soup`, `shopped: mask` |
| `Session` | ignores `shop` in a pause; votes of those who leave or are away do not count |
| Client | `campView.ts` barrow row, `coin` sound on a purchase; local play calls the sim directly |
| Bots | propose the first affordable of 2, 1, 0; say yes to everything; then Done |

No new randomness. Snapshot unchanged.

## As built

- The `floor` message carries one object `shop`: `offers` (ware, target, price, and for polish the slot and its new rarity), `proposals`, `bought`, `shopped` and `needed`. The server sends the offers, because a client does not know the gear of the others.
- There is no `World.soup`: `bought` says it was served, `Hero.soup` applies it. Going up the stairs ends soup and wick too.
- A vote also counts anew every tick: if somebody drops out and those left are more than half for it, it is bought.
- Whoever takes back their own proposal hands it to somebody else who said yes; with nobody left it is gone. Votes and polish of a hero who leaves are forgotten.
- With the wick, only the hero who will get it is told that they get up.
- "Yes" cannot be taken back with the same click: there is a small "Take back" below the card, and "Somebody else" for another target. A card that has just come to mean something else takes no click for 0.4 s.
- Alone the cards say "Buy", and polish asks nothing. The line about the last purchase is shown over the game if the camp ends with it.
- In a low window (a phone held sideways; with more than three wares any up to 960 pixels high) the letters are small and the boon cards make room once one is picked. An opened chat stays above the camp; from 960 pixels of width on, the camp moves over for it.
- Bots in local play count as away and are not asked.

## Build order

1. Count gold per floor and source with bots (1, 3, 6, 10 heroes, 10 seeds); correct the income table.
2. Sim and tests. 3. Protocol and session. 4. Camp panel. 5. Bot run with buying; adjust prices so a camp affords about two wares. 6. Wares 3 to 5 with #43 and #49.

## Acceptance criteria (headless)

1. With 1, 2, 3 and 10 heroes a purchase happens at 1, 2, 2 and 6 yes votes, never earlier; away heroes do not count.
2. It takes exactly the price; it is refused outside a camp, when the pot is short, twice for one card (polish: per hero) or for an unavailable ware. The pot never goes below 0.
3. Soup raises maximum and current health (never above 252) and ends at the next floor. Polish raises the chosen hero's lowest slot by two and stays.
4. The wick raises one hero once, among 6, and prevents a wipe until used. With 1 hero, second wind goes first.
5. With an empty pot a camp behaves as today. Otherwise it ends when all are done, and always by 2700 ticks.
6. Messages round-trip and refuse bad values; same seed and inputs give the same `hashWorld`.
7. Over 100 seeds, all containers of a normal floor broken yield on average 300 to 500 gold; a bot run reports income and spending per party size.
