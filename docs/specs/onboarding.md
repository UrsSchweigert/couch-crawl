# Onboarding: the first minute and the story

You arrive in the yard, a short text about the town and your mission scrolls slowly up the screen, and a small card asks you to do one thing at a time: walk, hit a barrel, try your first three skills, dodge, find the stairs. Whoever knows the game does it in ten seconds or presses Skip. After that the story comes in short captions, at camps, at bosses and at the end, and it never stops anybody.

Issue #50, built on 2026-12-22. Extends `run.md`. All text works with sound off; no new sound is needed.

## The story

The Lantern King was the town's night watchman. For thirty years he lit every lamp, and nobody said thank you. Now he has taken all the lights downstairs, made himself a crown and hired staff. The party goes down to get the lights back. Players learn this piece by piece.

| Key | When | Speaker | Final text |
| --- | --- | --- | --- |
| `yard1` | On first arrival on the surface, for who has skipped the intro | | Every lamp in town has gone out. The Lantern King took the lights downstairs. The mayor asked for volunteers: you. |
| `yard2` | After the guide or its skip, for who has skipped the intro | | Below: an old cellar full of wet things, a garden of moss, an ice house. And at the bottom, one very cross King. |
| `late` | Joined on floor 1 or deeper | | The Lantern King has taken every light in town. Your team is getting them back. Welcome, you are just in time. |
| `camp2` | Camp, floor 2 | | A note on the wall: "Whoever keeps touching my lamps: stop. Signed, the King." |
| `camp3` | Camp, floor 3 | | Somewhere below, a bell is ringing for supper. There is no supper. |
| `camp4` | Camp, floor 4 | | The first lamps are on their way home. The air smells of moss and someone else's soup. |
| `camp5` | Camp, floor 5 | | Another note: "My staff are very loyal. I pay them in candle ends." |
| `camp6` | Camp, floor 6 | | Somebody has set the table for ten. The mushrooms insist you stay for soup. |
| `camp7` | Camp, floor 7 | | It is cold enough to see your own complaints. More lamps are going home. |
| `camp8` | Camp, floor 8 | | A diary page: "Thirty years I lit their street. Not one of them looked up." |
| `camp9` | Camp, floor 9 | | Hoofprints in the snow, very large, mostly in circles. |
| `camp10` | Camp, floor 10 | | The last door. Behind it: every light in town, and the man who used to look after them. |
| `clapper` | Old Clapper wakes | Old Clapper | DONG. Supper is at six. You are not on the list. DONG. |
| `clapperSock` | The same, with his favour done (`story.md`) | Old Clapper | DONG. Supper is at... mmf. Is that a sock? For me? I still have to ring. But softly. |
| `clapperDown` | Exit opens on floor 3 | Old Clapper | Dong. Fine. Tell him I want my afternoons back. |
| `morel` | Mother Morel wakes | Mother Morel | Look at you, all skin and armour. Sit down! You will eat or you will regret it. |
| `morelSoup` | She wakes, with her favour done | Mother Morel | You ate? All of it? Well. Then this is only to help it settle. |
| `morelDown` | Exit opens on floor 6 | Mother Morel | All right, off you go. Take a scarf. He never eats properly either. |
| `hog` | The Hoarfrost Hog wakes | The Hoarfrost Hog | (Came second at the winter fair. Has not got over it. Is looking at you.) |
| `hogRibbon` | He wakes, with his favour done | The Hoarfrost Hog | (Reads the ribbon. Reads it again. Would now like to show you how he won it.) |
| `hogRibbonDown` | Exit opens on floor 9, with his favour done | The Hoarfrost Hog | (Lies down on his ribbon, so that nobody can take it back.) |
| `hogDown` | Exit opens on floor 9 | The Hoarfrost Hog | (Accepts that you are, narrowly, the winners. Lies down in a sulk.) |
| `king` | The Lantern King wakes | The Lantern King | Visitors! Thirty years, and NOW people come to see me? |
| `kingCard` | He wakes, with the card signed | The Lantern King | A card? For me? Signed by... all of you? One moment. I have something in my eye. Defend yourselves. |
| `won` | End screen, run won | | The King sniffs. "You came all this way. For the lamps?" Somebody says thank you. He is quiet for a long time, then asks for his old job back. Tonight the whole town looks up. |
| `wonCard` | After `won`, with the card signed | | The card hangs in the lamp store now, where he can see it from his chair. |
| `wiped` | End screen, run lost | | The King sends you home with a note: "Nice try. Bring snacks next time." The lamps can wait one more night. |

