# The solo game on a phone (`/playphone/`)

A page for the owner to play the game alone on a phone, held sideways: `https://wickwardens.com/playphone/`. It is an exception to D1 (players use desktop browsers) for the solo game only. It is linked from nowhere and asks not to be listed. `/play/` is as it was: a phone that opens it is told to use a computer.

## What it is

The same game as `/play/` without a session, in the same program: `apps/game/playphone.html` gives the page the class `playphone`, and `src/touch.ts` tells the rest (`TOUCH`). The body comes from `index.html` at build time (`vite.config.ts`), so both have the same parts. The simulation knows nothing of it.

- **Never a session.** Codes, `?online` and the part after `#` are taken out of the address before anything reads them. No chat, no voice, no account service.
- **Before the game** one screen: class, starting floor (1 to 10), healer bots (0 to 4, two unless changed), Start. The choice goes into the address, so a reload brings it back. Start asks for the whole screen and for sideways, where the browser lets a page do that (Android; an iPhone does so only from the home screen).
- **Touch.** Two thumbs, as in the app for gamers: a stick where the left thumb lands, and under the right one the attack, four skills, the ultimate, dodge and potion, with a button in words beside stairs, shrines, doors and villagers. A tap on such a thing works too; a tap on the floor or a fiend does nothing. What each does and how it is built: `docs/specs/solo-app.md`, "Layout A". Every button takes a finger on at least 44 px each way; so does every button in the camp. The pause, its settings, the map in large, the camp without a time limit and game controllers are those of the app as well (`docs/specs/solo-app.md`).
- **The run begins on a dungeon floor.** The stairs from floor 1 to the surface cannot be taken: the class is chosen already. A use beside them, meant for something else, does not count for them (`src/notUp.ts`).
- **A panel that opens under a finger** takes no press in its first 0.6 seconds, nor one that began before (`src/freshPanels.ts`): the camp, also when a boon is picked and the merchant takes its place, the film of a boss, also when "Skip" has come, the end screen, the help, a deed for a quest and the start screen.
- **The game waits** while the phone is upright (a note asks to turn it), while the intro and the page after it are there (`onboarding.md`) and while the pause is open. The map in large waits too. After a defeat it waits for "Play again" or "Change class, healers or floor".
- **Left out:** the guided first minute and its tips, the class guide, the hero panel, keys and all that names them.

## Layout

The room is 540 units high and as wide as the phone's shape makes it, instead of 1280 by 720: figures and words are larger. On a tablet (shorter side from 600 px) it is 700 high, and the controls are 1.2 times as large. Upper left health and the healers' faces, in the middle what to do while it is news, upper right the map and the pause; the stick and the buttons below. Gold, gear and quests show in the pause. Nothing is under a notch or the line at the lower edge (`--side`, `--low-edge` in `playphone.css`). `e2e/playphone.spec.ts` checks at four sizes, for both hands, that no control overlaps another or the hero.

## Memory

A phone's browser closes a page that takes too much. So:

- The art is a copy at half the width and height, compressed as ETC2 (`tools/art/compress.py`, `assets/etc2`): a sixteenth of the originals. Phones do not know BC7. One that does not know ETC2 either gets the original page made smaller as it arrives: four times the figures below, and for a moment more.
- Only the floor the party is on is kept, and only the figures of its own classes.
- At most 1.25 pixels are drawn for each unit, about 1460 by 675.
- One music track is unpacked at a time, and sound at 24 kHz.

Art in graphics memory as the page counts it with `?stats` (Warrior, two healers, headless Chromium, 2026-12-28). The picture itself and the light come on top.

| Floor | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| MiB | 13 | 17 | 25 | 15 | 15 | 28 | 15 | 13 | 32 | 22 |

What a hero's better gear adds later is up to 3 MiB.

## Where it is served

`infra/aws/publish.sh` puts the page at `playphone/` with `<base href="../play/">`; all else it needs is that of `/play/`. The compressed copies are made in the deploy as before. On GitHub Pages it is `playphone.html`, with the original art.

## Not known without a real phone

Frame rate, heat and battery; whether Safari keeps the page on floors 6 and 9; whether ETC2 is there on the owner's phone (`?stats` tells: about 13 MiB on floor 1 with it, about 40 without); sound at 24 kHz; the browser's bars and swipes from the edge; how the stick and the windows lie under real thumbs.
