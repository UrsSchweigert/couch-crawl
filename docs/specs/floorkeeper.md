# The floorkeeper at the stairs down (issues #169 and #172)

The owner, 2026-12-31: "on stairs down: tell the players what they missed? maybe an NPC - floorkeeper that tells them and sells a map for 10% of gold that puts everything on the mini map?"

The owner, 2027-01-01 (#172): "can you have the floorkeeper also offer the map for the next floor? minimap shall show done and todo secrets/quest locations"

An old caretaker stands by the stairs down of floors 1 to 9. Whoever comes near hears what is still on the floor, and can propose his map of it. With more than half of the party agreeing it is bought from the party's gold, and all of it is on the minimap and the large map. He sells the map of the next floor as well, in the same way. Nobody has to: going down never asks for it.

## Rules

- **Where he stands:** 120 to 170 from the middle of the stairs, behind them as one looks at them where there is room, clear of walls, barrels, traps, shrines and the things of quests and secrets. Use beside him never means the stairs, a door or a shrine. He is in nobody's way: one can walk through him, and fiends do not care about him. On floors 3, 6 and 9 he comes once the boss has fallen. None in the village and in the halls.
- **Near** is within 70 of him.
- **What he counts:** the secret, things of the quests that are switched on (two that are used together are one; elites that carry a key count; favours for a boss that has fallen do not), shrines not used, and gold and potions on the ground. Not gear: it flies to its owner after 8 seconds or when the party leaves, so nobody misses it, and other players' gear is none of one's business. Not unbroken barrels: there may be nothing in them, and they can be seen.
- **The price** is a tenth of the party's gold, rounded up, at least 1. It follows the pot until it is bought.
- **The vote** is that of the camp merchant (`merchant.md`): one of those near him proposes it, the others agree from wherever they are, more than half of those at the controls buy it. Alone: at once. When nobody is near him any more, it is no longer up for the vote.
- **Once for each floor.** It lasts: whoever comes back up still has the map, and he does not sell it again. A run that is saved and taken up again keeps it.
- **What the map shows:** the places of the quests at once instead of after ten minutes, the "?" of the secret at once instead of after five, and every shrine, coin and potion that is left, on explored ground or not. What is taken goes from the map.
- With nothing left he says so and does not sell the map of this floor. With an empty pot he names the price.

## The map of the next floor (#172)

- **A purchase of its own:** a tenth of what is in the pot at that moment, a vote of its own, once for each floor. Both maps can be up for the vote at the same time; whoever wants both pays a tenth and then a tenth of the rest. He sells it as well where this floor has nothing left.
- **Down there** everything he knows is marked from the first moment: the places of the quests, the "?" of the secret and the shrines. The floorkeeper of that floor then has only the map of the one after it to sell.
- **What a floor nobody has been on can show:** it is made from the seed of the run, so its secret, its cages, doors, keys and steps, the elites with keys and its shrines are known (as many shrines as stand for a party of this size). **No loot:** gold and potions come from fights and barrels and do not exist yet. They are marked there as they fall, as with any map of a floor.
- **Of a floor the party has been on**, and come back up from, he counts what is still to do there. Loot left lying is gone, and elites come back only on the lowest floor there has been. With nothing to show he does not offer it.
- **"You have my map of the next floor"** is said to who stands by him, from the purchase until the party leaves the floor. Who comes back up later hears nothing of it: he does not offer that map again, and its marks are down there.
- **In the app without the full game** (`solo-app.md`, "The purchase") he does not offer the map of a floor that has to be bought first: on floor 2 there is only the map of this floor until the purchase, and both from that moment.
- **Floors 1 to 8.** Below floor 9 is the Lantern King's hall: nothing to look for.

## Done and still to do (#172)

On the minimap and the large map, for everybody:

| Mark | What | When |
| --- | --- | --- |
| A tick, white | A cage opened, a sealed door opened, a step of a favour done | From the moment it is done, explored or not, also on coming back |
| A tick, gold | The secret is found | The same |
| A ring, white or gold | A place of the quests still to do; gold: an elite with a key | After ten minutes on the floor, or at once with its map |
| A "?", gold | The secret, not found yet | After five minutes on the floor, or at once with its map |

- The shape says it, not the colour: a tick has a dark edge and is as large as a ring, so that it can be told on a phone and by who sees colours badly.
- What belongs together (a cage and its winch, two locks) has one tick.
- A key to a sealed door gets no tick: it is a thing that comes and goes. Its ring goes when somebody takes it, and the door gets the tick.
- A favour for a boss that has fallen without it gets none: it is neither done nor to do.

## On the page, the phone and in the app

- **The figure** (`tools/blender/keeper.py`, page `keeper`): an old caretaker in a flat cap and a dust-brown coat, with a scarf, a bunch of keys, a rolled map under his belt and a broom, rendered in Blender at no cost. He breathes in four pictures, takes the light of the floor and has a shadow. Never quite dark, so that he is found; see-through where he hides the own hero. His name stands over him.
- **The panel** (`#keeper`, `keeperText.ts`) at the top of the game: what is left, and for each of his maps the price and a button. For who is near him, and for everybody while one of his maps is up for the vote; who is elsewhere sees only the map that is asked about. It says who proposed it, and how many have agreed; a yes can be taken back.
- **Buying:** the button, E twice, or two clicks on him; on a phone the button with words, "Buy the map". A click from afar walks up to him. One press of E never spends gold, for the sign of the stairs asks for the same key: the first makes the button say "press E again" for 5 seconds, the second buys, proposes or agrees, if it comes at least 0.4 seconds later. The button, E and the click do nothing in the first second after the offer is there or one has walked up to him, so that the price can be read and no click of a fight says yes. Of several things in reach the stairs, a shrine and then he come first.
- **The sign at the stairs stays readable:** the panel is low, with each button beside its words, and for who stands by him a caption of the story waits, its time standing still, until they walk away. Both at once reached down to the sign. Not a boss's lines: they come at once, above the panel, since the floorkeeper appears just as a boss has fallen and its last words would be lost on going down. Who only sees the vote from elsewhere gets every caption.
- **Two maps, one key:** E, a click on him and a phone's button with words are for the map of this floor first, and for the next floor's once the first is bought, agreed to or not to be had. The other one has its button in the panel, also on a phone. Whenever one of the buttons comes to mean something else, both wait for the second in which nothing is bought, and E has to be pressed twice again.
- **Marks:** things of the quests and shrines as rings and the secret as "?", as always, and ticks for what is done; what lies on the ground as small spots, gold for gold, red for potions; none for gear.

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
| My map of the next floor costs 12 gold. | Meine Karte der nächsten Ebene kostet 12 Gold. |
| My map of the next floor costs 1 gold, and you have none. | Meine Karte der nächsten Ebene kostet 1 Gold, und ihr habt keins. |
| Jonas wants to buy the floorkeeper's map of the next floor: 12 gold | Jonas will die Karte des Treppenwarts von der nächsten Ebene kaufen: 12 Gold |
| You want to buy his map of the next floor: 12 gold | Du willst seine Karte der nächsten Ebene kaufen: 12 Gold |
| You have my map of the next floor. | Meine Karte der nächsten Ebene habt ihr. |
| Buy the next map / Propose the next map | Nächste Karte kaufen / Nächste Karte vorschlagen |
| Bought: Next Floor's Map for everybody, 12 gold. Pot: 106. | Gekauft: Karte der nächsten Ebene für alle, 12 Gold. Kasse: 106. |
| Buy the map / Propose the map / Yes: 2 of 3 / Take back | Karte kaufen / Karte vorschlagen / Ja: 2 von 3 / Zurückziehen |

## Sim, protocol, client

| Where | What |
| --- | --- |
| `sim/keeper.ts` | `keeperSpot(room)`, worked out from the floor and no part of `Room`, so floors and older saves are what they were; `whatIsLeft`, used by server and client alike; `mapPrice`; `leftBelow`, from the floor below made once for each floor (some milliseconds, when the first hero comes near him); `doneSpots` and `secretDone` for the ticks |
| `sim/merchant.ts` | `Ware.FloorMap` (6) and `Ware.NextMap` (7), the only wares sold on the floor; `stepShop` once a tick |
| `World.floorMaps` | One bit for every floor whose map was bought, there or from above: the next floor's sets the bit of that floor, so saves are what they were. In the hash, in `WORLD_FORMAT` 4 and `RUN_FORMAT` 3; formats before are still read, without maps |
| `keeperView.ts`, `keeperMarks.ts` | The figure, the panel and the marks; the count comes from `whatIsLeft` with what the client knows |
| Protocol 53 | `floor` has `floorMap`; `questMarks` and the secret's `hint` are true with it. The wish goes with the message `shop` that was there |
| Protocol 57 | Nothing but the number of the new ware: an older page does not know its name |

## Acceptance criteria

1. Over 150 seeds he has a clear place on each of floors 1 to 9, further from the stairs than the two reaches together.
2. The list has what is still there, and each only once.
3. The price is a tenth, rounded up, at least 1; it is taken once, also with late and doubled messages, and after the stairs down and up again.
4. Only somebody near him can propose it, and never in a camp; nothing of the barrow is sold here.
5. Marks for all that he counts are on the minimap and the large map once it is bought.
6. The next floor's map is sold once, on floors 1 to 8, also where this floor is empty, and not where the one below has nothing to show; on arrival its quests and its secret are told at once, and it is not sold again there.
7. What is done has its tick from that moment, without any map; what is still to do is not given away earlier than before.