The `won` text gives the team lead a wrap-up question: who keeps our lights on without being thanked?

## The intro

The owner, 2027-01-01 (#171): "have a slowly scrolling intro text into the world and the story quest when a player enters the floor 0 that explains the setting and mission."

| English | German |
| --- | --- |
| The town without a light | Die Stadt ohne Licht |
| There was once a town that never got dark. Every evening for thirty years, one man lit its lamps. | Es war einmal eine Stadt, in der es nie dunkel wurde. Dreißig Jahre lang zündete ein Mann dort jeden Abend alle Lampen an. |
| One night they all went out. He had carried the lights down the cellar stairs and made himself a crown of them. Now he is the Lantern King. | Eines Nachts gingen sie alle aus. Er hatte die Lichter die Kellertreppe hinuntergetragen und sich daraus eine Krone gemacht. Jetzt ist er der Lantern King. |
| Below lies what the town used and then forgot: a cellar, a kitchen garden, an ice house. Whoever was left there works for him now. They are not wicked. He was only the first to ask. | Unter der Stadt liegt, was sie einmal gebraucht und dann vergessen hat: ein Keller, ein Gemüsegarten, ein Eishaus. Wer dort zurückblieb, arbeitet jetzt für ihn. Böse ist davon niemand. Er hat nur als Erster gefragt. |
| The mayor is looking for volunteers: you. Go down together, past a bell, a cook and a hog. Ten floors down waits the King. | Der Bürgermeister sucht Freiwillige: euch. Geht zusammen hinunter, vorbei an einer Glocke, einer Köchin und einem Eber. Zehn Ebenen tiefer wartet der König. |
| Bring the lights home. | Bringt die Lichter nach Hause. |

It says what the story quest is about (`story.md`: the bosses are not wicked, only forgotten), and nothing of favours, which a team lead can switch off. That nobody ever said thank you is left for the players to find out. Words in `apps/game/src/prologueText.ts` and `german/prologue.ts`, the rules there too, drawn by `prologueView.ts` (`#prologue`). Not `intro.ts`: that is the films of the bosses.

- **When:** where a run begins: in the yard, and where one plays alone with thumbs on the first floor of the run. Once a run: the tab remembers the run (`cc.prologue`), so neither a reload nor the way back up brings it again. What was read before the lead started the run counts for that run. The next run has it again. Not for who joins further down, goes on with a saved run or is the host.
- **How:** a dark strip down the middle of the game, over 40 s from the title to the last line, which stays for 5 s; then it goes by itself. On the phone page and in the app, where the game waits for it, it rests there until "Go on" is pressed, so that a run never starts by itself. At most 116 words in either language. It loses at most 100 ms to a frame, as a caption does, so a slow computer shows it longer. It hides and its time stands still behind what hides the captions too: the help, a camp, the film of a boss, the end screen, the app's purchase, and in a cramped window the open chat or class guide. Alone with thumbs the game goes on meanwhile.
- **Skip:** the button, or the key that closes a caption (X), which closes only what can be seen; B on a controller.
- **Nobody waits for it.** With mouse and keys the game goes on under it: one can walk, change the class, chat and use the help, and the strip takes no clicks but on its button. The sign at the stairs stands over it. It goes when the party goes down. Whoever plays alone with thumbs reads it while the game waits.
- **Never two texts at once.** The page below, the practice card, the captions and the lines of the quests wait for it. Whoever has read it to the end does not get `yard1`, `yard2` or `late` any more, which say the same in short; whoever skips it does. The page below is still due if the party went down meanwhile: it comes where the next run begins.
- **Less motion:** it stands still as a page, is scrolled by hand where it does not fit, and stays until "Go on". Closed within 15 s it does not count as read.
- **Again:** "How it all began" in the help panel, standing still; on a phone and in the app it is at the end of "How to play".

## The two pages after the intro

Feedback from players, passed on by the owner (2027-01-02, #175): after the story, new players need the screen explained and how the classes work together. Both pages come after the intro, in a session of a team only. The owner has approved the English words.

| "Your screen" | "Dein Bildschirm" |
| --- | --- |
| List at the top: Your team: everybody's health and calls. | Liste oben: Dein Team: wie es allen geht und wer gerade ruft. |
| Map: The coloured dots are your team. | Karte: Die farbigen Punkte sind dein Team. |
| Chat (Enter): Write to the others. Esc takes you back to the game. | Schreib den anderen. Mit Esc bist du wieder im Spiel. |
| Microphone (V): Talk to the others. Press again to go quiet. | Sprich mit den anderen. Drück noch einmal, und du bist stumm. |
| To me (G): Everybody sees on their map where you are. Press again to stop. | Alle sehen auf ihrer Karte, wo du bist. Noch einmal drücken beendet es. |
| Rescue needed (R): Calls the Clerics, or everybody if there is no Cleric. Press again to stop. | Ruft die Clerics, oder alle, wenn es keinen Cleric gibt. Noch einmal drücken beendet es. |
| Help (H): All controls, and these two pages again. | Die ganze Steuerung, und noch einmal diese zwei Seiten. |

| "Nobody does this alone" | "Allein schafft das niemand" |
| --- | --- |
| Warrior, the tank: Goes in first and shouts, so the fiends come for you and not for your friends. | der Tank: Geht zuerst hinein und brüllt, damit die Gegner auf dich losgehen und nicht auf deine Freunde. |
| Cleric, the healer: Stays behind the Warrior and keeps everybody on their feet. | der Heiler: Bleibt hinter dem Warrior und hält alle auf den Beinen. |
| Ranger, from far off: Shoots from behind, slows fiends with a net and can scout unseen. | aus der Ferne: Schießt von hinten, bremst Gegner mit einem Netz und kann ungesehen vorausgehen. |
| Battlemage, against groups: Strikes whole groups and marks a boss so everybody hurts it more. Is fragile: stay back. | gegen Gruppen: Trifft ganze Gruppen und markiert einen Boss, damit alle ihm mehr schaden. Hält wenig aus: Bleib hinten. |
| Rogue, close in: Hits harder while a fiend is busy with somebody else. | ganz nah dran: Trifft härter, solange ein Gegner mit jemand anderem beschäftigt ist. |
| Let the Warrior go first, then strike. | Lasst den Warrior vorgehen, dann schlagt zu. |
| Hurt? Stay near the Cleric and call "Rescue needed". | Verletzt? Bleib beim Cleric und ruf „Rescue needed“. |
| A friend is down? Stand by them until they get up. Two of you are quicker. | Jemand liegt am Boden? Bleib daneben stehen, bis er wieder aufsteht. Zu zweit geht es schneller. |

Words, places in the picture and rules in `apps/game/src/briefingText.ts`, German in `german/briefing.ts`, drawn by `briefingView.ts` (`#briefing`). The names of buttons and classes are English for everybody; the keys are those the player has chosen.

- **When:** as soon as the intro has gone, read or skipped, until the player has closed them once in this tab (`cc.briefing`): later runs tell the intro again, but not these. A reload before that brings them again. The start of a run leaves the open page as it is. Who goes down with one open has not closed it: they come again in the next run. Who joins further down gets them when the party comes up to the yard, after the intro. Not for the host, and not on `/playphone/` or in the app, whose build leaves them and the picture out.
- **Nobody waits for them.** They lie over the play area and take no clicks but on their buttons (and where they have to be scrolled): one can walk on behind them, and the chat beside the game can be used. The name of the place and the hero panel make room. They do not come while somebody writes, nor while the hero panel is used (name, class, colour) and for 10 s after that (`CHOOSING_MS` in `heroPanel.ts`). They go when the floor is left.
- **What has to be seen all the same:** the notice of the corner (the lead has paused or has yet to start, too early, the session ends soon) stands in the head of the page, beside its title. "Host controls" lies over the page.
- **Buttons:** "Skip" closes both, "Go on" or the key that closes a caption (X) turns the page, "Back" goes back.
- The page below, the practice card and the captions wait for them.
- **The picture** (`apps/game/public/screen.webp`, under 50 KB, fetched while the intro is there) is the real game with made-up people, from `tools/guides/screen.ts`, which compares the places of its parts with `PLACES` in `briefingText.ts` (`--check`: without a new picture). Numbers on it lead to the texts beside it, so the words can be in any language. Take a new one when the screen changes.
- Where the server has no voice chat, the microphone is left out.
- **Again:** "Your screen" and "Nobody does this alone" in the help panel, on any floor. Alone, in local play, nothing comes by itself and the help has the second only.

## The page on entering

The owner's first players went down without asking anybody in the yard (#165). So a short page comes after the intro (in a session after the two pages above), over the game, and says what to do in four lines: staying together and helping up, the secrets, gear and gold, red on the floor. The words are in `apps/game/src/welcomeText.ts` and `german/welcome.ts`, the rules there too, drawn by `welcomeView.ts`.

- It comes by itself where a run begins (the yard; where one plays alone with thumbs, the first floor of the run) and until "Got it" has been pressed once in this browser (`cc.welcome`). Whoever joins further down, or goes on with a saved run, does not get it in that run.
- With mouse and keys the game goes on under it: one can walk, only the button takes a click, and the key that closes a caption closes it. It goes by itself when the party goes down. Whoever plays alone with thumbs reads it while the game waits.
- The practice card and the first caption come after it.
- Again: "What to do" in the help panel; on a phone and in the app the same lines are at the top of "How to play".

## The guided first minute

A card above the skill bar, only on the own screen, one step at a time. An action done before its step ticks it silently, so people who play ahead skip through. Target: under 60 s for a first-timer.

| Step | Text | Done when |
| --- | --- | --- |
| `walk` | Walk: click the ground, or use W A S D or the arrow keys. (All keys here are the defaults; the texts name the chosen ones, `docs/specs/access.md`.) | Own hero has moved 150 units in total |
| `attack` | Attack: click a barrel, or stand by it and press Space. | Own input has Attack |
| `skill1` | by class, below | Own input has Skill1 |
| `skill2` | by class, below | Own input has Skill2 |
| `skill3` | by class, below | Own input has Skill3 |
| `dodge` | Dodge: press Shift. In the leap nothing can hurt you, but it takes 20 of your coloured bar. | Own input has Dodge |
| `stairs` (surface) | The stairs lead down. Walk to them. The party leaves together: click them or press E once everyone is near. | Own hero within 190 of the stairs |
| `friends` (deeper) | The coloured dots on the map are your team. Stay with them: nobody does this alone. | 8 s |
| `done` | That is it. 4 and 5 are strong skills for hard fights, Q drinks a potion, H shows all controls. Down you go. | 8 s, then the card closes |

| Class | `skill1` | `skill2` | `skill3` |
| --- | --- | --- | --- |
| Warrior | Press 1: you spin and hit everything around you. | Press 2: you shove fiends away. | Press 3: you shout, and fiends near you come for you instead of your friends. |
| Cleric | Press 1: heal a hurt friend. If nobody is hurt, nothing happens. | Press 2: a healing circle, for when friends are hurt. | Press 3: a flash of light pushes fiends away. |
| Ranger | Press 1: a fan of arrows. | Press 2: a net that slows fiends. It waits until there is one. | Press 3: fiends cannot see you, until you attack. |
| Battlemage | Press 1: moonlight falls on a group. | Press 2: a wave pushes fiends away. | Press 3: a ray through everybody in a line. |
| Rogue | Press 1: you leap at a fiend and back. | Press 2: fiends in front of you stumble. | Press 3: fiends cannot see you, and your next hit counts double. |

Under `skill1`, small: "A right click uses it too; Help can give it another."

- **The fourth ability and the ultimate** are only named in the last step: five skills in a row would be too much for the first minute.

- **Judged by the press, not the effect.** Mend, Healing Circle, Taunt and the net do nothing without a target, so no practice dummies are needed. After such a press the card shows "Good." for 1 s.
- **Buttons on the card:** "Next" (this step) and "Skip practice (X)". Nobody can get stuck.
- **Changing class** in the yard rewrites the skill steps and unticks them.
- **If the party goes down** before the card is done, it carries on below, with `friends` in place of `stairs`.
- **Remembered:** finished or skipped sets `cc.guide = "done"` in the browser, and the card does not come back. Help (H) gets the option "Practice again". `?watch` and `?stress` never show it.

### With the thumbs

On `/playphone/` and in the app (#151). The same card and rules, but for these:

| Step | Text |
| --- | --- |
| `walk` | Walk: put your left thumb on the left half of the screen and push the way you want to go. ("right" with the left-handed setting) |
| `attack` | Attack: hold the large button. It takes the nearest fiend by itself. |
| `skill1` to `skill3` | The sentences below "Press 1:", with "Tap the glowing window:" in its place. Small, under the first skill of its kind (`useOf`): one that goes one way: Held, it shows its reach. Slide to aim, let go to use it. One for a friend, if there are healers: Or hold it, and slide to their face. One all round the hero: nothing |
| `dodge` | Dodge: tap the boot. In the leap nothing can hurt you, but it takes 20 of your coloured bar. |
| `friends`, left out without healers | Your healers follow you by themselves. Their faces at the upper left show how they are. |
| `done` | That is it. The other two windows are for hard fights, and the flask heals you. The pause explains it all. |
| Tip `potion` | Hurt? Tap the flask to drink a potion. |

- **The control that is meant glows** (`data-wants` on the page, `theme/playphone.css`) in place of the arrow: a far barrel would lead a beginner into a pack.
- A run begins on floor 1, so there are no `stairs`. Packs wait for who comes near, so there is time to read.
- The card stands below between the thumbs, where the box of a deed and the words for burrs and the like are; it waits while one of them is there, and while a skill is aimed.
- "Next" and "Skip practice" work while the other thumb holds the stick. "Practice again" is not in the pause: "How to play" there says the same.
- **No button of it takes a press in its first 0.6 seconds** (`src/freshPanels.ts`), nor when others come under the finger: as "Good." takes "Next" away, as a tip comes or goes. An impatient second tap would else end the guide for good.
- **Not done (#151):** the words are those for thumbs with the usual settings. With a game controller the steps are ticked as well, but the card names and lights the windows on the glass, and its two buttons need a finger. With automatic aim off, "It takes the nearest fiend by itself" is not true. Who has changed these has played before, as the settings are not asked for at the start. "How to play" names the buttons of a controller.
- It comes once on a device, also in a run that goes on, if it has not been finished or skipped.

### Tips when it happens

One line in the same card, once per browser (`cc.tips`), shown for 6 s even after a skip.

| Key | Trigger | Text |
| --- | --- | --- |
| `revive` | Another hero is down on screen | A friend is down. Stand next to them to help them up. |
| `potion` | Own health below half, and a potion left | Hurt? Press Q to drink a potion. |

## Screen rules

| Element | Place | Stays | Hidden while |
| --- | --- | --- | --- |
| Guide card | Bottom centre, above the skill bar; the gear card moves above it | Until done | Camp, own hero down, run over, join form, help open |
| Story caption | Top centre, below the boss bar; speaker in bold, at most 2 lines | `3 s + 50 ms per character`, at most 10 s; click closes | Camp, run over, help open; the caption of a place also in a fight |
| Camp line | In the camp panel, above the cards | The whole camp | |
| End line | End screen, under the title, above the reward | Until restart | |

- Text is at least 16 px DOM text on a dark panel. Names use the colour and fonts of `interface.md`.
- **Ten heroes:** nothing is added over other heroes. One small arrow, own screen only, points at the nearest whole barrel (`attack`) or the stairs (`stairs`). The card covers at most 520 x 90 px of 1280 x 720 and takes no clicks outside its buttons. It is the same for 1 to 10 players.
- **One caption at a time;** a new one replaces the old. A boss line outranks a yard line.
- **Delay:** steps are judged from own inputs and the predicted own position, so they react at once. Captions follow server state and may be one round trip late, which does not matter. Each key shows once per run (seed); a restart shows them again.

## Late joiners

A late joiner already drops in beside a teammate. They get `late` and the same card; the world does not pause. The one change on the server: whoever joins a run on floor 1 or deeper is **settling** and has `hero.away = true`, so the stairs, the boss waking and the King's puzzle do not wait for them. Settling ends after 3600 ticks, when they press Use, or when a camp starts (so their boon pick is waited for). They play, take damage and get loot as usual. It is not shown in the roster.

## Data, server and protocol

| Where | Fields |
| --- | --- |
| Client, stored | `cc.guide` ("done" or absent), `cc.tips` (keys seen) |
| Client, guide | `step`, `ticked` (set of step ids), `travelled`, `lastPosition`, `stepTicks`, `heroClass` |
| Client, stored in the tab | `cc.places` (run and the places told), `cc.prologue` (run, and whether its intro was read to the end), `cc.briefing` (that the two pages after it were closed, or the run that went down with them open) |
| Client, story | `runSeed`, `shown` (keys), `current {key, until}`, `exitWasOpen` |
| Client reads (exists) | own input buttons and position, `room.level`, `floor.camp`, boss `type` and `state`, `exitOpen`, `summary.won`, own and others' health, containers and broken |
| Server only | `settlingTicks` per player in `Session`; sets the existing `hero.away` |

No protocol change, no version bump, no change to `packages/sim`. All text lives in `apps/game/src/storyText.ts`, keyed as above; the story in German in `german/story.ts` (`language.md`).

## Build order

1. `storyText.ts` and `story.ts` (which key is due, no DOM); captions, camp line, end line.
2. `guide.ts` (step state, no DOM) and its card, Skip, Next, "Practice again".
3. Arrow marker, tips.
4. Settling in `services/game`.

The existing class panel (`GuideView`) stays as the reference; name the new files so they are not confused with it (`practice.ts` is fine).

## As built

| What | File in `apps/game/src` |
| --- | --- |
| Every word | `storyText.ts`; of the intro `prologueText.ts`, of the two pages after it `briefingText.ts` |
| Which caption is due | `story.ts` |
| Steps, tips, place of the arrow | `practice.ts` |
| Page and browser storage | `onboarding.ts`, `onboardingView.ts` |

Settling is in `services/game/src/session.ts`. Where the table above leaves room:

- The run gets a new seed when the lead starts it. What was read in the lobby is not shown again then.
- `yard1`, `yard2` and `late` are left out once the intro has been read to its end.
- `yard2` waits until `yard1` has gone, and comes on the surface or floor 1 only, to those who have seen `yard1`. A new floor ends the caption under way.
- **The places** (`placeCrypt`, `placeMoss`, `placeIce`; words in `story.md`): on arriving from above at floors 1, 4 and 7, once a run. They come after the camp, after `yard2` and after any line about the quests, and are dropped when the party leaves the floor. `yard2` waits for the practice card, so a player who leaves practice unfinished on floor 1 does not see `placeCrypt`.
  - Like every caption but a boss's they wait while the own hero stands by the floorkeeper (`floorkeeper.md`).
  - They keep out of fights: with a fiend awake within 400 of the own hero they wait or hide, their time stands still, and they come (back) after 1.5 s without one.
  - Who joins on such a floor gets `late` only, and the caption of the next place further down. Coming up from below is no arrival.
  - The tab remembers which have been due (`cc.places` in the session storage, with the run), so a reload tells none again, also not one that was still waiting.
- A boss speaks only to those who have seen it asleep: who joins in the middle of the fight gets `late`.
- A frame takes at most 100 ms from a caption's time: a computer that stalls or draws slowly shows it longer, or it would be gone unread.
- Captions, `friends`, `done` and tips do not run out while something covers them. Where the panels lie over the game and the window is under 560 px high or 1040 px wide, that includes the open chat and class guide.
- Whoever has found the stairs before going down is not told of `friends` below.
- "Good." comes after every skill of every class, without a Next button. X closes a tip first, then skips the practice.
- `?watch` shows the captions but no card; `?stress` shows neither.
- On phones captions take up to four lines, since the text stays at 16 px.
- Settling is kept with the player, so a reload neither starts nor ends it; coming back after the hero has left (30 s) counts as joining. Joining during a camp is not settling. When everybody connected is settling it ends at once, or nobody could wake a boss. The roster tells who is settling (#109), so the sign at the stairs and the line at the thank-you card count as the server does; the newcomer is not marked in any way.

## Acceptance criteria (headless)

1. Every key above has its text; all `camp2` to `camp10` exist; none is over 200 characters.
2. For each class, feeding walk, Attack, the three skills, Dodge and a position at the stairs finishes the steps in order; in reverse order it finishes just the same.
3. A Mend press with nobody hurt completes its step. Skip and finish both store `done`; with `done` stored no step is shown; "Practice again" clears it.
4. A class change unticks only the three skill steps. A change of floor level replaces `stairs` with `friends`.
5. Story picker: each key once per run, again after a new seed; the four boss wake and fall keys fire on their states; a join on floor 4 gives `late` and never `yard1`.
6. Session: with two heroes at the open stairs, ready, and a new joiner far away, the party leaves; after 3600 ticks or after the joiner's Use it waits for them. A camp that starts clears settling. A join in the lobby never settles.
7. Browser smoke test with `?online`: the card appears for a new browser, X closes it, a reload does not bring it back.

Whether it is under a minute and clear to non-gamers needs a human play test.
