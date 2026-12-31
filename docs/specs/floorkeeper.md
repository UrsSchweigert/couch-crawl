# The floorkeeper at the stairs down (issue #169)

The owner, 2026-12-31: "on stairs down: tell the players what they missed? maybe an NPC - floorkeeper that tells them and sells a map for 10% of gold that puts everything on the mini map?"

An old caretaker stands by the stairs down of floors 1 to 9. Whoever comes near hears what is still on the floor, and can propose his map of it. With more than half of the party agreeing it is bought from the party's gold, and all of it is on the minimap and the large map. Nobody has to: going down never asks for it.

## Rules

- **Where he stands:** 120 to 170 from the middle of the stairs, behind them as one looks at them where there is room, clear of walls, barrels, traps, shrines and the things of quests and secrets. Use beside him never means the stairs, a door or a shrine. He is in nobody's way: one can walk through him, and fiends do not care about him. On floors 3, 6 and 9 he comes once the boss has fallen. None in the village and in the halls.
- **Near** is within 70 of him.
- **What he counts:** the secret, things of the quests that are switched on (two that are used together are one; elites that carry a key count; favours for a boss that has fallen do not), shrines not used, and gold and potions on the ground. Not gear: it flies to its owner after 8 seconds or when the party leaves, so nobody misses it, and other players' gear is none of one's business. Not unbroken barrels: there may be nothing in them, and they can be seen.
- **The price** is a tenth of the party's gold, rounded up, at least 1. It follows the pot until it is bought.
- **The vote** is that of the camp merchant (`merchant.md`): one of those near him proposes it, the others agree from wherever they are, more than half of those at the controls buy it. Alone: at once. When nobody is near him any more, it is no longer up for the vote.
- **Once for each floor.** It lasts: whoever comes back up still has the map, and he does not sell it again. A run that is saved and taken up again keeps it.
- **What the map shows:** the places of the quests at once instead of after ten minutes, the "?" of the secret at once instead of after five, and every shrine, coin and potion that is left, on explored ground or not. What is taken goes from the map.
- With nothing left he says so and sells nothing. With an empty pot he names the price.

## On the page, the phone and in the app

- **The figure** (`tools/blender/keeper.py`, page `keeper`): an old caretaker in a flat cap and a dust-brown coat, with a scarf, a bunch of keys, a rolled map under his belt and a broom, rendered in Blender at no cost. He breathes in four pictures, takes the light of the floor and has a shadow. Never quite dark, so that he is found; see-through where he hides the own hero. His name stands over him.
- **The panel** (`#keeper`, `keeperText.ts`) at the top of the game: what is left, the price, and the button. For who is near him, and for everybody while his map is up for the vote. It says who proposed it, and how many have agreed; a yes can be taken back.
- **Buying:** the button, E twice, or two clicks on him; on a phone the button with words, "Buy the map". A click from afar walks up to him. One press of E never spends gold, for the sign of the stairs asks for the same key: the first makes the button say "press E again" for 5 seconds, the second buys, proposes or agrees, if it comes at least 0.4 seconds later. The button, E and the click do nothing in the first second after the offer is there or one has walked up to him, so that the price can be read and no click of a fight says yes. Of several things in reach the stairs, a shrine and then he come first.
- **Marks:** things of the quests and shrines as rings and the secret as "?", as always; what lies on the ground as small spots, gold for gold, red for potions; none for gear.

| English | German |
| --- | --- |
| The Floorkeeper | Der Treppenwart |
| Still on this floor: 1 secret, 3 things for the quests, 1 shrine, 4 bits of loot. | Noch auf dieser Ebene: 1 Geheimnis, 3 Sachen für die Quests, 1 Schrein, 4 Stück Beute. |
| Nothing left on this floor. Mind the step. | Auf dieser Ebene ist nichts mehr. Vorsicht, Stufe. |
| My map shows where. It costs 12 gold. | Meine Karte zeigt, wo. Sie kostet 12 Gold. |
| My map shows where. It costs 1 gold, and you have none. | Meine Karte zeigt, wo. Sie kostet 1 Gold, und ihr habt keins. |
| Jonas wants to buy the floorkeeper's map: 12 gold | Jonas will die Karte des Treppenwarts kaufen: 12 Gold |
| You want to buy his map of this floor: 12 gold | Du willst seine Karte dieser Ebene kaufen: 12 Gold |
| You said yes: 2 of 3 | Dein Ja: 2 von 3 |
| Buy the map (press E again) | Karte kaufen (nochmal E drücken) |
| It is all on your map. | Alles steht auf eurer Karte. |
| Buy the map / Propose the map / Yes: 2 of 3 / Take back | Karte kaufen / Karte vorschlagen / Ja: 2 von 3 / Zurückziehen |

## Sim, protocol, client

| Where | What |
| --- | --- |
| `sim/keeper.ts` | `keeperSpot(room)`, worked out from the floor and no part of `Room`, so floors and older saves are what they were; `whatIsLeft`, used by server and client alike; `mapPrice` |
| `sim/merchant.ts` | `Ware.FloorMap` (6), the only ware sold on the floor; `stepShop` once a tick |
| `World.floorMaps` | One bit for every floor whose map was bought, in the hash, in `WORLD_FORMAT` 4 and `RUN_FORMAT` 3; formats before are still read, without maps |
| `keeperView.ts`, `keeperMarks.ts` | The figure, the panel and the marks; the count comes from `whatIsLeft` with what the client knows |
| Protocol 53 | `floor` has `floorMap`; `questMarks` and the secret's `hint` are true with it. The wish goes with the message `shop` that was there |

## Acceptance criteria

1. Over 150 seeds he has a clear place on each of floors 1 to 9, further from the stairs than the two reaches together.
2. The list has what is still there, and each only once.
3. The price is a tenth, rounded up, at least 1; it is taken once, also with late and doubled messages, and after the stairs down and up again.
4. Only somebody near him can propose it, and never in a camp; nothing of the barrow is sold here.
5. Marks for all that he counts are on the minimap and the large map once it is bought.
