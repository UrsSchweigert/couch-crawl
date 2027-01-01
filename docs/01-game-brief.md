# Game brief

Wickwardens (called Couch Crawl until 2026-12-24, a name that internal parts keep) is a run-based isometric action RPG played online in the browser. Up to 10 players join a session by link, each on their own computer with their own view. One player, the team lead, books the session and controls it from a phone. Combat, loot and character builds follow the Diablo formula; each session is a 90 to 120 minute roguelike run. The look is an isometric toy diorama: stylised 3D rendered to sprites, warm torch light, and rooms that feel alive.

The game is made for team building in distributed teams: a team lead in a large company is the admin, the team members are the players, and many of them do not usually play games (see the business proposal).

## Concept

A party of 1 to 10 heroes fights through procedurally generated dungeon floors; the bosses take at least two. Every player plays with the keyboard in a desktop browser; nothing is installed. The team lead starts the session, invites the team with a link, and plays along. A run ends with a boss kill or a party wipe. The game runs on a server, so everyone plays under the same conditions and nobody's laptop carries the session.

## Design pillars

- **Join in 30 seconds.** Open the invite link, enter a name, pick a hero, play. No account, no download. Players drop in and out mid-run.
- **One person runs the table.** The team lead decides who is in, when the run starts and how hard it is, from the phone, without leaving the fight.
- **Anyone can play.** A colleague with no gaming experience and a trackpad is useful within two minutes. Depth is there for those who want it.
- **Fits a meeting slot.** A full run takes 90 to 120 minutes, the story quests included.
- **The team wins together.** Roles, revives and shared goals matter more than individual skill; nobody is singled out for playing badly.
- **One tab is the whole event.** Voice chat is built in, so the team needs no separate call.
- **Diablo feel, party pace.** Fast kills, loot showers, readable skills, and no menu that stops the other nine players.
- **Chaos that stays readable.** Ten heroes and a hundred monsters must still be legible on a laptop screen.

## Core loop

1. Fight through a floor: clear packs, open chests, find the exit.
2. Loot drops per player and lands in that player's own inventory.
3. Between floors, a 60-second camp: equip, spend skill points, trade, vote on the next path.
4. Every third floor ends in a boss. After the final boss, or a wipe, the run ends.
5. Everything is available from the first minute: all classes and all content. Nothing has to be unlocked, because a team may play only once.
6. The run ends with a team summary: what the team achieved together and a few light-hearted awards (most revives, best support). It gives the team lead a starting point for the wrap-up talk.

## Mechanics taken from the genre

| System | How it works here |
| --- | --- |
| Classes | 5 at launch: Warrior, Cleric, Ranger, Battlemage, Rogue (`docs/specs/new-classes.md`). Each has a basic attack, 4 active skills, an ultimate that takes 90 seconds to come back, a dodge that costs some of the class resource, and a passive tree. Healing of others comes only from the Cleric, besides potions; the Warrior draws the enemies with a Taunt and has much health that hardly comes back by itself. All five are built; the balance is set for a third each of tanks, healers and damage dealers, and the Ranger, the Battlemage and the Rogue count as the last. |
| Loot | Five rarities (common to legendary), counted in gold pips on the ground, random affixes, set items. Loot is personal, so nobody steals drops. |
| Builds | Skill runes and item affixes combine into builds within a single run. |
| Enemies | Packs with elite modifiers, champions, floor bosses. Count and health scale with the number of heroes near the pack, so a split party stays playable. |
| Resources | Health, one class resource (Grit has a yellow bar, Mana a blue one), up to three potions, which every camp fills up. |
| Death | A downed hero can be revived by a teammate. The run ends when all are down. |
| Progress between sessions | None for players in 1.0. The team lead's account keeps a team record: past runs, how far the team got, the summaries. It gives a returning team something to beat. |

The game borrows genre mechanics only. Names, art, story, item names and UI must be original. Never copy names, text, art or UI from Diablo or any other game.

## Designing for 10 players online

