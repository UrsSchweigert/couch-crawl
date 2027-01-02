# The interface: a chapel by candlelight

The owner asked for a gothic look (2026-12-22). Everything is drawn in code, original and free: no picture, font or shape comes from another game, and there are no orbs, demons or pentagrams.

## Rules

- **Reading comes first.** Alegreya Sans, 400 and 700, for everything, at least 13 px in the panels on a 1280 by 720 window (words in the game are drawn at 18 of 1280 by 720; with the party above and the chat beside, the play area may be as small as 800 px there, 768 in a low window, so they come out near 11 px, and "Fill window" gives them back). Grenze Gotisch 600 is for the names of places, the names of bosses and the titles of screens only: never for buttons, numbers, player names or anything the team lead types.
- **Red means attack.** `#ff1f4b` belongs to attack warnings. Low health is ember orange, trouble with the session candle gold.
- **Green means health**, yellow Grit, blue Mana, violet Focus, slightly muted.
- **Names are untrusted**: `textContent` only.
- Colour never says something alone: tubes have numbers, gear its rarity in words, a skill that cools its seconds.

## Where it is

| What | File |
| --- | --- |
| Colours, body font, buttons, fields, the team lead's controls; shared with the admin page | `apps/admin/src/theme/theme.css` |
| The team lead's screens (#111): rooms behind, plaques, titles; the session's own; the bookings' own | `apps/admin/src/look.css`, `apps/admin/src/session/session.css`, `apps/admin/src/account/pages.css` |
| The signs on those screens as leaded glass, in the manner of the skills | `apps/admin/src/session/icons.ts` |
| Everything on the game page | `apps/game/src/theme/game.css` |
| Edge of the panels (cut in nine), stone, window lit and cold | `frame.svg`, `stone.svg`, `window.svg`, `window-cold.svg` beside it |
| The skills, ultimates, potion and dodge as leaded glass | `apps/game/src/effectsIcons.ts` |
| Place, goal and notices | `apps/game/src/placeText.ts`, `placeView.ts` |
| Font of the words in the game itself | `apps/game/src/fonts.ts`; the game starts when it is loaded |

Palette: ink `#0c0a0d`, stone `#231c1f`, bone `#ece0c6`, dim `#b3a58c`, brass `#c79a4a`, candle gold `#f0c766`, edge `#7d6036`, ember `#d8602f`.

The fonts are served by the site itself, under the SIL Open Font License, with the licence beside the files. They come from the npm packages `@fontsource/alegreya-sans` and `@fontsource/grenze-gotisch` 5.3.1 (latin; Alegreya Sans also latin-ext, for the names of colleagues).

## While there is nothing to see

No page is ever dark and silent (owner, 2026-12-26). The loading screen is in the pages themselves, so it is there before any script or art: the crypt's brazier with its flame burning (`tools/art/loading.py`, 24 KB), what is happening in plain words, and after too long what to do. The flame is moved by the browser's compositor, so it burns on while the page is busy; with reduced motion it stands still. Code: `apps/admin/src/loading.ts`, `theme/loading.css`; the game's words are in `apps/game/src/loadingWords.ts`.

- **Game:** opening, fetching the art (a bar that counts bytes; the build tells the page the sizes), looking for the session, the game server is starting, joining. It goes on by itself; the server is asked every few seconds. After 6 minutes it says to tell the team lead.
- **Lead and operator:** the same while the account opens and while the game server of an open session starts. The players' link is there to be sent before the server is up. The controls are given up only when the server says that the session is gone, or when it is silent after the session was ended or its time was over.
- **What fails is said:** which part of a page could not be loaded and why; that the game could not start, that pictures did not arrive, or that the device lost the picture for want of graphics memory, each with a button to reload and the advice to use a computer.

## Parts

