# The game as an app for gamers (`apps/solo`)

Wickwardens for one player on iPhone and iPad, sold in the Apple App Store (D20, owner, 2026-12-29). The team product stays as it is. "Decided" below means by the owner; everything else is the agent's choice and open to correction.

## Scope

- **Decided:** one player with healer bots, fully offline, for iPhone and iPad, through the Apple App Store. A joystick on the screen and buttons for attack and abilities. No chat and no player list.
- All five classes, all ten floors, bosses, quests, secrets, merchant and story of the team product, in English and German as there.
- **Not in it:** sessions, accounts, voice, chat, the list of players, pictures of a session, reports of failures, ads, tracking, links to the website but for the two pages that Apple asks for (see "Privacy and contact"), any word of the team sessions or their prices.
- **Later multiplayer (decided):** at most 3 players. Whether it comes is decided after the app has sold.
- **Names (decided):** the game is "Wickwardens" (`com.wickwardens.game`), in the App Store "Wickwardens: Dungeon Run" because "Wickwardens" alone is taken there (2026-12-30), the team lead's app "Wickwardens Lead" (`com.wickwardens.lead`).

## Price

Decided: free to download; floors 1 and 2 with all classes are free (the owner, 2026-12-30: "full unlock after level 2"; the first boss, on floor 3, is behind the purchase); one purchase through Apple unlocks the rest for good, 6.99 EUR, at launch 4.99 EUR. The number is one constant (`FREE_FLOORS`). Proposed: the launch price stands for two weeks; Family Sharing stays off at first, since it can never be switched off again. The money side is in `docs/04-monetization.md`, "The app for gamers".

## One source for content

Decided: future levels, campaigns, characters and the like are usable in both products. So `apps/solo` has no content of its own and no list of any:

| What | Where it is, for both | How it gets into the app |
| --- | --- | --- |
| Rules, floors, fiends, bosses, classes, quests, balance | `packages/sim` | The app runs the same simulation |
| How it looks, sounds and reads | `apps/game/src` | The app is built from the same files |
| Pictures, films, music, sounds | `apps/game/public/assets` | All files are copied but those named in `apps/solo/files.ts`, which only a session needs |
| Smaller pictures for phones | made from the pictures by `tools/art/compress.py` | For every page there is; a build for a phone fails if one is missing |

`apps/solo/test/content.test.ts` fails if the app lacks something that the shared game has: a class, a floor, a fiend or boss, a film, a quest, a shrine, a page of pictures, a sound. `apps/solo/test/page.test.ts` fails if the game's page gets a part that is neither in the app's page nor named as one of a session. What a new class still needs by hand is said by the type check: a line of words for the start screen.

New content must therefore work with one player and healers as well as with ten, and be playable with a finger. What the purchase covers is said by floor (task S1-13), so that new floors need no decision in the code each time; whether later campaigns are part of the 6.99 EUR is for the owner to say before the first one is made.

## How it is built

