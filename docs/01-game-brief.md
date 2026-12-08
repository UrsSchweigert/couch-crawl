# Game brief

Couch Crawl (working title) is a run-based isometric action RPG for the living room: one shared TV screen, up to 10 players, and every player's iPhone as controller and private inventory screen. Combat, loot and character builds follow the Diablo formula; each session is a 30 to 45 minute roguelike run. The look is isometric pixel art.

## Concept

A party of 1 to 10 heroes fights through procedurally generated dungeon floors on one TV. Everyone watches the same screen. Each player holds an iPhone that is their gamepad, health bar, inventory and skill tree. A run ends with a boss kill or a party wipe; unlocks carry over to the next run.

## Design pillars

- **Join in 30 seconds.** Scan the QR code on the TV, pick a hero, play. Players drop in and out mid-run.
- **Eyes on the TV.** Combat is playable without looking at the phone. The phone is for the quiet moments: loot, builds, shopping.
- **Diablo feel, party pace.** Fast kills, loot showers, readable skills, and no menu that stops the other nine players.
- **Chaos that stays readable.** Ten heroes and a hundred monsters must still be legible from the couch.

## Core loop

1. Fight through a floor: clear packs, open chests, find the exit.
2. Loot drops per player and appears on that player's phone.
3. Between floors, a 60-second camp: equip, spend skill points, trade, vote on the next path.
4. Every third floor ends in a boss. After the final boss, or a wipe, the run ends.
5. Run rewards unlock classes, skills, starting items and cosmetics for future runs.

## Mechanics taken from the genre

| System | How it works here |
| --- | --- |
| Classes | 5 at launch: Warrior, Ranger, Sorcerer, Cleric, Rogue. Each has a basic attack, 3 active skills, a dodge and a passive tree. |
| Loot | Colour-coded rarity (common to legendary), random affixes, set items. Loot is personal, so nobody steals drops. |
| Builds | Skill runes and item affixes combine into builds within a single run. |
| Enemies | Packs with elite modifiers, champions, floor bosses. Count and health scale with the number of heroes near the pack, so a split party stays playable. |
| Resources | Health, one class resource, potions on cooldown. |
| Death | A downed hero can be revived by a teammate. The run ends when all are down. |
| Meta progression | Account level, class unlocks, a stash of a few items carried between runs. |

The game borrows genre mechanics only. Names, art, story, item names and UI must be original. Never copy names, text, art or UI from Diablo or any other game.

## Designing for 10 players on one screen

- **Camera.** Heroes may be anywhere on the floor; there is no leash. One shared camera frames every hero and zooms out freely as the party spreads, down to a readable limit. Beyond that limit the main view follows the largest group, and each far-away hero or group gets a small inset window on the TV. If there are more split-off groups than insets fit, the view switches to a map-style overview with bold hero icons in player colours. Rooms are sized so a whole room fits at readable zoom.
- **Identity.** Each player has a fixed colour ring and number, repeated on their phone.
- **Small parties work too.** 1 to 3 players is the common case and must be fun; 10 is the party mode.
- **Roles matter in a crowd.** Auras, heals and crowd control reward grouping instead of ten solo players.
- **Friendly fire is off.** Party-wide votes (next path, retry) run on the phones.

## Phone controller

- **Combat layout.** Floating stick under the left thumb. Right side: large attack button (hold to auto-attack), 3 skills, dodge, potion.
- **Aim assist.** Skills target the nearest enemy in the facing direction, so no second stick is needed.
- **Haptics as feedback.** Distinct taps for hit taken, low health, skill ready, legendary drop.
- **Private screen.** Inventory, item comparison, skill tree, map and shop open on the phone without pausing the TV.
- **Voice.** Push-to-talk button; see the system design for routing.
- **Accessibility.** Left-handed layout, button size options, hold-to-attack toggle, colour-blind safe player colours.

## Scope for version 1.0

| Item | Launch target |
| --- | --- |
| Classes | 5 |
| Biomes | 3, each with 3 floors and a boss |
| Enemy types | About 30, plus elite modifiers |
| Items | About 200 base items, 60 affixes, 6 sets |
| Run length | 30 to 45 minutes |
| Modes | Co-op campaign run, daily seeded run |
| Languages | English, German at launch |
| Platforms | Web app on the TV as host; iPhone app as controller |

Voice chat over the phones is in scope. Remote play across households, which voice chat mainly serves, is an open decision. Out of scope for 1.0: PvP, Android controllers, trading economy.
