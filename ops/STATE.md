# Project state

Updated at the end of every agent run. Keep it under one screen.

- **Current milestone:** M2 Vertical slice. Only #97 is open: the owner's voice test with real microphones (`ops/HUMAN_TODO.md`). The gate ("testers ask to play a second run") needs people.
- **Last completed task:** M4-11 (#143), every customer mail rewritten, released with the website's new pictures as v0.1.32 (2026-12-26).
- **Released:** v0.1.41 (2026-12-27): automatic confirmation, a cheaper light on slow computers, elite names unique in a session, the switch to live Stripe (off until the owner runs it), prices on the website.
- **Released:** v0.1.42: Firefox is not supported.
- **Released in v0.1.43:** the lead's own link on their booking; no warning for the Stripe setup's test message; an overview for the operator's phone (`/admin/overview.html`; who is in a session needs the new game server).
- **Released in v0.1.44:** German in the game (#131) and the website in German under `/de/` (#132, M4-06c), pushed together on the owner's word; the German legal texts wait for their reading before the release (`ops/HUMAN_TODO.md`).
- **Released in v0.1.45:** discounts by email address (`docs/specs/pricing.md`, "Discounts").
- **Released in v0.1.48:** a one-page PDF for a customer's IT and "How to get this approved" on the website, both languages (two points of #141); the team lead's list of invited people deletes itself after the session.
- **On main:** the trailer and four clips for posts are recorded by `tools/media/trailer.ts`, texts in `docs/media/clips.md` (#142). Open: the owner's look and listen, the sound licences, posting.
- **Released in v0.1.49:** a "Rescue needed" made in trouble ends by itself once the trouble is over.
- **Released in v0.1.50:** the Supper bell, the King's hammer and lanterns, Old Clapper's little bells, the Hog's ice and Morel's husks are rendered objects (the trailer keeps the old bell, the owner's word).
- **Released in v0.1.51:** burrs, the dead lamp, the Ranger's net, hooks and arrows, the carried coals, what fiends spit, and gear on the ground as a plain chest with a shadow and golden pips are rendered objects. The King's shield stays drawn. Floor 7 has 1.2 MiB of graphics memory left: the next picture for every floor needs room made first.
- **Released in v0.1.52:** #141 but for the pilot teams' quotes: a shared link shows a title, a sentence and a fight from the game; the players' end screen names wickwardens.com, which the lead can switch off; "no third-party advertising".
- **Released in v0.1.53:** feedback and testimonials on the account page, with an unannounced thank-you discount (`docs/specs/accounts-booking.md`), privacy wording approved by the owner 2026-12-28. The solo game on a phone at `/playphone/`, the owner's own tool (`docs/specs/phone.md`), not tried on a real phone.
- **Released in v0.1.54:** the website for search engines (sitemap, robots.txt, the lead's pages not listed, no jump while fonts load, smaller pictures for phones, the owner's new titles, descriptions and line). The owner verified the site in Google Search Console and asked for both home pages to be indexed (2026-12-29); after the release: submit `sitemap.xml` there, and import into Bing Webmaster Tools (theirs to do).
- **On main, not released (2026-12-29):** the game as an app for gamers (D20, `docs/specs/solo-app.md`, milestone S1): the offline build `apps/solo` and its iOS project (S1-01 to S1-03; it compiled on GitHub), saving the exact moment of a run (S1-04) and the stick and buttons of layout A, also on `/playphone/` (S1-06; floors 2 and 3 by thumb and a real phone still open). Saving and going on in the app (S1-05, #144) is built and tested in a browser, on the branch `s105`: the owner agreed to the screens but has not seen the line about an unsaved run, and a real iPhone is open. The final look of layout A (S1-08, #147) is built and tested in a browser, on the branch `s108`: title with the painting, new run without a choice of the floor, pause, map in large, settings, licences, camp without a clock, game controllers. The owner has not seen the screens yet; an iPhone, the vibration and a real controller are open. The painted heroes and the painted Lantern King on the website, both languages (`docs/art/keyart/`). Before the release: the terms of the two image models (`ops/HUMAN_TODO.md`).
- **The app's purchase (S1-13, #152, 2026-12-30):** on `main`: floors 1 and 2 are free, then StoreKit 2 asks (`docs/specs/solo-app.md`, "The purchase"). The owner settled on 2 free floors. The Swift compiles on GitHub (workflow "Solo app", commit 3863dea). Tested against made-up stores only: nothing has been bought at Apple yet. Open for the owner: the Paid Apps Agreement and the product in App Store Connect.
- **Privacy, help and store texts of the app (#153, #154, 2027-01-01):** on `main`, not released: "Privacy and contact" and the warning of flashes in the app, two pages for the website in both languages (not listed), which go public with its next release, texts and answers for App Store Connect in `apps/solo/store`. Open: the owner's look at the wording, a lawyer for the privacy text, Apple's check of a build, and the store pictures, which wait for the two new classes.
- **Balance for one player (S1-12, #151, 2027-01-02):** built and tested in a browser, on the branch `solobal`: "Normal" and "Hard" on the screen for a new run, the guided first minute for thumbs, a test that one player can trigger every part of the quests (`docs/specs/solo-app.md`, "Balance for one player"). Casual bots with two healers win 25 of 40 runs on normal and 17 of 40 on hard. Open for the owner: the screens and sentences, and a number of her own for the Rogue, who with two healers won none of 16 (#174).
- **After the story (M4-29, #175, 2027-01-02):** built and tested in a browser, on the branch `hudpages`: in a session two pages follow the intro, "Your screen" with a picture of the game and "Nobody does this alone", in both languages, again from the help (`docs/specs/onboarding.md`, "The two pages after the intro"). Open before it is pushed: the owner's look at both pages and at the German.
- **iPad and windows (S1-09, #148, 2026-12-30):** built and tested in a browser from 568x320 to 1376x1032, on the branch `ipad`: the game fills a window of any shape and follows it (`docs/specs/solo-app.md`, "iPad and windows"). The owner has not seen it. Open: a real iPad, above all whether the buttons of an iPadOS window lie over the upper left corner.
- **The Old Foundry (#164, 2027-01-02):** on `main` since 2027-01-02 (the owner approved look, wording and difficulty), not released: floors 11 and 12 between the King and the Casting Hall, for the page, the phone and the app (`docs/specs/foundry.md`). Protocol 58: account service, game server, pages and a team lead app build in one release; older saves are read. Casual bots get through at the first try in 2 of 16 parties, about half in the end. Open: a listen to the sounds, a real phone, tuning after play. One player with healers (#162, on the branch `apphall`, 2027-01-02): numbers of their own by class, bots get through as rarely as a team; the healers keep apart in the hall. Open: the owner plays it.
- **Node.js 24 (#156, 2027-01-02):** built, not released: game server, mail program, all workflows. The next release installs it on the existing server by itself; a server that is off then starts on 22 once more and on 24 the time after. Open until seen on the real machine, existing and new: the log `/crawl/game` has to say `listening on port 8787, Node.js 24` and `mail: ready, Node.js 24` (`infra/aws/README.md`).
- **After the King (2026-12-30):** released: the spec for the four bosses at once and the lava floors (`docs/specs/foundry.md`), several bosses in the world, the Casting Hall with the clock that gives them turns (M4-13, #158), the way there: offer, vote, second summary, restart (M4-14, #159), and the page and the app for it: four bars, light, sounds, memory (M4-15, #160). Protocol 51: account service, game server, pages and the lead's app in one release. Saved runs have format 3, checkpoints format 2; older ones are still read. Open for the owner: the new wording. `?floor=13` works in development only. Next: #161 to #164.
- **After the first session (2026-12-31):** the four-boss fight (#158 to #160) and the quick fixes (#165) are on `main` (7bb4d2e, CI green), protocol 52, to be released as v0.1.59; the team lead app needs a new build with it. Then: #169, #166, #167; #168 (two classes) last. v0.1.60 (published by the owner 2026-12-31, live) has the floorkeeper (#169, protocol 53) and each player's music volume, the village at half level. #166 is on `main` for the next release (protocol 54: another team lead app build); the agent advised holding it until the fiends are stronger (#167), because bots now win far more than the aim.
- **The floorkeeper (#169, 2026-12-31):** on `main`, released in v0.1.60; protocol 53, saved runs format 4. For the page, the phone and the app. The owner has not seen the figure and the wording (`docs/specs/floorkeeper.md`). Floor 7 has 0.8 MiB of graphics memory left.
- **The healer and rewards (#166, 2026-12-31):** on `main` since 2026-12-31 (the owner said "push"), not released: a hardier Cleric with a Mana shield, a ring of light that wants several heroes at every secret, chests with a name from secrets and bosses, missing secrets at half the weight, more for gold (`docs/specs/cleric.md`, `secrets.md`, `loot.md`, `merchant.md`). Protocol 54, saved runs format 5. For the page, the phone and the app. The owner has not seen the chests and the wording. Floor 7 has 0.4 MiB of graphics memory left.
- **Abilities, ultimates and potions (#167, 2026-12-31):** on `main` since 2026-12-31 (the owner said "push"), released in v0.1.61; a session with people is still open, so the issue stays open: a fourth ability and an ultimate per class, a dodge that costs 20 of the resource (else only a hop), up to three potions that camps fill up, and no faster recovery of the first three bosses against a hero alone (`docs/specs/warrior.md`, `cleric.md`, `ranger.md`, `run.md`). For the page, the phone, the app and a controller. Protocol 55 (another team lead app build), saved runs format 6. Its balance pass is the next entry. Open: a session with people, the owner's look at screens and wording.
- **The balance pass (#167, #161, 2026-12-31):** released in v0.1.63 on 2027-01-01 (the owner saw the numbers first). Casual bots win 48 to 56 percent of whole runs with 3 to 10 heroes (before: 81 to 97), one player with two healers 12 of 16, a hero alone 4 to 7 of 16 to 24. Not reached: practised bots never fail, the King is easy for a practised hero alone (a test keeps him so), safe ground in the Casting Hall 98.95 in place of 99.5 percent. Needs people (`docs/playtests/m1-balance.md`, "Stronger fiends"). After a review: a friend who is down, or who looks in and leaves, no longer makes a boss easy for a hero alone; more Clerics than needed count only against one person with helpers of the computer (owner). No protocol change; saved runs format 7 (format 6 is in v0.1.61 and still read).
- **The next floor's map, and ticks on the map (#172, 2027-01-01):** released in v0.1.67 (2027-01-01): the floorkeeper also sells the map of the next floor (a tenth of the pot, a vote of its own, floors 1 to 8), and the minimap and the large map show with a tick where a secret or a quest is done (`docs/specs/floorkeeper.md`). For the page, the phone and the app. Protocol 57, so the team lead app needs a new build; saves are what they were. The two new classes (#168) have protocol 56 on their branch: whichever of the two is merged second takes a higher number than the one released. Open: the owner's look at the wording and the pictures.
- **Join 10 minutes early (#157, 2026-12-31):** released in v0.1.64: players, lead and host can join a booked session 10 minutes before its start; the run waits for the start and the end stays (`docs/specs/accounts-booking.md`, "Joined early"). The game server is woken 25 minutes before. No change on AWS. The team lead app needs the new build that protocol 55 needs anyway. Reviewed, and the findings are fixed. Open: the owner's look at the wording.
- **Battlemage and Rogue (#168, 2027-01-01):** released in v0.1.67 (2027-01-01), the website with five classes; balance to be tuned after people have played them (#174, the owner: "first release than tune"). The team lead app needs a new build (protocol 57): two more hero classes for the page, the phone, the app and the team lead's pages (`docs/specs/new-classes.md`). Protocol 56: account service, game server, pages and the team lead app in one release. Saved runs format 8; older ones are still read. Parties with a new class have graphics limits of their own (`ops/DECISIONS.md`); on computers without compressed pictures some parties get heroes at half size. Balance not finished: with a Rogue, bots win 31 percent with three heroes and 38 with six and a Ranger, the aim is 40 to 60; ten heroes and one player with healers are not measured (`docs/playtests/m1-balance.md`). Open: the owner's look at screens, wording, paintings and balance numbers, an ear for the new sounds, the website's sentences about three classes, and a new build of the app.
- **The intro (#171, 2027-01-01):** on `main` since 2027-01-01 (the owner said "yes" to the wording and the screens), released with v0.1.68 (2027-01-02): a text about the town and the mission scrolls slowly up the screen where a run begins, 40 s, English and German, skipped with one press (`docs/specs/onboarding.md`, "The intro"). For the page, the phone and the app. No change to the simulation, the protocol or saved runs. Open: a real phone or iPad, and whether it shall come once per browser instead of in every run.
- **Mail to info@ (#85) is on** since 2027-01-01, tried by the owner. Answering from the operator panel (#173) is released in v0.1.66 and switched on (the owner ran `setup_replies.py --answer`, 2027-01-01); the owner's first answer is still to be tried, and the notice of a mail that came back was never seen from AWS.
- **Payments are live** since 2026-12-27 (the owner ran the script). Open: their first real payment and its refund (`docs/go-live.md`, "Right after").
- **Next task:** none that can be done without the owner. #122 waits for their word on ordinary laptops, #123 for a try on an iPad, #124 for a try from a company network, #120 for their word on capacity; #97 needs two people with microphones; #89 and #90 wait for the owner; the rest of #132 (German account page, app, mails, guides) is on hold at their word.
- **Built:** #131, off hold since 2026-12-27 with the owner's scope (`docs/specs/language.md`): each player chooses English or German for story, quests, villagers, secrets (part 1), upgrade cards, shrines, the merchant with its buttons and gear (part 2); the rest of the interface and the names of elites and bosses stay English. Both parts are built and reviewed, on the branch `german`; the owner has approved the push; not released yet.
- **Playtest URL:** https://ursschweigert.github.io/couch-crawl/ (local mode, one player); live: https://wickwardens.com/
- **Blockers:** #97, #89 and #90 wait for the owner; so does the gate of M2.

## Premise change on 2026-12-21

The owner replaced the couch premise (TV host, iPhone controllers) in one session. The product is now an online browser game sold as team building for distributed teams: a game server on AWS runs the simulation, every player is a client in a desktop browser, the team lead controls the session from a phone (web page or Capacitor app), voice chat is built in, and a session costs 99 to 199 EUR by group size. All assets are generated by AI or code (D18, `docs/06-asset-generation.md`). Since 2026-12-22 the agent runs on the owner's computer with the terminal and Blender (D11): `scripts/agent-start.sh` starts a session, `scripts/ship.sh` gates and pushes. See the revision history in `docs/decisions.md`. Docs, backlog and code follow the new premise. The backlog lives in GitHub issues labelled `task`; `ops/BACKLOG.md` keeps milestones and gates.

## What exists

- `packages/protocol`: 18-byte input packet (protocol 2, with aim direction), button flags, player colours, tests
- `packages/sim`: seeded RNG, fixed-tick world, up to 10 heroes moving in an arena, determinism tests
- `packages/protocol`: also the `Transport` interface with an in-memory network (M0-07)
- `apps/game`: Phaser 4 page that runs and draws the simulation; keyboard hero plus bots. Becomes the game app (client of the game server, plus local mode)
- `services/game`: game server (sessions by code, 60 ticks per second, WebSocket); `npm run dev` starts it with the app. `?online` in the app address connects to it, with prediction and interpolation
- `apps/mobile`: the team lead's app for iPhone and Android with Capacitor (#89); workflows `app.yml` (compiles) and `app-stores.yml` (test tracks, by hand)
- Loading screens on the game, account and operator pages and in the app: no page is dark while something loads or the game server starts (`docs/specs/interface.md`)
- Lint: ESLint and Prettier, part of `npm run check` (M0-06)
- Workflows: `ci.yml`, `deploy.yml` (GitHub Pages), `claude.yml` (owner mentions), `drive.yml` (cloud fallback, by hand only)
- Scripts: `scripts/agent-start.sh`, `scripts/ship.sh`

## What does not exist yet

Voice chat on AWS (built, waits for a release and the owner's script, see #97 below), payments through Stripe (built for its test mode, off until the owner's script has run, see #90 below), accounts on AWS until the two commands in `infra/aws/README.md` have run (request and confirmation, invoices and editable texts are built), balance per size (#58), real payment, anything native.

Voice chat on AWS (built, waits for a release and the owner's script, see #97 below), accounts on AWS until the two commands in `infra/aws/README.md` have run (request and confirmation, invoices and editable texts are built), balance per size (#58), real payment, the app in the stores (#89: built in `apps/mobile`, waits for the owner's steps in its README).

## Local MVP (owner, 2026-12-22)

Before anything is uploaded to AWS: what is on main, plus animated Warrior and enemies (M1-16), sound in the game (M1-17), a relaxed default difficulty for beginners, ability graphics and particle effects for heroes and fiends, and a full run with 10 tabs on the owner's computer. The Ranger and voice chat come with M2.

Since then, on the owner's wishes: floor 0 and stairs, floors four times as big with a shared explored-only minimap, Taunt instead of Pep Talk, elite fiends, new sword swing, fal.ai fiend sounds, icons and music, attack warnings off by default. Three playable classes: Warrior (tank), Cleric (healer) and Ranger (with Stealth), chosen on the join screen or on floor 0 (`docs/specs/warrior.md`, `cleric.md`, `ranger.md`), protocol 14. Stairs are open as soon as they are found; 36 packs a floor. Balanced for two of each class: `docs/playtests/m1-balance.md`. Not yet played by people.

**The game loop (2026-12-22, committed locally, not pushed):** nine floors in three places, a camp with three boons on every new floor, gear in three slots, bosses on floors 3, 6 and 9, and the Lantern King on floor 10 with one of five puzzles and the team lead's reward (`docs/specs/run.md`), protocol 20. Try it on the dev server with `?floor=1` to `10`, `&puzzle=1` to `5`, `&class=ranger`, `&reward=...`. The Mossworks and the Icehouse have their own fiends, props, light and traps; the first cut is complete. Bots clear floors 1, 5 and 9 with six; whole runs and other party sizes are not measured, and nobody has played it.

Built and pushed. `npm run e2e` (10 players and the lead) passed locally on the finished build. Left: the owner plays it and says whether it is ready. Open within M1: the licence check for the combat sound clips before selling (ops/HUMAN_TODO.md).

Later on 2026-12-22: framed page layout with a space kept for chat, new hero models, all art at double resolution with three floors streamed (peak about 578 MiB, office laptops untested), cast shadows, particles and impacts for all abilities, gothic interface and effects, hero speed 82, harder balance (`docs/playtests/m1-balance.md`). Backlog added: #43 floor secrets, #44 holiday surprises.

For the final balance pass (owner, 2026-12-22): floor 1 feels empty; ten heroes are too safe.

Asset gallery (#22, 2026-12-22): `gallery.html` beside the game shows the sprites and plays sounds and music; effects drawn in code are not played. Dungeon sounds (doors, barrels, rats, drips, bubbles, wind) are in.

**Deployed to AWS (2026-12-22):** https://couchcrawl.derschweigert.de/ (admin under /admin/), server at game.couchcrawl.derschweigert.de. Since 2026-12-23 deployed by a GitHub release: `npm run release` after `scripts/ship.sh` (`infra/aws/README.md`, "Deploy and render from GitHub"); the server takes a new program at its next start. Open: the M1 gate (the owner plays), the final balance pass, floor secrets (#43, parked).

**Text chat (#45, 2026-12-22):** in the right column, or behind a button in small windows; `docs/03-system-design.md`. Not deployed: the server and both pages on AWS are still at protocol 21 and must go up together.

**Onboarding and story (#50, 2026-12-22):** story captions, a guided first minute, two tips, and late joiners the party need not wait for (`docs/specs/onboarding.md`). Not deployed. Needs people: whether it takes under a minute and is clear to non-gamers.

**Invitation mails (#52, 2026-12-22):** built and tested with a faked sender; nothing has been sent yet and #52 stays open. Not deployed. Waits for the owner's go-ahead to run `infra/aws/setup_mail.py`, then for AWS to end the SES test mode (`ops/HUMAN_TODO.md`).

**Invitation mails live (2026-12-22):** SES domain and DNS set up with `infra/aws/setup_mail.py` (root, once, owner approved); the account could already send to anybody. A test mail to the SES simulator was accepted by the live server. Not yet seen in a real mailbox.

**Camp merchant (#51, 2026-12-22):** soup, wick and polish for the shared gold, by vote (`docs/specs/merchant.md`); prices set with bots so that a camp affords about two of three wares. The secret hint is data only until #43. Not deployed. Needs people: whether ten agree in 45 s, and how many barrels they break.

**Quests (#49, 2026-12-22):** the team lead ticks "Free the Fifty" and "The Sealed Doors" on the admin page or in the game's host panel, from the next start (`docs/specs/quests.md`). Off by default, and then nothing changes. Bots finish both (numbers in the spec). Not deployed: protocol 24, so server and pages must go up together. Needs people: whether they find out by themselves that one reads the lock and another turns.

**Team lead phone (#60, 2026-12-23):** resend the invitation link, bring a hero to the party, divine intervention and a progress display on the admin page and host controls; protocol 26 with voice chat, not deployed. Needs people: whether the pace line and the strength of the intervention feel right.

**Website draft (2026-12-22):** `apps/site/` (#48), not published. Open for the owner: trial contact, imprint and privacy texts, offer wording, name. Look with `npx vite apps/site --port 5290`.

**Accounts (M1-22 #53, M1-23 #54, 2026-12-23):** `services/account` and the team lead pages (`apps/admin/account.html`), local only (memory, console mail, fake store): `npm run dev:account`, browser test `npm run e2e:account`. Booked links open in the game server with the plan's limits. Not connected on AWS.

**Accounts, prices, host (2026-12-23):** next: operator panel (#55), group sizes and host booking (#59), balance per size (#58); AWS (#56) waits for the owner's cost confirmation. Prices by group size and the bookable host are decided (D15, `docs/specs/pricing.md`).

**Voice chat (#46, 2026-12-23):** local and in CI; `npm run dev:voice`, `npm run e2e:voice`. For AWS see #97 below. Needs people: real microphones and speakers, echo without headsets, company networks.

**Group sizes and host (#59, 2026-12-23):** a play booking has a size (99/149/199 EUR since #91, 5/7/10 seats on the game server) and optionally the owner as host (50 or 150 EUR) in hosting times set in the operator panel; fake store, local only. Open defaults: Q21 to Q24.

**Online (2026-12-23):** website, game (`/play/`), account and operator pages and the account service are on AWS; deploy from GitHub with `deploy-aws.yml`. Handover to cloud sessions: `ops/log/2026-12-23.md`.

**Cloud session (2026-12-23):** compressed art (BC7) is the default on AWS and in `scripts/solo.command`, deployed and checked live (`docs/specs/limits.md`); not tried on an office laptop. `scripts/solo.command` plays alone with the lead's controls. In progress: balance per size (#58). Baseline with 24 bot runs a size (casual, `wcr`): won 15, 18, 19, 20, 20, 23, 23 of 24 for 4 to 10 heroes. New from the owner: M1-29 to M1-34 (#61 to #66); for #65 the owner chose new models (three looks of weapon and armour).

Cloud session, later (2026-12-23): done #61 (calls "To me" and "Rescue needed" as switches), #58 (balance 4 to 10), the stairs half of #62, and the first part of #43 (three kinds of floor secret, tougher bosses; protocol 30). AWS runs protocol 27 (deployed 2026-12-23 with #61); everything after is not deployed. Next: #43 rest (hollow wall, guide light, bots that seek, boss panel and banner, run length with none found), then #62 close, #63.

Later the same day: the guide light to the secret (#43), the shrine spec (#63) and the shrines themselves (#64, protocol 31) are on `main`, not deployed (AWS runs protocol 30). Open: bots that take shrines and seek secrets with the balance runs for both (#43, #64), hollow wall, boss panel, another player's all-round swing; then #65 (gear visuals, confirm render cost).

**Website, second pass (2026-12-23):** for the lead of 4 to 10 colleagues, with a film and rendered scenes (`apps/site/README.md`). Not deployed.

Gear on heroes (#65, 2026-12-23) is done and on `main`, not deployed: three looks of weapon and two of added armour in each class, seen by every player, and attacks in the colour of the weapon. Protocol 34, so deploy server and pages together, after `tools/art/compress.py`. Measured in `docs/specs/limits.md`; not tried on an office laptop.

**Original pages (2026-12-23):** a computer without compressed textures now keeps only the present floor in graphics memory and fetches the neighbours' files into the browser's cache (`docs/specs/limits.md`, "Original pages"). On `main` and deployed; not tried on a real graphics chip.

**Boss balance (2026-12-23):** overlapping circles of one attack hurt once, and missing secrets make bosses 2.5x (King 5.5x) as tough at most, not 4x and 10x. Protocol 35, so server and pages go up together; not deployed when this was written. Measured with six bots: 107 minutes with no secret found (126 before), 87 with all; the goal is 60 to 90.

**Releases, server hours, links and sign-in (2026-12-23):** on `main`, live with the first release (v0.1.0), the game server's part at its next start after that. A release goes live only when CI has succeeded for its commit. The server stays up as long as players are connected (off after 30 idle minutes, and 24 hours after its start in any case). On the public server sessions come from bookings or the owner's key, so `/play/?online` there says that a link is needed. Sign-in codes belong to the page that asked, and known browsers and the operator have a share of the day's 200 codes of their own. Not tried on GitHub yet: `release.yml` and the new "Deploy to AWS".

**Journeys (2026-12-23):** the game comes back by itself after a lost connection, dead links say why, an ended session shows its awards also to who comes later, the lead can undo the end, sends invitations from a booked session's controls, and gets mails in their own time zone and a notice before a request lapses. No new protocol version; not deployed. Server, pages and account function belong together, though old and new ones get along.

**Restart from the last boss beaten (#69, 2026-12-23):** a second button on the lead's controls. Protocol 36, so server and pages go up together; not deployed when this was written. Needs people: whether the lead finds it after a wipe.

**Names for elite fiends (#68, 2026-12-23):** on `main`, not deployed when this was written. Protocol 37 together with #69, so server and pages go up together.

**Boss introductions (#67, 2026-12-23):** the game side is built for all four bosses (`docs/specs/run.md`, "Introductions"), protocol 38, so server and pages must go up together. All four films are made, seen by the owner ("movie looks good", "all good") and switched on (`FILMED` in `packages/sim/src/intro.ts`), but not deployed. Not tried online with several players or on an office laptop.

**Pictures of a session (#66, 2026-12-23):** up to ten pictures of the best fights of a booked session, on the account page and in the operator panel, with a thank-you mail that a person sends (`docs/specs/pictures.md`). Protocol 39, not deployed. On AWS nothing is taken until the owner has run the two commands in `ops/HUMAN_TODO.md`. Needs people: whether the scores pick good scenes, and whether a weak laptop notices the copy of a frame.

## Boss fidelity pass (#71)

- Done: more detail on all four bosses, passed by the owner from before and after pictures ("pass all bosses"). Rendered on the computer at hand, no cost. Memory on floors 9 and 10: `docs/specs/limits.md`. Not tried in a running game or on an office laptop.

## The way to the last hall (#72)

- Done: the party goes down to floor 10 as a whole after a countdown of 30 s, the door back up is locked, everybody starts the King at full health, and floor 10 is loaded on arrival while the fight waits, 30 s at most (`docs/specs/run.md`). A restart from floor 10 keeps everything found until the party left floor 9, and after a long camp at least 10 s are left for loading. Protocol 40: server and pages must go up together. Not deployed.
- Needs people: whether half a minute is enough to find what is left, and how long an office laptop on a company network loads the hall.

## A bot stands in for a player (#70)

- Done: the team lead lets a bot play a hero and stops it; the player is back with any game key, a click or "I am back" (`docs/03-system-design.md`, "A bot stands in"). Protocol 41: server and pages must go up together. Not deployed.
- Needs people: whether a player who comes back notices at once how to take over, and whether the bot is a help and not in the way.

## No recovery for the Warrior and the Ranger (#79)

- Done: neither gets health back by itself; the potion, the Cleric, revive, Second wind and full health on a new floor are unchanged. Bot numbers before and after: `docs/playtests/m1-balance.md`. Not deployed.
- Open for the balance pass #84: 7, 8 and 10 heroes win 71 to 75 percent (aim 50 to 70), size 9 is not measured, and a party without a Cleric wins 0 of 24 (1 of 24 before).

## The text at the upper left fades (#80)

- Done: floor, goal, quests, secrets and boon fade out 30 s after the last change and come back at the next; notices stay (`docs/specs/interface.md`). Seen in local play in headless Chromium. Not deployed.

## No floating light to the secret (#81)

- Done: the guide wisp is removed; the "?" on the map after five minutes, the lines near an object and the arrival line stay (`docs/specs/secrets.md`). The chime and the motes of that spec were never built. Not deployed.

## Free trials and no VAT (#86)

- Done: asking for a trial can no longer turn into a paid session, a trial can be asked for again and again, and no VAT is named (§ 19 UStG). Tried in headless Chromium against a local account service. Not deployed: account pages, website and account function belong together.

## New session prices (#91)

- Done: 99, 149 and 199 EUR for a session, the host unchanged, no VAT (D15). A booking keeps the price it was requested at; those from before keep the first prices. Not deployed: pages and account function belong together. Credits keep what was received for them; those stored before have none, and the owner writes an invoice for what they paid by hand.

## wickwardens.com (#87)

- Done: site, game, admin pages, account service, game server and mails can use the new address; the old one leads there. Built and tested with stand-ins for AWS, nothing run on AWS. A release changes nothing about the address; the owner switches with `infra/aws/setup_domain.py` afterwards (`ops/HUMAN_TODO.md`).
- Open: company networks may block a domain that is only days old; not tried.

## The name Wickwardens (#88)

- Done: pages, game, mails, invoices, file names of pictures, titles and the wordmark; the logo's window with the couch stays (owner). Internal names stay. Not deployed. The film of the website shows no name and stays.
- For the owner after the release: look in the operator panel, under the texts, for the old name in texts changed there.

## Bosses recover, and are heard when hit (#82)

- Done: every boss slowly gets health back while awake; from one hero alone the first three recover faster than anybody can hurt them, and their panel says so (`docs/specs/run.md`, "Bosses"). Bots: nobody beats them alone (0 of 40 for each class), 4, 6 and 10 heroes win 12, 16 and 14 of 24 whole runs (`docs/playtests/m1-balance.md`). Hit sounds for all four, and their other sounds louder. No new protocol version; not deployed.
- Consequence: local play with one hero, the page on GitHub included, ends at Old Clapper. On the dev server `?floor=4` starts behind him.
- Open for #84: whole runs with 5, 7, 8 and 9 heroes are not measured; a casual pair without a Cleric nearly always loses to Old Clapper.
- For the owner: listen to the twelve new clips (`apps/game/public/assets/sfx/*-hit-*.mp3` of clapper, morel, hog and finalboss, also in the gallery).

## Four places that look different (#93)

- Steps 1 and 2 done: light, colour, weather and echo per place, and own stone per place on a page of its own. Seen in headless Chromium on floors 2, 5, 8 and 10, with fiends and warnings. Memory: `docs/specs/limits.md`.
- Step 3 done: landmarks from the render server placed (statue, sheeted furniture, rug; tree, pool; ice stack, drift, pennants; rows of lamps), a quiet sound for each place.
- Step 4 done: rooms by place, with casks, planted beds, large mushrooms and stalls as blocked cells. Floors differ from before for the same seed, so the protocol is 42: server and pages go up together. Balance before and after: `docs/playtests/m1-balance.md`; tuning is #84. Bot runs still get stuck now and then (1 of 24): fiends that block each other at doors, and faults of the test bots; #99, not fixed here. Screenshots of each place go to the owner before a release.

## The operator panel as a table, and mails kept (#85)

- Done: one line for each session with all of its actions, in future, ongoing and archived; settings behind a wheel; mails sent and received under each line; `infra/aws/setup_replies.py` for receiving (`docs/specs/accounts-booking.md`). Tried in headless Chromium with a local service; the script with a stand-in for AWS. Not deployed: pages and account function belong together.
- For the owner: look at the pictures before the release, then the steps in `ops/HUMAN_TODO.md`. The owner has run the script (`switched on: yes`), and an answer arrived in their mailbox.

## A history on each booking (#98)

- Done: the account page starts with the requests and sessions as a list, one line each, with what became of it, what comes next, the link, and a dated history that unfolds; the same history in the operator panel (`docs/specs/accounts-booking.md`). Tried in headless Chromium with local services on a desktop and a phone. Not deployed: pages and account function belong together, though old and new ones get along.
- For the owner: look at the pictures before the release.

## Cancelling in steps, money or credit (#115)

- Done: the owner's rule of 2026-12-26 in the service, on the account page, in the app, the mails, the operator panel, the reports and on the website (`docs/specs/accounts-booking.md`). Bookings from before keep their conditions. Tried in headless Chromium with local services and a stand-in for Stripe. Not released: pages and account function belong together; a page left open over the release has to be reloaded before it can request a paid session.
- For the owner: money is sent by hand in Stripe's dashboard, the panel says what is due; a lawyer's look (`ops/HUMAN_TODO.md`).

## Reports for the operator (#96)

- Since 2026-12-25 (#101, live with v0.1.17): "Mark as paid" takes the day the money arrived; wrong or returned payments are corrected by dated records of their own; the run figure says "begun from the start". The account service has to go out before the pages (the deploy does that).

- Done: a "Reports" page in the operator panel for a month or a year: money, § 19 UStG, invoices as CSV, sales, hosting; it prints; the report of a month as a mail, off by default (`docs/specs/reports.md`). Deleted bookings leave sums by month that name nobody. Sessions as played: the game server counts each booked session for all players together and tells the account service, with the key it has. Tried in headless Chromium with local services and made-up data. Not deployed: account function first, then pages and game server (no new protocol version); until then the page says that there are no reports yet.
- For the owner: look at the pictures before the release, prune what is not useful, and the checks in `ops/HUMAN_TODO.md`.

**Village and host (#94, 2026-12-24, live with v0.1.11):** the yard is a village with six people to talk to, and the host of a kick-off joins as a ghost by a link of their own (`docs/specs/village.md`). Protocol 43. The owner saw the pictures and lines on 2026-12-24 and approved them.

## Voice chat on AWS (#97)

- Built, not live: LiveKit beside the game server on the same machine, a relay for company networks on port 443, `infra/aws/setup_voice.py` with `--check` and `--off` (`infra/aws/README.md`, "Voice chat"). Tried with the real programs on Linux; nothing on AWS yet.
- Order: release; the owner's script (run 2026-12-24, "switched on: yes"); the public texts, on `main` the same day by the owner's word ("correct the website when you get to it. leave it on"); the owner's test with real voices, next week.

**Burrs, a dark lamp and the Supper bell (#92, 2026-12-24, on `main`; the owner approved the pictures):** elites and Old Clapper leave something on a hero that a friend takes off by standing there (`docs/specs/ailments.md`). Protocol 44, so the pages and the game server have to go out together. The six new sounds have been measured but not heard. For #84: burrs are rare for six heroes; on normal the bell on floor 3 takes six casual bots from 40 of 40 won and 5.35 falls to 36 of 40 and 15.75, on relaxed nothing changes (review, `docs/specs/ailments.md`).

**Poison and confusion (#102, 2026-12-24, on `main`):** Bogbellies poison (a potion or a Cleric), Rime Spitters confuse (keys and clicks walk the opposite way for 4 s; a friend). Protocol 45, so the pages and the game server have to go out together. The two new sounds have been measured but not heard. #84 can measure all five now (`--hazards`).

## Screen layout (#104)

Done and approved by the owner from a screenshot: large by default, the party above the game in two rows of five with calls, a wider chat level with the play area. Windows under 760 px high get slimmer cards and skills in the same places, down to 588 px (1366 by 650, 1280 by 600 and so on). Still open: the owner looks at the screenshots of the low windows before the release.

**Balance pass (#84, 2026-12-25, on `main` once shipped, not released):** 4 to 10 casual bots win 46 to 56 percent of runs on new seeds (aim 40 to 60), 51 in all and 55 with divine intervention; practised bots never lose. From floor 4 an elite pack fells two of four, three of six and seven of ten careless heroes; floors 1 to 3 stay a ramp for beginners. In casual parties of six fewer Clerics are no longer easier (35, 44 and 50 percent with none, one and two). No new protocol version. Open: beginner pairs without a Cleric do better than with one; beginners of 4, 6 and 10 win no whole run; 38 of 672 runs were stuck by a fault of the bots and counted as not won; a last player who was connected but idle held up a run until the lead acted (since solved by #108). Numbers and what was not measured: `docs/playtests/m1-balance.md`.

**Fiends wake on sight (#105, 2026-12-25, live with v0.1.16):** a pack wakes when it and a hero see each other within 460 and comes out of its room (`docs/specs/enemies.md`). Fiends no longer block each other on the way, and the bots no longer flip at a door (#99).

**Personal invitation links (#95, 2026-12-25, live with v0.1.16):** each invitation mail carries a link for one seat; opened again it takes that seat over, and mute and removal stick to it. The lead can switch the shared link off in the controls (`docs/03-system-design.md`, "Personal links"). Protocol 46. Not tried with a real mail. The privacy texts have new sentences for the owner to have checked.

**Decisions about players outlive a restart (#107, 2026-12-25, not released):** mutes, removals and the switch of the shared link of a booked session hold through a restart of the game server until the booked time is over (`docs/03-system-design.md`, "What outlives a restart"). A small file on the game server's own disk; nothing new on AWS and no new cost. No protocol change. It counts from the first start of the server with the new program. The privacy texts (website, account page) have a new paragraph for the owner to have checked: release pages and game server together.

**Shrines and auras (#83, 2026-12-25, live with v0.1.17):** the shrines are rendered models that glow, pulse and look broken once used; a boon shows as a sign with particles at the hero's feet and runs out visibly (`docs/specs/shrines.md`, "How they look"). Protocol 47, so the pages and the game server have to go out together. The owner saw the screenshots and said to push (2026-12-25). Floor 7 has no graphics memory left for another page (`docs/specs/limits.md`).

**Secrets as rendered models with witchfire (#78, 2026-12-25, on `main`, not released):** stones, lamps, chest, pale wall and barrels are models in the look of their place with signs in violet slime; solved ones burn with witchfire for the rest of the run, and the bosses a find weakens scream (`docs/specs/secrets.md`, "How they look and sound"). No protocol change of its own. The owner saw screenshots and heard the screams, and said it looks good (2026-12-25). Tighter packing made room: floor 7 is at 477.5 of 480 MiB at worst.

**Story, step 1 (#73, 2026-12-25):** a caption on arriving at floors 1, 4 and 7 says what the place was (`docs/specs/story.md`, `onboarding.md`). Pages only, no protocol change. Not released.

**Story, steps 2 and 3 (#74, 2026-12-25):** Afternoons Off, the first quest of the King's Staff: read the duty roster, ring the practice bells, knit the great sock, and Old Clapper's big circle is smaller (`docs/specs/story.md`, "As built"). One tick for the team lead, "The King's Staff", off by default. Its things are rendered models. Protocol 48, so the pages and the game server have to go out together. Not released. Needs people: whether they understand the pair steps and remember the boss's two attacks. Whole runs with it are not measured (`docs/playtests/m1-balance.md`). Next: the owner plays floors 1 to 3 with it, then the other three quests.

**Story, steps 4 to 6 (#75, #76, 2026-12-25):** the other three quests of the King's Staff, each with a kinder fight at the end: a place at Mother Morel's table (no slow patches), a first prize for the Hog (he rests after his third rush), a card for the Lantern King signed by everybody (his shield stays down 3 s longer). All things are rendered models, the demonstrations are drawn, two sounds are made in code (`docs/specs/story.md`, "As built"). The one tick "The King's Staff" switches on all four, off by default. Protocol 49, so the pages and the game server have to go out together. With bots a run takes 100, 93, 87 and 85 minutes for 1, 3, 6 and 10 heroes; casual parties win 58 percent. Not released. Needs people: whether they understand the pair steps and the card, and whether the jokes work.

**Idle last player, numbers on screen (#108, #109, 2026-12-25, not released):** with the others down, a last player who does nothing is warned after 40 s and a bot plays their hero after 60 s; if only bots stand for 2 minutes the run ends (`docs/03-system-design.md`, "When the last one standing does nothing"). The sign at the stairs and the thank-you card no longer count somebody who is still settling in. Within protocol 49, as the last release (v0.1.21) has 48: pages and game server go out together. Needs people: whether 40 and 20 seconds feel right.

**Test sessions for the operator (#106, 2026-12-25, not released):** "New test session" in the operator panel makes a session on the live game server with the lead's and the players' link, for 4 hours, in no table, report or mail (`docs/specs/accounts-booking.md`, "As built: test sessions"). Nothing new on AWS and no permission changed. Account function and admin pages go out together; the game server needs nothing for it. Not tried on AWS.

**Payments through Stripe (#90, 2026-12-25, not released):** built for Stripe's test mode and off; the site behaves as before until the owner has run `infra/aws/setup_stripe.py` (`docs/specs/stripe.md`, order in `ops/HUMAN_TODO.md`). Pages and account function go out together. Tried against a stand-in only, never the real Stripe. Cards only. The live mode is prepared (2026-12-27, not released): the owner turns it on with `setup_stripe.py --live` after `docs/go-live.md`; test payments, credits and refunds then count for nothing. Left: bank transfer, deleting our own invoicing, Stripe's invoices in the reports' list.

**The story and the quests on the website (2026-12-25, not released):** a second page, `apps/site/story.html`, linked from the bar, the second step and the King of the home page: the premise, the four places with their bosses, the three quests, shrines and what else is found (`apps/site/README.md`). Pages only. `infra/aws/publish.sh` copies it.

**The story and the quests on the website (2026-12-25, not released):** a second page, `apps/site/story.html`, linked from the bar, the second step and the King of the home page: the premise, the four places with their bosses, the three quests, shrines and what else is found (`apps/site/README.md`). The change is pages only; a release from `main` takes the game server too. `infra/aws/publish.sh` copies it.

**The lead's app and browser controls (#111, 2026-12-26, not released):** new screens in the look the owner approved, on phones and in the browser: bookings and session controls are separate areas, the background is the party's place, and health, connection, gold, who is done at the merchant and the statistics come from the server (`apps/admin/README.md`, "Two areas"; `docs/03-system-design.md`, "What the lead sees"). Protocol 50: pages and game server go out together. The browser pages can be put on a phone's home screen. Needs people: a real iPhone and Android phone. Still showing the old controls: the film on the website (`tools/media/montage.ts`, whose phone scene has to be made anew) and the store screenshots (`apps/mobile/store`).

**Rings of light (#113, 2026-12-26, not released):** the rings that fill (quests, revive, stairs, help over a head) are soft moving light, and a column of light comes down on what has been unlocked (`docs/specs/quests.md`, "Rings and the column of light"). Pages only, no new protocol. For the owner: look at the pictures before the release. Not tried: a real office laptop, an online session.

**A box after each step of a quest (#114, 2026-12-26, not released):** whoever does a step reads what it was, why it matters in the story and what comes next; the others get a shorter note (`docs/specs/quests.md`, "The box after a step"). It is away in a fight, goes by itself and closes with X. Pages only, no new protocol. For the owner: look at the texts and pictures before the release. Not tried: an online session with several people.

**How-to guides (#112, 2026-12-26):** four PDFs from `tools/guides`; team lead and players by mail with the request and with the link, all four in the operator panel (`docs/specs/accounts-booking.md`). Not released: the owner looks at them first.

**A run survives a restart of the game server (#119, 2026-12-26, not released):** a booked session goes on from the start of the floor it was on, with heroes, gear, boons, gold, quests, clock and lock (`docs/03-system-design.md`, "What outlives a restart"). Ten players over real sockets play on within about 5 s of a `kill -9` on one computer, 2 s of them the service's own wait. The restart that brings this program to the live server is the last one that loses a run.

**Wording of the customer mails (#143, 2026-12-26, not released):** every mail to a team lead or a player is rewritten in English, in the order the owner set. The owner compares old and new before a release. Texts changed in the operator panel stay as they are until they are reset there.

**A release never disturbs a session (#130, live since v0.1.36):** the deploy waits while a session is running or due within two hours, the empty game server takes the new program by itself, and a last step compares pages, account service and server (`infra/aws/README.md`, "Deploy and render from GitHub"). Seen on the live site: v0.1.57 waited 2 h 10 min and v0.1.58 75 min for a session, and after v0.1.57 the running, empty server took its program. Since 2027-01-01 a published release that does not go live opens an issue for the owner (not tried on GitHub yet: it takes a release that fails). Open: going back tried once on AWS (`ops/HUMAN_TODO.md`); until then #130 stays open.

**Meaner fiends (2026-12-27):** the nine fiend models are remodelled (owner: "fiends should not feel so cute"), the Rime Spitter as a frost vulture. Rendered, trimmed to the graphics memory limit and in the atlases (2026-12-28); waits for a release.

**info@wickwardens.com (2027-01-01):** live: the owner has run `infra/aws/setup_replies.py --contact`, and a mail to the address arrived. The privacy sentences are in (owner's yes, 2027-01-01), not yet checked by a lawyer.

**Answering mails to info@ in the operator panel (#173, 2027-01-01):** released in v0.1.66 (2027-01-01). The changed privacy sentences are in (owner's yes, 2027-01-01, `ops/log/2027-01-01.md`), not yet checked by a lawyer: they have to go live with the same release, because from then on mails are kept for 90 days after the last one. After the release the owner runs `setup_replies.py --answer`; until then the panel shows the mails and says that answering is not set up. Tried with a stand-in for AWS only.
