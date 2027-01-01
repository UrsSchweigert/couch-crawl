# Session limits (M1-13)

| Plan | Players | Time |
| --- | --- | --- |
| trial | 2 | 1 hour |
| team | 10 | 4 hours |

The server sets the plan when it creates a session; no client can. On one's own computer `SESSION_PLAN=team` on the server makes team sessions (`npm run dev` does), anything else is a trial. Time is wall-clock time from the first start, through pauses, restarts and an empty session. A booked session can be joined 10 minutes before its start; the run waits for the start, and those minutes do not count (#157). The lobby before the first start has no limit, but an unbooked one no longer keeps the server awake four hours after the last new player came. On a public server (`CREATE_KEY` set) only the owner's key makes a session directly; everybody else, trials included, comes in by a booked link (D19). A page opened there without a link (`/play/?online`) says so and leads to the account page. Ten minutes before the end the players and the lead are warned (`timeLeft`); at the end the session ends.

## Browsers

Written down on 2026-12-26 (#123). "Tried" means that somebody or something has run it there:

| | What has been tried |
| --- | --- |
| Chromium (the base of Chrome and Edge) | all browser tests, with every push, without a graphics chip |
| Chrome 159, Safari 26 on a Mac | the owner's measuring runs of 2026-12-26 ("Measured on real computers" below): the game, not a session, no voice |
| WebKit for Linux (the engine of Safari) | the workflow "Browsers" (`browsers.yml`) |
| Edge itself, iPad, any Android tablet | nothing |
| Firefox | **not supported** (the owner, 2026-12-27; the website says so). Nothing blocks it |

The website names only what is in the first two rows. When a row changes, change it there too (`apps/site`, "What your IT will ask", and the sheet for the IT department, `tools/it-sheet`, which also names what has not been tried).

**What a browser needs.** WebGL, and the youngest things that the page uses: module scripts, `:has()` in style sheets, `AbortSignal.timeout`, `Object.hasOwn`, WebSockets. By their release notes that is about Chrome and Edge 107, Safari 16 and Firefox 121; the page asks for the things, not for the version. `apps/game/public/able.js` looks before anything of the game is loaded and before a name is typed, says what is missing, names Chrome or Edge on a computer, and hands over the link. Where only WebGL is missing it also offers a reload, since a browser can lose it for a while. The connection test asks for the same things and says "It is too old". The file is ES5, so that an old browser can read it. Without WebRTC the game goes on without voice.

**On GitHub in WebKit** (`E2E_BROWSER=webkit npm run e2e:account`, and so on): joining by link, playing, losing the connection and coming back, the end screen, the account, operator and connection-test pages, a restart of the server, chat, the phone page, the notices of this section, and voice where there is WebRTC. Left out, each with its reason:

| Left out | Why |
| --- | --- |
| What a phone's home screen makes of the manifest | only Chromium tells a test; Safari's own tags are looked at in the Chromium run |
| Reading the clipboard | tests may not in WebKit (nor in Firefox); what the page wrote is kept beside it |
| Ten players at once, bosses' introductions, `?measure`, the other specs of `npm run e2e` | they test the game rather than the browser, and take long without a graphics chip |
| Voice in WebKit, if the test's build has no WebRTC | the test then says that it is left out; Safari is tried by hand (`ops/HUMAN_TODO.md`) |
| The connection test's three ways of voice (`checkVoice.spec.ts`) | they look inside the browser's connections; in Safari tried by hand with `/admin/check.html` |
| A real microphone, echo, sound itself | the test makes its own tone in the page |
| Compressed art, a real graphics chip, the memory of an iPad | CI has none of them |

**What the runs showed.** Repaired, and confirmed by the second run: after a reload Firefox kept the size of session last chosen, so a credit for another size was not offered first; and Firefox stops drawing windows that others hide, which only the test machine has.

**Voice.** WebKit: it works from beginning to end (hearing, muting, a reload, removing). One "AbortError" that nobody caught was left: the voice library runs its start of the audio where nothing catches it. The game now puts its own in that place (`guardAudioStart` in `apps/game/src/voiceLink.ts`).

**Why Firefox is out.** Until 2026-12-27 the workflow ran in Firefox too, and the voice test failed there every time. In GitHub's Firefox even two connections in one page, with no server, offered no address of their own, which points to the test machine rather than the game; nobody has tried voice in a real Firefox. The rest of that run had been passing. To try again, `E2E_BROWSER=firefox` still works (`e2e/browser.ts`), and `e2e/voiceTrace.ts` prints after a failure how far each connection got.

It is a workflow of its own, with every push to `main` and by hand: a release waits for CI only, so this neither delays nor stops one. Look at it before a release.

## Tablets

The game opens on a tablet, but the page says first that a computer is needed to play well, with ways to send the link there and "Play on this tablet anyway". Until that is pressed nothing of the game is loaded and no seat is taken; a reload of the same tab does not ask again. The reason: the brief leaves tablets out of 1.0. The controls are made for keyboard and mouse, an iPad may have to take the original pages (no BC7), four times the graphics memory, and whether Safari's memory lasts there is not known. It is no wall, because a tablet with a keyboard may do and somebody may have nothing else.

- Told as tablets: iPads, also when they call themselves Macs, and Android tablets. An Android tablet that asks for desktop pages looks like a Linux laptop and gets the game at once; so does a Windows computer without its keyboard.
- The pages of the team lead and the operator work on an iPad: tested in Chromium at 820 x 1180 and 1180 x 820 with touch, not on a real one.

## Phones

`/play/` tells a phone to use a computer. The owner's solo page `/playphone/` is the exception, with limits of its own: `phone.md`.

## Sessions at once

Measured on 2026-12-26 on a t4g.small of its own, credit mode "standard" as the game server had then, starting with no credits (#120, run 51988478389; voice not included). **Not passed.** One session of ten bots, two hours: all ten in the whole time, 20 snapshots a second, but the tick took 6.1 ms at p95 (limit 4), one tick in ten was late and the worst second had 47 ticks of 60. The machine used 35 % of one processor and was refused 55 %: it wants more than the 40 % it may use for good, and is held back once its credits are gone (worst from minute 40 on). Two sessions at once: 59.3 ticks a second; three: 54.3, and 31 in the worst second. So the "Capacity" setting in the operator panel stays at 1, its default. The same run with the credit mode "unlimited" (run 52008770649) held 60 ticks a second throughout, with 58 late ticks in 432,029 and 1 % refused; the tick took 4.03 ms at p95, 0.03 over the limit, so by the letter still not passed. It used 53 % of one processor. Two sessions at once passed (p95 2.5 ms); three held 60 ticks a second with p95 up to 3.4 ms and used 75 %. The live server has the credit mode "unlimited" since 2026-12-27: the owner approved it and switched the running server themselves, and `infra/aws/create.py` gives it to a new or replaced one. It costs what is used above 40 % of one processor, by AWS's list price about a cent or two for a session of ten (not yet seen on a bill). Not measured on the live server itself, nor with voice. On 2026-12-27 the owner set "Capacity" to 2 in the operator panel. Since #157 the lobbies of the next sessions can be open for the last 10 minutes of the ones before; that was not measured.

## Atlas pages

The game always has `atlas` (what every floor uses), `living` (small plants and critters) and the heroes of the classes that somebody plays, on floor 0 and in the start download too since there are five (#168, "Five classes" below). On top come, with compressed pages, those of three floors: the one the party is on, the one before and the next one, also across places. The last hall is the exception (owner, 2026-12-23, #72): it is not loaded ahead, so floor 9 keeps floors 8 and 9, and floor 10 only its own, since nobody goes back up. Its files are fetched into the browser's cache on floor 9, not decoded. With the original pages it is only the floor the party is on ("Original pages" below). All else is freed. Lists: `apps/game/src/pages.ts`. `tools/art/test/atlas.test.ts` checks:

| Limit | Value | Now |
| --- | --- | --- |
| Download at the start: `surface`, one's own class with its plain weapon, and the Cleric for the healers who come along; of the others when somebody joins with one | under 10 MB | 6.2 MB (Warrior or Battlemage with Clerics); 8.3 while all three came at once |
| Download a floor adds to the one before | under 7 MB | 6.6 MB (floor 9), 6.3 (floor 6), 6.0 (floor 10) |
| The floors kept and all three heroes, counted in original pages; compressed it is a quarter | under 480 MiB (600 until #72) | 470 MiB (floor 7, where two places meet; 479.1 with the pages of quest, the King's Staff, host, holiday, shrines and secrets), 462 (floors 8 and 9); 594 (floors 9 and 10) while the last hall was loaded ahead |
| Graphics memory with the original pages: one floor and all three heroes | under 480 MiB | 462 MiB (floor 9) |
| The Casting Hall (floor 13, `foundry.md`) with all four bosses, all three heroes and every extra page, counted in original pages; compressed it is a quarter | under 640 MiB, its own limit | 633 MiB, so about 158 compressed |
| The same with the original pages, where the four bosses are shown at half their size (`halvedPages`) | under 330 MiB, its own limit | 320 MiB; 633 at full size |
| Better weapons and armour of the heroes (#65), on top of that; all looks of all classes worn at once | under 160 MiB, download under 8 MB | 148 MiB, 6.7 MB |
| Of that, the quest page (`quests`), only with a quest on; not in the 462 | under 4 MiB | 2.1 MiB (1.8 until the new cage, #117; the new gates, #118, take no more) |
| Of that, the things of the King's Staff (`staff1` to `staff9`, #74 to #76), only with that quest on, one page at a time, that of the floor the party is on; not in the 462 | under 2 MiB each (3.5 for one page until #75), under 0.12 MB of download each | 1.1 to 1.9 MiB, 0.05 to 0.10 MB; all nine 0.65 MB |
| Of that, the shrine page (`shrines`, #83), on floors with a shrine; not in the 462 | under 1.5 MiB, under 0.2 MB of download | 1.3 MiB, 0.08 MB |
| Of that, the floorkeeper (`keeper`, #169), loaded where he is first in view, floors 1 to 9; not in the 462 | under 0.5 MiB, under 0.06 MB of download | 0.4 MiB, 0.03 MB |
| Of that, the chests with a name (`named-...`, #166), one place's page at a time, loaded where the first is in view, floors 1 to 9; not in the 462 | under 0.4 MiB, under 0.04 MB of download | 0.34 MiB, 0.02 MB |
| Of that, the Supper bell (`bell`), on floor 3 only; not in the 462 | under 1.5 MiB, under 0.1 MB of download | 1.2 MiB, 0.08 MB |
| Of that, the small things (`smalls`: burrs, the dead lamp, the net, arrows, coals, what fiends spit, the chest with gear), on every floor, loaded after the start as soon as the first floor's own pages are in; not in the 462 | under 1.5 MiB, under 0.12 MB of download | 1.5 MiB, 0.12 MB |
| Of that, the things of a place's secrets (`secrets-...`, #78), one page at a time on floors 1 to 9; not in the 462 | under 3 MiB, under 0.3 MB of download | 2.9 MiB, 0.25 MB |
| Of that, the ghost of a kick-off's host (`hostghost`), only with a host; not in the 462 | | 2 MiB, 0.1 MB |
| Of that, the village (`village`, #94), on floor 0 only and never kept for another floor; loaded after the start download, under the loading screen | under 2 MB of download | 30 MiB, 1.1 MB |
| Of that, one holiday page (`fest-...`), only in its season | under 2 MiB | 0.8 MiB at most (`fest-lunarnewyear`) |
| Each page | at most 4096 pixels either way | 4096 x 4018 (`stumphorn`) |

In MiB of original pages, normals at half size included, with all three heroes; a party without a Warrior has 63 less, without a Cleric 56, without a Ranger 38:

| Floor | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Three floors, on floor 9 two and on floor 10 one (kept if compressed, at a quarter of this) | 249 | 244 | 370 | 411 | 438 | 401 | 443 | 468 | 462 | 462 | 310 |
| The floor alone (kept of the original pages) | 209 | 204 | 230 | 370 | 206 | 233 | 401 | 206 | 231 | 462 | 310 |

**The Old Foundry** (floors 11 and 12, #164): its stone is the page `foundry`, its five fiends have pages of their own
(`COATS` in `pages.ts`), and nothing of it is on a page that floors 1 to 10 load. Both floors are kept together, loaded on
arrival as a hall is: 361 MiB counted in original pages, so 90 compressed; with the original pages 258 on floor 11 and 361
on floor 12. Floor 11 adds 4.3 MB of download, floor 12 4.0. On floor 12 the files of the Casting Hall are fetched ahead
(16 MB, its four bosses, which the browser mostly still has), not decoded.

With every extra page at once (quests, the King's Staff, secrets, shrines, host's ghost, the largest holiday, the Supper bell, what a boss throws and the small things), worked out from the files, 2026-12-28, after the fiends were packed anew; the floorkeeper (0.4, 2026-12-31) and the chests with a name (0.34, 2026-12-31) come on top. Floor 7 has 0.4 MiB left, floor 9 has 5.7: the next picture for every floor needs room made first:

| Floor | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Three floors | 257 | 255 | 381 | 424 | 450 | 413 | 455 | 479 | 473 | 473 | 319 |
| The floor alone | 217 | 216 | 241 | 383 | 218 | 244 | 413 | 217 | 242 | 473 | 319 |
| Of that, the King's Staff | 1.1 | 1.1 | 1.3 | 1.3 | 1.8 | 1.2 | 1.2 | 1.4 | 1.4 | 1.9 | 0 |

Measured in headless Chromium with the original pages, three heroes of three classes and the look of each floor's start gear, 2026-12-24 (#93): 181, 186, 226, 366, 207, 234, 406, 213, 233, 470 and 313 MiB for floors 0 to 10.

The Casting Hall, measured in headless Chromium with the original pages, six bots in better gear (121 MiB of it), 2026-12-30 (#160): 722 MiB before, 412 with the bosses at half size. On the phone page with the phone's compressed copies, three heroes: 40 MiB. Nobody goes there by the way of another floor but the last hall, whose King is loaded anew at half size.

Pages with few sprites of many sizes (`atlas`, `quests`, `staff1` to `staff9`, the secrets) and the second pages of figures are packed nested instead of in rows since 2026-12-25 (`nest` in `tools/blender/pack.py`): the same pictures on up to 5 MiB less. A page of at most eight sprites is tried in 2,500 orders since #118, which is what the larger arch needed: 0.08 MiB less for `quests`.

This is what fiends and bosses at twice the canvas cost, and the owner's choice (2026-12-22: "all bosses", "yes. always keep three floors"), with the exception for the last hall since 2026-12-23; before, one place at a time was loaded and the limit was 300 MiB. Not yet tried on an office laptop with shared graphics memory. If it is too much there, the cheapest cut is the bosses' second pages.

While the game runs, pictures are decoded beside it (`pageLoader.ts`): on an M1 Pro the largest page stops the game for 30 to 50 ms, seldom 90, instead of 200 to 240 ms.

Weapons and armour of the heroes (`warrior_w1` and so on, #65): only the looks somebody wears are loaded, and freed 10 s after the last one is gone; the plain weapons are loaded at the start. Taking the weapon out of the figures made room for the plain weapons as pages of their own, so the start and the table above are as before (156 MiB for the three heroes instead of 157). In MiB of graphics memory, normals included:

| | Plain figure and weapon | Fine weapon | Grand weapon | Fine armour | Grand armour | All of the class |
| --- | --- | --- | --- | --- | --- | --- |
| Warrior, compressed | 15.2 | 2.2 | 2.9 | 3.9 | 4.9 | 29 |
| Cleric, compressed | 13.7 | 4.0 | 4.7 | 1.4 | 2.2 | 26 |
| Ranger, compressed | 10.2 | 2.8 | 3.6 | 1.9 | 2.6 | 21 |
| Battlemage, compressed | 17.7 | 5.3 | 5.4 | 1.9 | 2.4 | 33 |
| Rogue, compressed | 12.3 | 4.3 | 5.1 | 1.6 | 2.3 | 25 |

All looks of the three older classes worn at once, the worst case for them, add 37 MiB compressed (39 to 76) and 9 MiB of download, Brotli-packed. With the original pages they add 148 MiB, so floor 9 can then reach 612 MiB. That needs a party of six or more in the best and second-best looks, seen on a computer without BC7 or with `?original`; online play on AWS otherwise uses the compressed pages, and one player alone adds at most 31 MiB.

### Five classes

Limits of their own for parties with a Battlemage or a Rogue (owner, 2027-01-01: "Raise them"), only for computers with compressed pages. **The three older classes keep every number above**, and so does the graphics memory with original pages, whoever plays. All are counted in original pages; compressed it is a quarter:

| For a party with a new class | Limit | Now, with all five | Held in fact |
| --- | --- | --- | --- |
| The floors kept and the heroes played | 600 MiB (480 for the older three) | 599 (floor 7 with every extra page) | 150 |
| The Casting Hall | 760 MiB (640) | 753 | 188 |
| Better weapons and armour, all looks worn at once | 270 MiB (160) | 261 | 65 |
| Download of these | 12 MB (8) | 11.3 | |

Figure and plain weapon take, as original pages: Warrior 60.5 MiB, Cleric 55.0, Ranger 40.5, Battlemage 70.8, Rogue 49.0; all five 275.7.

**Original pages: half the size.** `HEROES_MIB` in `pages.ts` is what floor 9 leaves for heroes, 161 MiB. A party whose figures take more is shown at half size, all of its heroes or none (`halvedHeroes`; owner, 2027-01-01: "Less sharp"). That is every party with four or five classes, and of those with three: Warrior, Cleric and either of the new ones, Warrior, Ranger and Battlemage, Warrior, Battlemage and Rogue, Cleric, Ranger and Battlemage, Cleric, Battlemage and Rogue. Warrior, Cleric and Ranger together stay as sharp as they were. Somebody who joins can change it during a run: the new pictures are loaded beside the old ones.

A hero whose pictures are not there yet is drawn as a shade for a moment. Heroes nobody plays any more are freed after 10 s, as their gear is.

## Original pages

Since 2026-12-23 only the pages of the floor the party is on are kept where the originals are loaded: a computer without BC7, `?original`, or a build without the copies (GitHub Pages). The files of the next floor and the one before are fetched ahead into the browser's cache, one after the other at low priority while nothing else of the art is loading, and not decoded; a floor change stops it. The loading screen now covers these loads too.

Measured in headless Chromium, one Warrior in local play, 50 Mbit/s, drawn without a graphics chip on a shared machine; the times are from the first frame of the new floor until its pages are there:

| | Three floors kept (before) | One floor kept |
| --- | --- | --- |
| Graphics memory on floor 7 | 380 MiB | 132 MiB |
| Graphics memory on floor 9 | 502 MiB | 383 MiB |
| Floor 7 to 8, and back | 0.5 s, 0.4 s | 1.9 to 2.1 s, 0.4 s |
| Floor 9 to 10, and back | 0.2 s, 0.3 s | 1.8 s, 2.5 s |

Two players online on one machine, 9 to 10 and back: 2.0 to 2.6 s and 4.9 to 5.5 s. Not measured on a real graphics chip. The boss floors 3, 6 and 9 gain least, since their own figures are the largest.

The later load does come from the cache. CloudFront sends the art with `cache-control: public, max-age=60` and an `etag` (`infra/aws/publish.sh`; checked on the live site). Within a minute the browser does not ask at all; later it asks once per file, gets a 304 without content and takes its own copy, so it costs a round trip and no download. A longer `max-age` would save the round trip but could mix old and new files after a deploy, as the names carry no version. GitHub Pages could not be checked from the cloud session.

## Compressed art (M1-33, default since 2026-12-23)

The game loads BC7 copies of the pages (`tools/art/compress.py`), a byte a pixel instead of four, so the graphics memory in the table above is about a quarter; three floors are kept, the owner's choice, but for the last hall. The download is larger, Brotli-packed: about 19 MiB at the start instead of 8, and about 32 MiB for floor 9's figures instead of 7. The owner chose this, so the download limits above hold for the original pages only. A floor that is not there within 0.3 s is covered by a loading screen. The copies are used by `scripts/solo.command` and on AWS. The originals are used on GitHub Pages, where the copies were not made, on a computer without BC7, and with `?original`. Not yet tried on an office laptop.

**The last hall is loaded on arrival** (#72). Measured in headless Chromium without a graphics chip, two players online (Warrior and Cleric) on one machine, files from the same machine: 121 to 123 MiB of art in graphics memory on floor 9, 76 on floor 10; the hall was there 1.1 to 1.3 s after the arrival, 1.5 s with the original pages. The fight waits for it, 30 s at most (`run.md`). With a cache on disk, as usual, all of the King's compressed files came from it on arrival; a browser that keeps its cache in memory only (a private window, and this measurement) fetched the two largest, 15 and 6 MiB, again. Not measured on a slow line, on an office laptop or on the live site.

## Frame rate: what counts as 60

Written down on 2026-12-26 (#121), before anything was measured on a company laptop. It is what the gate of M3 means by "60 fps". The figures are for one floor, with one setting of the lights:

| | At most |
| --- | --- |
| Mean time from one frame to the next | 17.5 ms |
| 95th percentile (19 of 20 frames are no slower) | 25 ms |

- Both have to hold, on every floor that is measured. A screen that shows 60 pictures a second gives 16.7 ms at best; the rest is room for a missed picture now and then.
- The time is that between two frames as the browser shows them, not the time the game works on one. Counted from three seconds after the last picture of the floor has arrived, while the window can be seen. The slowest frame is told as well, but decides nothing.
- A browser or screen that shows fewer than 60 pictures a second by itself, as with an energy saver, cannot pass. That says nothing about the game, and the result has to say so.

### How it is measured

`https://wickwardens.com/play/?measure` measures by itself, for people who are no developers (`apps/game/src/measure.ts`, `measureView.ts`): ten heroes of three classes in the gear of the floor fight a hundred of its fiends, with all effects, on floors 1, 7 and 9, each with the lights on and off, 16 seconds each. It takes about two minutes and the loading of the floors. Heroes and fiends are hurt but never beaten, floors and moves are the same every time, and there is no sound and no holiday.

- **`?measure=hall`** does the same in the Casting Hall alone, about a minute: ten heroes among all four bosses, who attack by their own clock and call their fiends. It is apart, since few ever come there: it would make the answer for a computer stricter than the game most people play, longer, and give the hall away. It tells the connection check nothing. Not yet run on a computer with a graphics chip.
- **The result** has mean, 95th percentile and slowest frame of each part, loading time, graphics chip, compressed art or not, size of the window, browser, plugged in or on battery (only Chrome and Edge tell), and how many pictures a second browser and screen show of an empty page. One button copies it. Nothing is sent and nothing is kept.
- A part counts once nothing has loaded for three seconds; the art fetched ahead for the floors beside is waited for up to a minute a floor. The fight begins anew each time those three seconds do, so that it does not depend on how fast the art came. So the slowest frame leaves out what a new floor costs in its first seconds. If the window goes out of sight the part begins again.
- The game does not give up sharpness or light by itself here, as it does in a session when it is slow. So "no" with the lights on does not mean that a session would be as slow: there the picture would become less sharp first, then lose its light.
- The simulation runs in the page as well, which in a session the server does; what a session costs instead (network, prediction) is not in it. No boss is fought. So the gate itself needs a real session:
- **In a session** `&figures` in the address, before a `#` if there is one, shows the same figures for the floor one is on in the lower right corner, with a button that copies those of all floors so far. Off without it, and the link for the players never has it. Here the game does give up sharpness and light, and the figures are kept apart for each. A browser or screen that shows fewer than 60 pictures a second cannot be told from a slow game there; the copied text says so and points to `?measure`.

### Measured on real computers

The owner's MacBook Pro with an M1 Pro, 2026-12-26, live v0.1.34, `/play/?measure`, compressed art, both browsers on the same Mac. It is faster than an ordinary company laptop, and does not reach 60 with the lights on. Mean, 95th percentile and slowest frame in ms; bold is what counts as 60:

| Floor, lights | Safari 26 | Chrome 159 |
| --- | --- | --- |
| 1, on | 36.5 / 53.0 / 185.0 | 19.3 / 25.3 / 374.8 |
| 1, off | 21.5 / 33.0 / 67.0 | **12.9 / 17.3 / 133.3** |
| 7, on | 41.4 / 56.0 / 106.0 | 21.7 / 32.7 / 34.2 |
| 7, off | 24.3 / 37.0 / 79.0 | **15.4 / 24.5 / 26.0** |
| 9, on | 46.9 / 61.0 / 82.0 | 25.6 / 34.2 / 175.0 |
| 9, off | 27.7 / 41.0 / 66.0 | 17.3 / 25.1 / 34.3 |
| Window, drawn at | 1510 x 1040, 2400 x 1350 | 1800 x 1009, 2560 x 1440 |
| Pictures a second of an empty page | 59 | 120 |
| Loading | 1.1 s, 0.6 MB (art was in the cache) | 2.2 s, 18.9 MB |
| Power | not told by Safari | plugged in |

- Safari takes 1.6 to 1.9 times as long as Chrome for fewer pixels.
- The lights cost 15 to 19 ms a frame in Safari, 6 to 8 ms in Chrome.
- On 2026-12-22 an M1 Pro had 11.2 to 11.4 ms with the lights on in a built-in browser (`ops/log/2026-12-22.md`), before much of today's picture was there. That was `?stress` on floor 1, where nobody strikes, so it is no exact comparison.
- Not measured yet: a laptop with ordinary integrated graphics, Windows, a run on battery.

### What a frame is spent on: the first figures

The owner's M1 Pro, 2026-12-27, live, `/play/?measure=why`, Safari 26, floor 9, window 1510 x 1078 drawn at 2400 x 1350, 59 pictures a second from browser and screen. In ms. "Page" is what the page itself works on a frame, "chip" how long it then waits for the picture, measured apart; the two overlap.

| Switched off or changed | Mean | p95 | Page | of it handing over | Chip |
| --- | --- | --- | --- | --- | --- |
| Nothing (twice) | 40.6, 40.7 | 50, 52 | 14.4 | 9.7 | 24, 22 |
| Lights off | 22.3 | 30 | 6.1 | 2.6 | 14 |
| No words and panels | 28.1 | 34 | 13.1 | 9.1 | 16 |
| Drawn at 1280 x 720 | 29.4 | 38 | 13.3 | 9.3 | 15 |
| No shadows | 34.5 | 43 | 10.5 | 6.3 | 22 |
| No sparks, blows and shots | 35.6 | 45 | 13.2 | 9.1 | 20 |
| No fiends | 36.2 | 46 | 11.7 | 7.4 | 24 |
| Drawn at 1920 x 1080 | 37.8 | 47 | 14.2 | 9.7 | 18 |
| 4 lights at most | 38.0 | 47 | 13.6 | 9.2 | 22 |
| All of it but the fiends | 16.7 | 17 | 4.5 | 1.0 | 2 |

Rings, halos and auras, fog and dust, fresh memory for every batch and edges not smoothed made 2 ms or less. No new shaders were made in any part.

- The lights cost the most, and much of it in the page: handing over the draws falls from 9.7 to 2.6 ms without them, besides 10 ms on the chip. Fewer lights (4 at most) hardly help, so it is that the picture is lit at all.
- Then the words and panels (12 ms, mostly on the chip) and the size of the drawing (11 ms at 720p).
- Not measured: the same in Chrome, and a laptop with ordinary graphics.

The same Mac in Chrome 159 the same day, plugged in, window 1800 x 1009 drawn at 2560 x 1440, 120 pictures a second from browser and screen (so frame times come in steps of 8.3 ms):

| Switched off or changed | Mean | p95 | Page | of it handing over | Chip |
| --- | --- | --- | --- | --- | --- |
| Nothing (twice) | 20.9, 20.6 | 25.1, 25.6 | 11.0 | 7.4 | 20 |
| Lights off | **14.1** | **17.5** | 5.4 | 2.3 | 11 |
| No words and panels | **15.5** | **17.4** | 10.0 | 6.7 | 13 |
| Drawn at 1280 x 720 | **15.7** | **25.0** | 10.3 | 7.2 | 14 |
| Drawn at 1920 x 1080 | 17.8 | 25.0 | 10.6 | 7.2 | 22 |
| No sparks, blows and shots | 18.1 | 25.1 | 10.0 | 6.7 | 16 |
| 4 lights at most | 18.2 | 25.1 | 10.1 | 6.8 | 21 |
| No fiends | 18.3 | 25.1 | 8.9 | 5.5 | 17 |
| No shadows | 18.7 | 25.1 | 8.3 | 4.9 | 23 |
| All of it but the fiends | 8.3 | 8.5 | 3.4 | 0.8 | 2 |

Bold counts as 60. Chrome is close to it on floor 9: any one of the lights, the words and panels, or a drawing of 1280 x 720 would bring it there. Safari needs about half the time, so all three. The order is the same in both.

### What was made cheaper without a change to the picture

2026-12-27 (#122), not yet measured on a real chip: this computer has none, so what is proven are counts and that the picture is the same. The owner's next run of `?measure=why` has to show what it saves.

**Words and panels.** The page wrote into its panels anew in every frame, also what had not changed, and the light in the five windows of the skills moved by fractions of a pixel, so the browser laid out and painted parts of the page in every frame. Now it writes only what changes (`onPage.ts`), and that light moves by whole pixels. In a fight on floor 9 (headless Chromium, twice the pixels), a frame:

| | Before | Now |
| --- | --- | --- |
| Changes to the page | 40 | 2 |
| Things painted | 18 | 3 |
| Pieces of the page drawn again | 2.6 | 1.8 |
| The same while all heroes lose health all the time | 5.1 | 4.3 |

**Few draw calls with the lights on** (`oneBatch.ts`, `lightShader.ts`). Pictures from eight pages of the atlas with their normals, names and the small shapes between the figures now go in one draw call, and the lights are handed over once for it. What lies wholly beside the view is left out before that. The shader works out no light where a picture is transparent or black, as the shadows are: light changes neither. Counted a frame at one pixel per unit:

| Floor, lights on | Draw calls | Writes to the vertex buffer | Changes of shader | Pictures bound | Calls to WebGL but for uniforms |
| --- | --- | --- | --- | --- | --- |
| 1, before and now | 171, 25 | 58, 30 | 43, 10 | 297, 75 | 879, 236 |
| 7, before and now | 197, 31 | 80, 33 | 56, 12 | 321, 111 | 1,005, 322 |
| 9, before and now | 307, 33 | 75, 34 | 52, 12 | 552, 134 | 1,566, 374 |

- **The picture is the same:** frame for frame the same fight on floors 1, 7 and 9, lights on, two moments each, 1800 x 1013: at most 32 of 1.8 million pixels differ, by 1 of 255 (two runs of the old code: up to 12). The panels are the same but for the light in a window that fills again, which can end one row of the screen higher or lower.
- With fewer than 16 pictures at once on the chip, if Phaser's way of tinting has changed or if the chip refuses ours, everything goes the old way. With the lights off the draw calls are Phaser's as before, but what lies beside the view is left out there too.
- What our light does unlike Phaser's stands once, in `lightShader.ts`, for both shaders. A test fails if Phaser's text changes under it.
- `e2e/picture.spec.ts` takes the graphics chip away and gives it back, and refuses our shader: the game goes on in both cases.
- Drawn in software, 1998 x 1124, one run of `?measure=why`: floor 9 took 862 and 827 ms a frame, and 1,450 ms when handed over singly as before. That is mostly the pixels that are no longer lit, and says little about a real chip.

### A cheaper light, where it is too slow

On the owner's word of 2026-12-27 ("yes, add the cheaper light as the fallback step"). Under 45 frames a second the game first works the light out at a quarter of the size, then gives up sharpness, then light (`main.ts`). A computer that is fast enough keeps the full light, and whoever switches the light by hand gets the full one.

- **Light at a quarter of the size** (`smallLight.ts`): how strong the light is and where it comes from on the whole is worked out once a frame for every fourth pixel each way. Each lit pixel then reads that instead of going through up to 16 lights, and keeps its relief and full sharpness. Where one lamp shines it looks the same; where several do, walls, pillars and figures between them have more contrast, since their light is taken to come from one side: on floor 1 the shaded side of a pillar beside the fight turns clearly darker. In software 600 ms a frame instead of about 845. On the owner's M1 Pro, floor 9: Safari 17.4 ms instead of 20.6, Chrome 10.7 instead of 11.1.

### Trials: what else would cost a little of the picture

Off for players. `?measure=why` shows the two parts that begin with "Trial": the light above, and the same with what follows.

- **The same, all at 1920 x 1080:** the picture is a little softer, names on the canvas included; the panels around it stay sharp.
- **Looked at and dropped: floor and walls lit without relief.** Walls and pillars look flat and too bright, and it saves only one more reading of a picture.
- **Not built: a kept picture of floor and walls.** The camera moves with the hero and the lamps flicker, heroes carry light and walls turn see-through, so it would have to be made anew nearly every frame.
- **Not built: the world smaller, names sharp.** The names stand between the figures and would have to go over them all in a second pass; "Drawn at 1920 x 1080" shows the most it could save.

### What a frame is spent on: the suspects

From before the changes above. From the code and from counting what is drawn, not from timings: floor 9 of `?measure` in headless Chromium, 12 frames, 2026-12-26 (#122). "Screens" are pixels drawn, in multiples of the whole picture. Counts depend on where the fight stands, by a tenth or so. The likeliest first; `?measure=why` below has to confirm the order on a real chip.

| | Lights on | Lights off |
| --- | --- | --- |
| Screens drawn one over the other | 7.5, of them 6.5 lit | 7.3 |
| Draw calls | 331 | 39 |
| Writes to the vertex buffer | 80 | 54 |
| Changes of shader | 56 | 33 |
| Lights in view | 11 | 0 |
| Pictures handed over, of them outside the view | 2,625, 1,087 | 2,222, 817 |

1. **The light of every pixel.** Each lit pixel reads a second picture (the normals) and goes through all lights in view, also where the picture is transparent (`scenery.ts`, `LIGHT_PATCHES`; those out of reach are skipped early). At 2400 x 1350 that is 21 million lit pixels a frame. It is the only suspect with a real figure so far: 15 to 19 ms in Safari, 6 to 8 in Chrome.
2. **How many pixels, and how often.** Floor 2.0 screens, cast shadows 1.2, fiends 1.0, soft shadows 0.8, fog 0.6, walls 0.5, sparks and blows 0.5, halos 0.2, rings and auras 0.1. 2400 x 1350 is 3.5 times the pixels of 1280 x 720.
3. **Many small batches.** With the lights on a batch holds one page of the atlas only (Phaser, `BatchHandlerQuad`), and figures of different pages stand among each other, so there are eight times as many draw calls. Phaser also writes each batch to the start of the same buffer of 1.8 MB while the chip may still read the last one. How a browser deals with that differs: it may wait or copy. This is the first thing to look at for Safari being so much slower than Chrome; it is a guess until measured.
4. **Smoothed edges.** The browser is asked for four samples a pixel (`antialias`, on by default), 13 million at 2400 x 1350, though the pictures have soft edges of their own and only drawn shapes gain.
5. **Shaders made in the middle of a fight.** Phaser makes one for each number of pages in an unlit batch, when it first comes up: ten when the lights went off, one during a fight that was being measured. Along with new pictures this is the suspect for the lone frames of 100 to 375 ms.
6. **The page's own work.** 2.3 to 2.6 ms with the lights on on 2026-12-22 on an M1 Pro; not known since. Four of ten pictures handed over lie outside the view, which costs work here and nothing on the chip.
7. **Words and panels** over the game: small on the canvas; what the browser needs to lay the panels over it is not known.

### What the time goes on: `?measure=why`

`https://wickwardens.com/play/?measure=why` shows floor 9 again and again, each time with one suspect switched off (`apps/game/src/why.ts`, `whyProbe.ts`). Up to seventeen parts of 11.5 seconds: nothing changed, drawn at 1920 x 1080 and 1280 x 720 (left out where the window is no larger), lights off, four lights at most, handed over singly as before `oneBatch.ts`, two trials of a cheaper light (above), no shadows, no rings, halos and auras, no sparks, blows and shots, no fog and dust, no fiends, no words and panels, edges not smoothed, all of it but the fiends, and nothing changed once more. It takes about three and a half minutes with the loading, four and a half if the art comes slowly. As with `?measure` nothing is sent or kept, and the game itself is not changed.

- **What goes with which part** (`whyCuts.ts`): each thing goes with one part only. Sparks, blows and shots take the embers of the fires, the arcs and the warnings on the floor with them; the shadows of the fiends go with the shadows and stay when the fiends are gone; words and panels are also the map with its marks and all health bars.
- **How to read it:** what a part saves against "Nothing changed" is what the thing costs. If the first and the last part differ much, the computer became slower meanwhile (heat, another program), and small differences mean nothing.
- **Page** is the time the page itself works on a frame; the copied text splits it into the fight, planning the picture and handing it over. In a session the server has the fight.
- **Chip** is how long the page then waits for the finished picture. It is measured in 1.5 seconds of its own after the frames of a part, since waiting slows the game down. The browser's own work on the picture is in it. Unlike the time between frames it is not rounded to the pace of the screen, so it shows small gains too.
- **The slowest frame** comes with the page's time in it and with how many shaders and pictures were new.
- **Edges not smoothed** draws into a picture first and copies that to the screen, so the gain without the copy would be a little larger.