- **Upper left of the game**: the name of the place, the goal in one line, and only when needed a notice (waiting for the start, paused, the last ten minutes, connection lost). Below the goal come the quests, the secrets found and the boon of a shrine.
  - All of it but the notice fades out 30 s after the last change (owner, 2026-12-24) and back in for another 30 s at the next: a new floor, another goal, a quest's line, a secret found, a boss beaten, the mark on the map, a boon that starts or ends, the camp screen closing (so a floor entered or tried again shows its words). The clock of a boon is no change (`CornerClock` in `placeText.ts`). Time with the tab in the background does not count.
  - Faded it takes no clicks. The notice never fades: it is a warning. With `?perf` or `?stress` nothing fades, as the frame times stand there.
- **Below the game**: gold and gear on the left (from floor 1 on), health and resource as two glass tubes with a mark at each tenth, seven windows: four skills, the ultimate, the potion and the dodge.
- **Windows**: ready is lit with a brass edge; cooling is dark, fills with light from below and shows the seconds; too little of the resource is cold blue-grey; Stealth, a Brace, an Inspire or a Guardian under way stays lit and drains. The ultimate has brighter glass, the potion the number that is left. The key is on a brass tag; the little mouse marks the skill that is also on the right button.
- **Numbers over the fight** (#165): what one's own blows take in white, one's own healing in green with a plus, over the head of whom it is about, rising and gone within a second. Blows on the same one within 250 ms make one number (`numbers.ts`, drawn by `numbersView.ts` with one small picture of digits). The last blow shows all of its damage, a heal only what there was to heal; a potion is one's own healing. Nobody is sent anybody else's (`packages/sim/src/felt.ts`).
- **Card over the skills**: burrs, a dark lamp, poison, confusion, the Supper bell, a friend to help, or slowed: picture, one sentence, a bar (`ailments.md`). It goes above the card of the first minute.
- **Box after a step of a quest** (#114): in the place of the card of the first minute, which waits so long: what was done in gold, why it matters, what comes next in bold (`quests.md`). Not in a fight.
- **Party**, above the game: two rows of at most five cards (six with a host and ten players), centered. A card has a pennant in the player's colour, name, class, health and a place for the call ("To me!" in cream, "Rescue needed" in red); the card keeps its size with or without one. In the place of the class stands what is wrong with somebody: BURRS, LAMP OUT, BELL, SLOWED, POISONED. Speaking is a green frame and ")))". Where the panels lie over the game, the list is in its upper left as before, without the calls.
- **A low window** (less than 760 px high, as in most browsers on a laptop of 1366 by 768 or 1536 by 864): the same places, only slimmer. The cards are 32 px high instead of 44, still in two rows of five with status and call; below the game gold and gear, the two tubes one above the other and the five windows stand in one row 62 px high. It needs 588 px of height and 1072 px of width (`frameSize.ts`). `e2e/layout.spec.ts` checks that nothing overlaps.
- **Right of the game**: Chat, Microphone and Help, then the two calls in a row of their own, in the colours of their marks, outlined while off and filled while on; below them the chat with its input, ending level with the play area.
- **Hero panel** (class, colour and name on the surface): over the lower left of the game.
- **The intro** (#171): a dark strip down the middle of the game, in which the text scrolls, its ends faded; the hero panel stays beside it, the sign at the stairs above it. In a small window it lies between the buttons and the skills, held upright below the game, on the phone page and in the app over the whole screen (`onboarding.md`).
- **The two pages after it** (#175, sessions only): a panel over the play area; the hero panel and the name of the place are hidden meanwhile, and the notice of that corner stands beside the page's title. "Host controls" lies over it. The picture of the screen has gold frames and numbers, the same numbers stand before the texts beside it (`onboarding.md`).
- **First minute and story**: a card over the lower edge of the game, a caption at the top below the boss (`onboarding.md`). They keep between the hero panel on the left and the map, the chat or the open class guide on the right. In a cramped window (`cramped` in `pageLayout.ts`) both wait while one of those is open; held upright they are below the game.
- **Window too small for a frame** (less than 588 px high, or too narrow): the same parts lie over the game and shrink with it.