- **Camera.** Each player's camera follows their own hero. Heroes may be anywhere on the floor; there is no leash. A see-through minimap shows the other heroes in their player colours, the parts of the floor that anybody of the party has explored, and the stairs once found; after eight minutes on a floor (camps, pauses and the lobby not counted) it shows the stairs down anyway. Ticks show where a secret or a quest is done, rings and a "?" what is still to do, late or with the floorkeeper's map (`docs/specs/floorkeeper.md`). It is hidden while a boss is awake and the own hero is in its arena (2026-12-30, players asked); on a phone the map in large still opens.
- **Identity.** Each player has a fixed colour ring, a number and a name label.
- **Small parties work too.** 1 to 3 players is the common case and must be fun; 10 is the party mode.
- **Roles matter in a crowd.** Auras, heals and crowd control reward grouping instead of ten solo players.
- **Friendly fire is off.** Party-wide votes (next path, retry) appear in every player's game window.
- **Private screens.** Inventory, item comparison, skill tree and map open as overlays in the player's own window. They never pause the game for anyone.

## Voice chat

- **Everyone hears everyone.** One voice channel for the whole session, open microphone by default, with a mute key.
- **You see who speaks.** A speaking indicator shows next to the speaker's hero and in the player list.
- **Optional for every player.** A player can join with or without a microphone. A microphone check comes before joining.
- **Nothing is recorded.**

## Controls

Keyboard and mouse work side by side; there is no mode to switch.

- **Mouse.** Click the ground to walk there (hold to steer), click an enemy to walk up and attack it once, hold the button to go on attacking it, right click (two fingers on a trackpad) to use a skill at the pointer. The right button uses the first skill, or one chosen in the help panel; the left one can be given a skill there too, which a click on an enemy uses before the attack (owner, 2026-12-30; `apps/game/src/mouseButtons.ts`).
- **Keyboard.** WASD or arrow keys move, Space attacks, keys 1 to 4 fire skills, 5 the ultimate, Shift dodges, Q drinks a potion. One press is one attack; held, Space goes on attacking. Attacks and skills aim at the nearest enemy in the facing direction, or at the pointer while the mouse is in use.
- **Own numbers.** What one's own blows take is shown in white over the fiend, one's own healing in green with a plus; blows on the same one within a quarter of a second are added up. On from the start, off in the help panel, on a phone and in the app in the settings. Nobody sees anybody else's, and there is no ranking (owner, 2026-12-30).
- **Auto-attack.** On from the start (owner, 2026-12-30; off before): one click on an enemy attacks it until it falls. After a walk however long, a dodge or a kill it goes on, if within 3 seconds of standing still there is somebody in reach: the enemy it was, else the nearest. After 25 seconds without a key, a click, a touch or a move of the mouse it rests until the next one, so that a player who has left is noticed. It never begins a fight and never walks off by itself, and barrels and crates have to be clicked. F or the help panel switches it off for oneself, and the browser remembers it; then nobody attacks without a button or key held or just pressed.
- **Help.** H shows or hides every control and option; the button "Help (H)" is always on the page, pressed while the help is open (as "Chat" is while the chat is). The game does not pause. On the surface the left side has the own name, class and colour, to be clicked and without keys, and the right side explains the classes. Colours are 16; one that somebody has cannot be taken. The browser remembers name and colour.
- **Play area.** The game is a frame in the page, large by default (owner, 2026-12-25). The party stands above it in two centered rows; to its right, ending level with it, are the buttons and the chat, and play area and chat are centered together; the own health and skills are below. In a low window, as on most laptops, the cards and the skills are slimmer, down to 588 px of height. In a narrower, higher window the chat goes first; when the frame would get too small to read, the panels lie over the game. The help panel has the size: Auto, Small, Large or Fill window. The browser remembers it. The name of the place and the goal stand in the upper left corner of the game, gold and gear below it. The look is a chapel by candlelight (`docs/specs/interface.md`).
- **Text chat.** Enter starts a message to everybody in the session, Enter sends it, Esc goes back to the game. While somebody types their hero stands still and no key works the game. In a small window a button opens the chat over the game, or above it on a phone held upright, and counts what is new; it never covers the skills. The team lead can mute a player, who can then still read.
- **Party list.** Above the game, two rows of five: a card for each player with name, colour, class, health and call ("To me!", "Rescue needed"), down, away and what ails them included. A Cleric can click a card to Mend.
- **First minute.** A card over the skills asks for one thing at a time: walk, attack, the first three skills, dodge, find the stairs. Doing it is enough, X skips it, and the browser remembers. Whoever joins further down gets the same card, and the party need not wait for them for a minute. Reviving and the potion are explained when they are first needed.
- **Merchant.** At every camp the party can spend its gold together at Mrs. Tallow's barrow: more than half have to agree (`docs/specs/merchant.md`).
- **Floorkeeper.** By the stairs down an old caretaker says what is still on the floor, and sells a map of it for a tenth of the party's gold (`docs/specs/floorkeeper.md`).
- **Story.** Short captions in the yard and at bosses, a line in each camp and one on the end screen (`docs/specs/onboarding.md`). They stop nobody and need no sound.
- **Village and host.** The yard is a village square; its people tell in a line or two what waits below. The host of a kick-off comes along as a ghost that can walk and talk but not fight or be hurt (`docs/specs/village.md`).
- **Accessibility.** Every action can be given another key in the help panel; the texts follow. The game can be played with the mouse alone (the skills, potion and dodge below it can be clicked) and with the keyboard alone. Auto-attack for those who cannot hold a button, colour-blind safe player colours, and no shaking or pulsing where the system asks for less motion. What is not possible is said on the website (`docs/specs/access.md`).
- **Gamepads** are not planned for 1.0.

