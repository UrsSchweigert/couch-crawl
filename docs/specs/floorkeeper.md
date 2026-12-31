# The floorkeeper at the stairs down (issue #169)

The owner, 2026-12-31: "on stairs down: tell the players what they missed? maybe an NPC - floorkeeper that tells them and sells a map for 10% of gold that puts everything on the mini map?"

An old caretaker stands by the stairs down of floors 1 to 9. Whoever comes near hears what is still on the floor, and can propose his map of it. With more than half of the party agreeing it is bought from the party's gold, and all of it is on the minimap and the large map. Nobody has to: going down never asks for it.

## Rules

- **Where he stands:** 120 to 170 from the middle of the stairs, behind them as one looks at them where there is room, clear of walls, barrels, traps, shrines and the things of quests and secrets. Use beside him never means the stairs. He is in nobody's way: one can walk through him, and fiends do not care about him. On floors 3, 6 and 9 he comes once the boss has fallen. None in the village and in the halls.
- **Near** is within 70 of him.
- **What he counts:** the secret, things of the quests that are switched on (two that are used together are one; elites that carry a key count; favours for a boss that has fallen do not), shrines not used, chests with gear, and gold and potions on the ground. Not unbroken barrels: there may be nothing in them, and they can be seen.
- **The price** is a tenth of the party's gold, rounded up, at least 1. It follows the pot until it is bought.
- **The vote** is that of the camp merchant (`merchant.md`): one of those near him proposes it, the others agree from wherever they are, more than half of those at the controls buy it. Alone: at once. When nobody is near him any more, it is no longer up for the vote.
- **Once for each floor.** It lasts: whoever comes back up still has the map, and he does not sell it again. A run that is saved and taken up again keeps it.
- **What the map shows:** the places of the quests at once instead of after ten minutes, the "?" of the secret at once instead of after five, and every shrine, chest, coin and potion that is left, on explored ground or not. What is taken goes from the map.
- With nothing left he says so and sells nothing. With an empty pot he names the price.

## Sim, protocol, client

| Where | What |
| --- | --- |
| `sim/keeper.ts` | `keeperSpot(room)`, worked out from the floor and no part of `Room`, so floors and older saves are what they were; `whatIsLeft`, used by server and client alike; `mapPrice` |
| `sim/merchant.ts` | `Ware.FloorMap` (6), the only ware sold on the floor; `stepShop` once a tick |
| `World.floorMaps` | One bit for every floor whose map was bought, in the hash, in `WORLD_FORMAT` 4 and `RUN_FORMAT` 3; formats before are still read, without maps |
| Protocol 53 | `floor` has `floorMap`; `questMarks` and the secret's `hint` are true with it. The wish goes with the message `shop` that was there |

## Acceptance criteria

1. Over 150 seeds he has a clear place on each of floors 1 to 9, further from the stairs than the two reaches together.
2. The list has what is still there, and each only once.
3. The price is a tenth, rounded up, at least 1; it is taken once, also with late and doubled messages, and after the stairs down and up again.
4. Only somebody near him can propose it, and never in a camp; nothing of the barrow is sold here.
5. Marks for all that he counts are on the minimap and the large map once it is bought.