- `apps/solo/index.html` is a page of its own with only the parts that a game alone needs. The program is that of `apps/game`, as on `/playphone/` (`docs/specs/phone.md`): the same controls, pause, camp and memory rules. Its screens before a game are its own.
- `SOLO_APP` (`apps/game/src/soloApp.ts`) is a constant: `false` in the game, `true` in the app, whose build puts another file in its place. What stands behind it is cut out of the build, in either direction.
- What belongs to sessions is not hidden but not there: `apps/solo/swaps.ts` names the modules that are replaced by empty ones (`apps/solo/src/instead/`). The build fails if one of them is not asked for any more, so that a renamed module cannot slip through. The types of the empty ones follow the real ones.
- `apps/solo/test/build.test.ts` builds the app and searches what comes out for server addresses, ways to connect, and the words of sessions, voice, chat, accounts and the team lead.
- The app is about 199 MB since the two new classes and the Old Foundry (2027-01-01; the Foundry is 23 of them: 14 compressed, 8 of originals, 1 of sound). Before, about 156 MB: compressed pictures for the most part, 51 MB of originals for a device that does not take the compressed ones, 19 MB of film and sound. S1-08 added 0.35 MB, of which the four paintings are 0.29. Whether the originals can go is decided with S1-10.
- `ios/` is the project for Xcode (Capacitor, as for the team lead's app): iPhone and iPad, both ways sideways, the screen stays on. Its icon is the logo's couch and glass, as on the team lead's app, in the website's stained glass window, with a sword's hilt standing in it (`apps/solo/tools/pictures.mjs`).
- A new run begins on floor 1. The choice of the starting floor is on `/playphone/` only, for trying things out.
- Left in the build and without effect: names of fields in the shared program (`net`, `chat`), and rules for absent parts in the shared stylesheet.

## The purchase

One non-consumable purchase, `com.wickwardens.game.full`. Built with S1-13; what the owner does for it is in `apps/solo/README.md`.

- **The gate** stands before every tick of the simulation (`main.ts`, `gate.holds`): a run below the free floors, or on the stairs down from the last of them, does not go on until it is bought. So there is no way round it by going down, "Continue", "Play again" or a run begun further down. `packages/sim` knows nothing of it.
- **Nobody loses the run.** It is saved as the gate shuts and waits on the stairs; "Back to the start" leads to the title, and "Continue" back to the gate. Bought, it goes on at that very tick, behind the pause if Apple's sheet took the app's focus.
- **The screen** (`#unlock`): the title's painting, what one gets, "Buy for" with the price as the store writes it, "Restore purchase", the way back. The settings on the title have "Unlock the full game", so that it can be bought (and found by Apple's reviewers) without playing down to the gate, and "Restore purchase".
- **Who knows that it is bought:** StoreKit alone, which keeps Apple's signed record on the device. The app asks at every start and is told of changes, and keeps no note of its own: so it works offline, and a refund shuts the gate again, also in the middle of a run, which is kept.