## Admin controls

The team lead's phone is the session's remote control. It is not a game controller. The controls are an app from the App Store or Google Play, and the same thing as a web page for a team lead who cannot or does not want to install an app; they can also sit in a panel next to the game.

The pages keep two areas apart (#111): **booking management** (sign in, sessions, history, pictures, account), always in the Crypt, and **session controls**, with the place the party is in behind them and the action that fits the moment first. Neither has anything of the other but the way there.

- **Session.** Sign in, start a free trial or a paid team session, share the invite link.
- **Lobby.** See who is in, lock the session, remove a player, mute a player or everyone.
- **At a glance.** Floor and place, every hero as in the game with health and connection, the party's gold and who is done at the merchant, the boss's health, and the statistics of the run.
- **Run.** Start, pause, restart (a new run, or from the last boss beaten) and end the run; set difficulty (relaxed by default) and run length; choose the daily seeded run.
- **Past sessions.** See them with their team summaries. Sessions are paid for on the web only, by card or invoice; the app sells nothing, shows no prices and links to no checkout (D16).

The game goes on when the phone is locked or offline; only the admin controls are unavailable until it is back.

## Scope for version 1.0

Owner, 2026-12-26: the content is complete for 1.0 as it is built: Warrior, Cleric and Ranger, ten floors with four bosses, the quests. (On 2027-01-01 the owner added the fourth and fifth class, #168.) Skill trees, item affixes and sets, more enemy types, a choice of run length and a daily seeded run, described here and above, are not part of 1.0.

| Item | Launch target |
| --- | --- |
| Classes | 3 |
| Biomes | 3, each with 3 floors and a boss, and the last hall |
| Enemy types | As built, plus elite modifiers |
| Items | As built |
| Run length | 90 to 120 minutes (owner, 2026-12-24) |
| Modes | Team run with adjustable difficulty |
| Languages | English, German at launch |
| Platforms | Web game in desktop browsers; admin controls as web page and as app on iPhone and Android |

**Tone.** Fantasy action that is appropriate at work: no gore, no horror, humour over grimness.

Out of scope for 1.0: PvP, playing on phones or tablets, gamepads, video chat, screen sharing, recording, trading economy, public matchmaking (sessions are invite-only).
