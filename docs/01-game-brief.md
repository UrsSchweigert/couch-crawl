# Game brief

Couch Crawl (working title; the name no longer fits, see question Q1) is a run-based isometric action RPG played online in the browser. Up to 10 players join a session by link, each on their own computer with their own view. One player, the admin, owns the session and controls it from an app on their phone. Combat, loot and character builds follow the Diablo formula; each session is a 30 to 45 minute roguelike run. The look is isometric pixel art.

## Concept

A party of 1 to 10 heroes fights through procedurally generated dungeon floors. Every player plays with keyboard and mouse in a desktop browser; nothing is installed. The admin starts the session, invites the others with a link, and plays along. A run ends with a boss kill or a party wipe; unlocks carry over to the next run.

## Design pillars

- **Join in 30 seconds.** Open the invite link, pick a name and a hero, play. No account, no download. Players drop in and out mid-run.
- **One person runs the table.** The admin decides who is in, when the run starts and how hard it is, from the phone, without leaving the fight.
- **Diablo feel, party pace.** Fast kills, loot showers, readable skills, and no menu that stops the other nine players.
- **Chaos that stays readable.** Ten heroes and a hundred monsters must still be legible on a laptop screen.

## Core loop

1. Fight through a floor: clear packs, open chests, find the exit.
2. Loot drops per player and lands in that player's own inventory.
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

## Designing for 10 players online

- **Camera.** Each player's camera follows their own hero. Heroes may be anywhere on the floor; there is no leash. A minimap shows the other heroes in their player colours.
- **Identity.** Each player has a fixed colour ring, a number and a name label.
- **Small parties work too.** 1 to 3 players is the common case and must be fun; 10 is the party mode.
- **Roles matter in a crowd.** Auras, heals and crowd control reward grouping instead of ten solo players.
- **Friendly fire is off.** Party-wide votes (next path, retry) appear in every player's game window.
- **Private screens.** Inventory, item comparison, skill tree and map open as overlays in the player's own window. They never pause the game for anyone.

## Controls

- **Keyboard and mouse.** WASD moves, the mouse aims, left click attacks (hold to auto-attack), keys 1 to 3 fire skills, Space dodges, Q drinks a potion.
- **Aim.** Skills fire towards the mouse cursor.
- **Accessibility.** Rebindable keys, hold-to-attack toggle, colour-blind safe player colours.
- **Gamepads** are not planned for 1.0.

## Admin app

The admin's phone is the session's remote control. It is not a game controller.

- **Session.** Create a session, pair the phone with the admin's own game tab, share the invite link.
- **Lobby.** See who is in, lock the session, remove a player.
- **Run.** Start, pause, restart and end the run; set difficulty; choose the daily seeded run.
- **Purchase.** Buy and restore the full game. The session is unlocked for everyone when the admin owns it.

The game goes on when the phone is locked or offline; only the admin controls are unavailable until it is back.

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
| Platforms | Web game in desktop browsers; admin app on iPhone and Android |

Out of scope for 1.0: PvP, playing on phones or tablets, gamepads, built-in voice chat, trading economy, public matchmaking (sessions are invite-only).