| What happens | What the player sees |
| --- | --- |
| Bought | The gate opens |
| Cancelled | Nothing changes |
| Waiting for approval (a child's device) | "Waiting for approval. The rest opens by itself once that is given." |
| Failed | "The purchase did not go through. You can try again." |
| No network, or the product is not in the store | Said in words, "Try again" in place of the price |
| Restored, or bought on another device | The gate opens |
| Refunded | The gate shuts |

- **Parts:** `ios/App/App/FullGamePlugin.swift` is a Capacitor plug-in of our own over StoreKit 2 with four questions (`status`, `price`, `buy`, `restore`) and one event (`changed`); `CapacitorView.swift` registers it. `src/instead/fullGame.ts` has the number of free floors, the rules and the screen. The game's own file of that name (`apps/game/src/fullGame.ts`) is empty: nothing is for sale in `/play/`, `/playphone/` or a session.
- No service of others, no server of ours, nothing collected.
- **Tests:** `apps/solo/test/fullGame.test.ts` with a made-up store, also that Swift, pages, project and test prices name the same id and methods; `e2e/solo.spec.ts` plays the built app through the gate with a store behind Capacitor's own bridge. The Swift compiles on GitHub (workflow "Solo app"). **Not tried:** any purchase at Apple, also in the sandbox.

## Offline

- Every file is inside the app. The page's security policy allows connections to the app itself and to nothing else (`connect-src 'self'`), no frames and no forms.
- Nothing is loaded from the web, also no newer version of the game: Apple forbids it (2.5.2), and updates come through the App Store.
- The purchase is the one thing that needs the internet, and Apple's own part does it (task S1-13). What was bought works offline from then on.
- Test: `npm run e2e:solo` plays the built app in a browser without a network.

## Layout A, "Chapel windows"

Decided: "A is good". From the drawn proposal, and built: the controls with S1-06, the rest with S1-08, all of it on `/playphone/` too but for the screens before a game. No size has been tried on a real phone.

| Part | Behaviour |
| --- | --- |
| Move | The stick appears where the left thumb lands, anywhere on the left half, and fades when it is not in use |
| Attack | The big button at the lower right, 84 points. Held, it goes on. It takes the nearest fiend where the stick points |
| Abilities | Four windows in an arc round the attack, 54 points wide. Tap: aims by itself. Hold and drag: aim, let go to use. Back onto the window: cancel |
| Ultimate | Round, 56 points, above the abilities; a brighter rim, and light around it once it is ready (#167) |
| Dodge | Round, 52 points, left of the attack; goes where the stick points. Dark when there is too little of the resource: then it is only a hop |
| Potion | Round, 48 points, beside the ultimate, with the number that is left on its corner. Half as bright at full health |
| Use | A button with words appears when stairs, a shrine, the floorkeeper with a map to sell, a villager or a door is near; of several the first in this order. Tapping the thing works too. Doors open, things are picked up and quests done by walking up, as today |
| Cleric | Tap Mend: the most hurt. Hold Mend: the healers' faces fan out, slide to one. Or tap a face at the upper left |
| Own health | A bar with numbers, upper left |
| Healers | Small faces with a health ring, upper left; a number when low, "Down" when they fall, and an arrow to where. Over a healer's head a bar only when it is low |
| Boss | Name and health at the top. A tap shows "Skip" for the film |
| Map | Small, upper right; tap for large |
| What to do | Words at the top when it changes, then in the pause menu |
| Pause | Upper right, drawn at 36 points, reacts on 44. Stops the game, also when a call comes in or the app is left. Holds gold, gear, what has been learned, the count of secrets, settings |
| Upgrade cards | Three large ones: tap one, tap again to take it |
| Merchant | Full screen, large rows, tap to buy |

### How it is built

- `apps/game/src/thumbs.ts` says what the thumbs mean and makes the same input as keys and mouse, so `packages/sim` needed no change. `thumbView.ts` is the part on the page, `aimView.ts` what is drawn on the floor, `theme/playphone.css` the places and sizes. A new class needs a picture of its attack (`controlIcons.ts`) and a face (`tools/art/faces.py`); the type check asks for both.
- The stick has one speed. A thumb that goes further than the ring takes it along. A tap on the floor or on a fiend does nothing.
- An attack is for the nearest fiend within 60 degrees of the stick, else the nearest all round, and stays with it until another is clearly nearer; a barrel only when no fiend is in reach. A Warrior who stands still steps up to a fiend just out of reach. A gold ring marks who it is for.
- Abilities work when the finger goes up; dodge, potion, use and attack when it comes down. A call, a menu or falling lets go of everything.
- A browser makes a click of the first finger only. So the pause, a line of the story, a deed and a quest's line take the press itself (`pressAtOnce.ts`), and work while the stick is held.
- The attack goes on until the last finger on it is gone. While it or the stick is held, a tap on the room does nothing: it would take the hero to a door by mistake.
- With no healers a Cleric's Mend and Healing Circle are for herself, and there is nothing to choose.
- An ability all round the hero shows its reach while it is held, and has nothing to aim.
- Tests: `apps/game/test/thumbs.test.ts`, and `e2e/playphone.spec.ts` with several fingers at once: each class alone beats a pack of floor 1 (up to 8 fiends, the hero's health kept up by the test), what is held ends with a call, a menu or a fall, and no two controls overlap at 667x375, 844x390, 956x440 and 1180x820, with notch, for either hand. What takes time (a fight, a walk, a finger that is still held) is measured in ticks of the game, with Phaser's smoothing of the time between frames switched off.
- Below 5 pictures a second Phaser counts each picture as a sixtieth of a second, so the game goes on in slow motion (at 3 pictures a second, a twentieth of the speed). The first 120 pictures after a start or a return to the page never count for more than that either. That is so in `/play/` too, and no phone we aim at is that slow.
- **The pause** (`pauseView.ts`) covers the whole screen: on the left "Go on", the pages "Controls", "Sound and picture" and "How to play", and the way out; on the right where one stands, with the map, gold, gear, healers, what has been learned and the abilities. It borrows the words about the floor and the purse from the page and gives them back. The save is as in "Saving".
- **The map** (`mapView.ts`) is drawn from the same parts as the one over the game (`minimap.ts`). A tap on either opens it in large, and the game waits.
- **With every quest on** (#165): the words over the hero have the first quest's line only, with larger text none, and the pause has them all. The merchant then has five wares; on a low screen each has its price beside its name, so that "Done" stays in view.
- **The camp** has no time limit: `world.patient` in `packages/sim`, which is set for phones only. A tap marks a card, a second one takes it; then the merchant has the screen to himself.
- **The film of a boss**: a tap anywhere on it brings "Skip", which takes a tap a moment later.
- **The press** has a sound of its own (`press` in `soundSynth.ts`), and in the app a light tick of the phone through Capacitor's Haptics; `/playphone/` uses `navigator.vibrate`, which an iPhone does not have.

### Rules

- A button that can do nothing now is not there. All of them are hidden while a menu is open.
- A pressed button shows round the finger, with a sound and a short vibration.
- Nothing lies under the Dynamic Island, the round corners or the line at the lower edge: 62 points at each side, 21 below on an iPhone 16 Pro.
- iPad: the controls sit higher, are 1.2 times as large, and more of the room is seen.
- Settings of the first version: left-handed, size and place of the buttons, stick fixed or floating, automatic aim, vibration, larger text. Game controllers work too. See "Settings".
- The camp has no time limit when playing alone.

## iPad and windows

Built with S1-09. The smallest screen is 568x320 points: an iPhone SE with "Larger Text" as its display zoom (667x375 without). The largest is the 13-inch iPad, 1376x1032.

- **The game fills the window**, whatever its shape, and follows it when it gets another size during a run (`phoneScreen` and `followWindow` in `pixelScale.ts`, `fitPage` in `main.ts`). A nearly square window shows more of the room above and below, a low one more at the sides; figures stay as large as they were. Before, there were black bars, the picture of the map lay away from the place that takes the tap, and a boss's film left the healers and the boss's name uncovered. `/playphone/` keeps its fixed shape.
- **Less than 761 points wide**, also when 600 or more high: buttons and letters of a phone instead of those of a tablet.
- **Up to 340 points high:** the buttons at 0.9, whatever size is chosen in the settings.
- **Too small a window** (higher than wide, less than 560 wide or less than 320 high): the note "Too little room for the game", and the game waits. Half of an iPad held sideways is such a window. `touch.ts` and `solo.css` name the same sizes.
- What is said below (what is wrong and what helps, a deed) stays between stick and buttons wherever the settings put them. In the camp "Done" is always seen, and the wares scroll behind it.
- **Tests:** `e2e/solo.spec.ts` goes through the screens before a game and the controls at 12 sizes, and the pause, the camp and the end at 7 of them with larger text: nothing sticks out, is cut off, lies over something else or takes no finger, for the controls also with other hands, sizes and places of the buttons. The film of a boss and the boxes of story and quests were only looked at. One test resizes a running game and looks where the map is painted.
- **Known:** a finished quest's card can lie over the hero until it is closed, on the smallest screens and with large settings.
- **Not tried on a device:** real windows of iPadOS. GitHub builds with Xcode 27, so they are to be expected. Its own buttons for closing and resizing may lie over the upper left corner, where the health and "Back" are; whether the web view is told of them (`env(safe-area-inset-top)`, which the app does not use) is to be seen there.

## Start

- **The title** (`titleView.ts`): the painting of the last fight, the logo, "Continue" with class and floor if there is a saved run, "New run", "Settings", "How to play". Without a saved run "New run" is the gold one. Every new run begins with the intro (`onboarding.md`), which one tap skips and for which the game waits; a run that goes on does not.
- **A new run**: a card for each class with its painted hero, "Normal" or "Hard", the healer bots, "Start". "Back" leads to the title.
- The paintings are the files of the website (`apps/site/img/key-*`), taken in by `apps/solo/src/solo.css`, which also says where in each the face is (`--x`, `--y`): it comes to the upper middle of the card at any size, with name, role and abilities below it (five cards since #168, down to 568 x 320). On the title the menu lies over the Ranger and the Cleric. A new class needs a painting and a rule there; `e2e/solo.spec.ts` fails without.
- **Licences** (from "Settings"): `apps/solo/src/instead/licences.ts` lists every library and font in the app with its own licence file, `apps/solo/licences/phaser-parts.txt` the notices inside Phaser's sources word for word. `apps/solo/test/licences.test.ts` compares the list with what the build really took in. What Phaser's files name without terms has them in a second file, see below; the test fails for a name that is neither there nor in the open list.

**The projects behind Phaser's parts** (`apps/solo/licences/phaser-projects.txt`): their terms, copied word for word on 2026-12-30. "By name only": the project names the licence but has neither its text nor a copyright line; the text is then the one of the SPDX License List (https://raw.githubusercontent.com/spdx/license-list-data/main/text/, `MIT.txt` and `BSD-2-Clause.txt`), with its blanks left as they are, and the file says so. Phaser names only the author of three pieces; which project is meant was found by comparing: quickselect and ios-inner-height have the same code, remove-array-items is the likeliest of Mike Reinstein's. jsts was under the LGPL until 2015, which may be when Phaser took its piece; the same function is in the project today under the terms below.

| Project | Licence | From |
| --- | --- | --- |
| Two-Screen/stable 0.1.8 | MIT | https://registry.npmjs.org/stable/-/stable-0.1.8.tgz (`README.md`) |
| base64-arraybuffer | MIT | https://raw.githubusercontent.com/niklasvh/base64-arraybuffer/master/LICENSE |
| gist 1308368 (UUID) | WTFPL 2 | https://gist.github.com/LeverOne/1308368 (`LICENSE.txt`) |
| gl-matrix | MIT | https://raw.githubusercontent.com/toji/gl-matrix/master/LICENSE.md |
| ios-inner-height by tylerjpeterson | MIT, by name only | https://raw.githubusercontent.com/tylerjpeterson/ios-inner-height/master/package.json |
| javascript-algorithms | MIT | https://raw.githubusercontent.com/mgechev/javascript-algorithms/master/LICENSE |
| jsts | EDL 1.0 (BSD), our choice of "EDL or EPL" | https://raw.githubusercontent.com/bjornharrtell/jsts/master/LICENSE_EDLv1.txt and `package.json` beside it |
| klasse | BSD 2-Clause, by name only | https://raw.githubusercontent.com/mattdesl/klasse/master/package.json |
| line-circle-collision | MIT | https://raw.githubusercontent.com/mattdesl/line-circle-collision/master/LICENSE.md |
| Pixi | MIT | https://raw.githubusercontent.com/pixijs/pixijs/dev/LICENSE |
| poly-decomp | MIT | https://raw.githubusercontent.com/schteppe/poly-decomp.js/master/LICENSE |
| psrdnoise | MIT | https://raw.githubusercontent.com/stegu/psrdnoise/main/README.md |
| quickselect | ISC | https://raw.githubusercontent.com/mourner/quickselect/main/LICENSE |
| rbush | MIT | https://raw.githubusercontent.com/mourner/rbush/main/LICENSE |
| remove-array-items by Mike Reinstein | MIT | https://raw.githubusercontent.com/mreinstein/remove-array-items/master/LICENSE |
| svg.topoly.js | MIT | https://raw.githubusercontent.com/wout/svg.topoly.js/master/LICENSE |
| three.js | MIT | https://raw.githubusercontent.com/mrdoob/three.js/dev/LICENSE |
| vecmath | BSD 2-Clause (`package.json`) or MIT (readme), by name only | https://raw.githubusercontent.com/mattdesl/vecmath/master/package.json and `readme.md` beside it |

**Left out of the build:** `ThaUnknown/rvfc-polyfill`, which Phaser carries a copy of (version 1.0.7 but for spaces and a comment, `src/polyfills/requestVideoFrame.js`), is under the GPL 3.0 and may not be part of a closed program. `apps/game/noGpl.vite.ts` takes it out of every build, `/play/` and the app alike, and stops the build should it get in another way. It only gave old browsers `requestVideoFrameCallback`, which Phaser's own video object asks for; the game has none. Phaser's notice that names it stays in the licences.

**Open, for the owner, before a release:** what Phaser names and for which there are no terms that could be used. "Not reached": the agent's network did not allow the address, so the terms are unknown.

| In Phaser's files | What is known |
| --- | --- |
| `mjijackson` | No licence. The gist (https://gist.github.com/mjackson/5311256) has been asked for one since 2014, without an answer from its author on the page |
| `mutoo/5617691` | No licence in the gist (https://gist.github.com/mutoo/5617691) |
| `Matt DesLauriers (@mattdesl)` | Phaser names the author but no project: a test of the byte order and a line beside it |
| `pnpoly` | Not reached: www.ecse.rpi.edu. Phaser also names Jonas Raoni Soares Silva, without an address |
| `phrogz.net` | Not reached: phrogz.net (`/js/_ReuseLicense.txt`, Gavin Kistner) |
| `MrPolywhirl` | Not reached: jsfiddle.net (`/MrPolywhirl/NH42z/`) |
| `article1199` | Not reached: www.gamedev.net. A formula for a rotation about an axis |

## Privacy and contact

Built with S1-14. Apple wants the privacy text and a way to reach us within the app (5.1.1(i), 1.5), and a privacy and a support address in the store.

- **In the app:** "Privacy and contact" in the settings on the title. The whole text is in the app and reads without a network, in the language of the story; `info@wickwardens.com` opens the mail app, and two links open the browser: the imprint and the same text on the website. The app itself still connects to nothing. The test of the built app allows these addresses (the text has one for each language) and no other.
- **On the website:** `apps/site/app-support.html` and `app-privacy.html`, and both under `de/`. The help page gives `info@wickwardens.com` (owner, 2027-01-01). They stand apart from the team's pages: no link to those, no word of them. `noindex`, and not in the sitemap, until the app is in the store.
- **One text:** `apps/game/src/appPrivacy.ts`; `apps/solo/test/privacy.test.ts` compares it with the website word for word. It is a legal text: changed only with the owner, and not checked by a lawyer yet.
- **The privacy file** (`PrivacyInfo.xcprivacy`) names no data and no reasons, as neither our Swift nor Capacitor's uses a system function for which Apple wants one. `projects.test.ts` looks through all of it, also after an update of Capacitor. Whether Apple accepts it, only an upload says.

**For people who see, hear or move less.** What is there: buttons for the left hand, in three sizes and places, larger text, automatic aim, a game controller, less motion when the system asks for it (`access.md`), red circles that can be seen without sound. The screens before a game have names for everything, tell a screen reader where it is, and hide the game's button that lies under them; "How to play" begins with the warning of flashes. Checked with axe-core on 2027-01-01: settings, "Privacy and contact" and "How to play" have one finding, that the page cannot be zoomed, which is on purpose (two thumbs would zoom the game) and why there is larger text. Not possible: playing without seeing the screen. Not tried: VoiceOver, Voice Control and Switch Control on a device. What may be ticked in the store for it: `apps/solo/store/README.md`.

## Settings

Kept on the device (`touchSettings.ts`, key `cc.touch`; the left hand, sound and picture have the keys of the game). In the pause and, in the app, on the title.

| Setting | Steps |
| --- | --- |
| Left-handed | off, on |
| Size of the buttons | usual, large (1.15; for the left hand on a phone 1.07, as the healers' faces are above), small (0.92) |
| Place of the buttons | in the corners, further in (26 points, 31 on a tablet), higher up (up to 40 points, 110 on a tablet, and never into the map) |
| Stick | where the thumb lands, stays in its place |
| Automatic aim | on; off: attack and tapped abilities go where the hero looks |
| Vibration | on, off |
| Text | usual, larger (1.15): all panels and the words at the top, not the words and numbers inside the room |
| Sound, music volume, sharp picture, attack warnings on the floor, own damage and healing in numbers, story language | as in the game |

A game controller (`gamepad.ts`): left stick or cross walk, A attack, B dodge, X, Y, R1 and L2 the abilities, the right stick pressed the ultimate (the left one is for walking and is pressed by accident), L1 potion, R2 stairs and doors, Menu the pause, View the map. In a panel the stick goes from button to button, A presses, B goes back a page and from the first one out of the panel, Menu in the pause goes straight back to the game. A button that has been pressed stays chosen, so the second A takes a marked card. Menu and View work while the hero is down too. A controller that goes away lets go of everything it held. It is asked for once per picture, and only while one is there.

## Saving

A run takes 90 to 120 minutes, which nobody plays in one go on a phone.

- The run is saved by itself when the app is left, a call comes in, the game is paused, and on every new floor; "Save and leave" does it by hand. "Continue" goes on at the very same moment.
- One run at a time. A new run asks before it replaces the saved one. Death ends the run and its save.
- The save lies on the device only. A save that cannot be read, or one of a version that cannot go on, is said so in words and never crashes the app.
- The exact state comes from `packages/sim` (task S1-04), which knows nothing of files.

### How it is built

- `apps/game/src/savedRun.ts` keeps the run, `titleView.ts` offers it. Both stand behind `SOLO_APP`: `/play/` and `/playphone/` save nothing.
- **What is saved:** the world as `packWorld` gives it, and the floor on which the run began, for "Play again". Class and healers are read from the world. The bots of a run that goes on are all heroes but the player's.
- **Where:** in the web view's own storage (`localStorage`, key `cc.run`), because it is written within the event in which the app is left. A run takes up to about 120 kB of the 5 MB there. It needs no plug-in and sends nothing.
- **When:** at the start of a run and on every new floor, which also gets the slow first save over with; whenever the pause opens; when the page is hidden, goes away or loses the focus (a call, the control centre, another app). Not in between: if the app crashes in front of the player, the run goes back to the last of these.
- **Leaving opens the pause**, and a run that goes on waits behind it, so that nobody is hit before their thumbs are there. The film of a boss lies over the pause, and nothing can happen in it: there the pause opens when the film is over, before the first tick of the fight. The camp under the pause takes no tap in the first moment after it closes.
- "Save and leave" is in the pause, in place of "Change class, healers or floor", and leads to the first screen. If the device takes no save, the button says so and the player stays; the save before then is kept. As long as the device takes no save, the words at the top say "This run is not being saved: the device does not take it".
- **The title** offers "Continue" and "New run". A new run asks once more, and the old save is only replaced when the new run begins. A save that is damaged or of another version is said to be so, with "New run" below it.
- **The end:** when the last hero has fallen the save goes at once. When the King has fallen it stays while the player is asked about the Old Foundry and the Casting Hall (`foundry.md`): opened again, the app asks again. "End here" ends it; "Go down" goes on with it, and with the moment the party last went down below him for "Restart from floor 11", "floor 12" or "the Casting Hall", which can only be chosen on the end screen, not after leaving the app there. A new run that could never be saved leaves the older save where it is.
- Tests: `apps/game/test/savedRun.test.ts`; `npm run e2e:solo` closes the page in the middle of a fight, opens the app again and compares the whole world, and tries leaving, asking, a damaged save and death.
- **Not tried on an iPhone or iPad:** that iOS tells the page in time when the app is swiped away or a call comes in, and that the storage outlives that. Nor is it checked whether iOS clears a web view's storage when the device runs out of space. If S1-07 shows a loss, the save goes into a file through a plug-in of Capacitor; only `savedRun.ts` would change.

## Balance for one player

Built with S1-12 (#151). Numbers: `docs/playtests/m1-balance.md`, "One player: normal and hard".

- **Difficulty** is chosen with the class, "Normal" unless one says otherwise, and holds for the whole run: saved, continued and "Play again". It changes no number of the game:

| In the app | In `packages/sim` | Fiends and bosses | The potion |
| --- | --- | --- | --- |
| Normal | `Difficulty.Relaxed`, as in the team product | 75 percent of the damage in `enemies.md` | drinks itself at 35 percent of health |
| Hard | `Difficulty.Normal`, until now only in the code | all of it, a third more | only when the flask is tapped |

- The names differ from those in the code because everything is measured for "relaxed": it is the normal game, and nothing easy. The address has `&hard=1`, which `/play/` and `/playphone/` also take (without a choice on the page), and a session never.
- "How to play" says what the two mean: that on Normal a potion drinks itself when health is low, on Hard none does, and that fiends hit a third harder. Traps hurt the same on both.
- The number of healers, 0 to 4, is the other choice that makes it easier or harder.
- **The first minute by touch:** `onboarding.md`, "With the thumbs".
- **Quests:** every one of them can be done by one player, with or without healers: healers do not count (`Hero.away`), so a winch, a lock or a held thing stays for ten seconds after one has let go of it, and the card at the end takes one signature. `apps/game/test/bots.test.ts` puts the player beside each of the 34 cages, doors and steps and triggers it, with 0, 2 and 4 healers. That one can walk there is not its subject: `quests.md` and `story.md` have tests of their own for it, and the bots of `m1-balance.md` did whole runs.

## What Apple requires

As read on 2026-12-29 on developer.apple.com, for the report on prices and for this page. Read it again before the first submission.

| Rule | What it means here |
| --- | --- |
| 4.2 minimum functionality | No repackaged website: all files inside, works in flight mode, touch controls, saves on the device, nothing that looks like a browser |
| 2.5.2 | No program code loaded later |
| 3.1.1 | The unlock goes through Apple's In-App Purchase, with "Restore purchase" |
| 2.3.2, 2.3.7 | The store page says what costs money; no price in name, subtitle or pictures |
| 4.3(a) | Two apps of ours: the notes for the reviewers say that one is the game and the other the team lead's remote control |
| Age rating | 13+ is to be expected (frequent fantasy violence) |
| Privacy | "Data not collected", as nothing is sent. The privacy file would name the reasons for certain system functions; none is used. The policy is linked in the store and in the app |
| Seller in the EU | Name, address, phone and email of the owner are shown in the store |
| Window sizes | An app built with the iOS 27 tools can be resized on iPad and iPhone even if it asks for the full screen (`UIRequiresFullScreen` no longer prevents it, technical note TN3192). It is resized in one step. See "iPad and windows" |

Art, sound and text made by AI need no label by Apple's rules, and the store page has none, as on the website (owner).

## Tasks

In this order. Tests come with every task, and `npm run check` passes. The issues are made from this table.

| Id | Task | Accepted when |
| --- | --- | --- |
| S1-01 | Decision, documents, this spec | D20 and its history are in `docs/decisions.md`; the lead's app is called "Wickwardens Lead" where the repository sets it |
| S1-02 | Offline build, `apps/solo` | The built app plays a floor in a browser without a network; the build holds nothing of sessions and no address of ours; everything the shared game has is in it; `/play/`, `/playphone/` and the lead's app are as before |
| S1-03 | iOS project | It compiles for the simulator on GitHub without a secret; sideways on iPhone and iPad, the screen stays awake, own icon |
| S1-04 | Save the exact moment of a run (`packages/sim`) | A run that is saved and loaded at any tick goes on exactly like one that was not |
| S1-05 | Save and continue in the app | As under "Saving"; closing the app in the middle of a fight loses nothing |
| S1-06 | Joystick and buttons, plain looks | Every class plays floors 1 to 3 with them alone; stick and buttons work at the same time |
| S1-07 | First TestFlight build | The owner has played it on their iPhone; frame rate, heat, memory and thumb reach are written down here |
| S1-08 | Final look of layout A, start screen, pause, settings, licences | As under "Layout A"; the choice of the starting floor is gone from the start screen |
| S1-09 | iPad and window sizes | Nothing overlaps or is cut off from the smallest iPhone to the largest iPad, also in a window |
| S1-10 | Sharper pictures | Compared side by side on a phone; the memory stays within what S1-07 found |
| S1-11 | Sound on iPhones | The silent switch, calls, headphones and other apps' music behave as people expect; the sound comes back after a break |
| S1-12 | Balance for one player | Difficulty to choose, first minute by touch, quests that one player can do; measured with bots |
| S1-13 | Purchase and restore | The first floor that is not free asks for it (`FREE_FLOORS`); bought, cancelled, waiting, restored and refunded are tested; works offline afterwards |
| S1-14 | Privacy file, accessibility, support and privacy pages | Apple's checks accept the build; the pages are on the website |
| S1-15 | Store texts and pictures | In English and German, in `apps/solo/store`; no price in them |
| S1-16 | Gamer testers, fixes, release build | The gate in `ops/BACKLOG.md` |

## Only the owner

`ops/HUMAN_TODO.md`, "The app for gamers (S1)".
