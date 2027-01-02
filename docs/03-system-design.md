# System design

The game is one web app. Every player opens it in a desktop browser. A game server on AWS runs the simulation for each session and is its authority; every game tab is a client that sends input and draws what the server tells it. The team lead also has admin controls, on the phone or in a browser, that talk to the same server. Voice chat runs through a separate media server.

```
 Players' computers (up to 10, the team lead's included)
 +-----------------------------+
 | Game tab                    |  input            +---------------------------+
 | Keyboard input              | ----------------> | Game server (AWS)         |
 | Prediction, interpolation   | <---------------- | Simulation (authority)    |
 | Renderer, audio             |  snapshots        | Sessions, limits, credits |
 | Microphone                  |                   +---------------------------+
 +-----------------------------+                        ^
        |  voice                                         | admin commands,
        v                                                | lobby and run state
 +-----------------------------+                   +---------------------------+
 | Media server (AWS)          |                   | Team lead's phone or      |
 +-----------------------------+                   | browser: admin controls   |
                                                   +---------------------------+

 Also on AWS: static hosting, team lead accounts, payment and purchase check.
```

## Technology stack

Everything is TypeScript: plain text code that an AI coding agent can write, run and test from the command line. Nothing depends on an editor with binary scene files.

| Layer | Choice | Reason |
| --- | --- | --- |
| Language | TypeScript everywhere | One language for game, simulation, server, admin controls and tests |
| Game framework | [Phaser 4](https://github.com/phaserjs/phaser) | 2D WebGL framework with sprites, tilemaps, cameras, audio, lighting with normal maps |
| Build | Vite | Instant reload in the browser |
| Simulation | Own TypeScript module with no rendering and no Node-only code (`packages/sim`) | The same code runs on the game server, in client prediction and in headless tests |
| Game server | Node service (`services/game`) | Runs `packages/sim` for many sessions; plain WebSockets |
| Protocol | `packages/protocol` | Message types, binary input packets and snapshots shared by server, clients and admin controls |
| Levels | Room templates as text map files (LDtk or Tiled JSON) | The generator stitches them together |
| Assets | Sprites rendered from Blender by script (CC0 packs for creatures); sound, music and speech from models on fal.ai; processing by own scripts | No contractors (D18); cheap to produce, light to draw |
| Voice chat | WebRTC audio in the browser through a self-hosted [LiveKit](https://github.com/livekit/livekit) media server | One upload per player instead of nine, mute by the team lead, a fallback path for company networks; the server runs locally and in CI as well |
| Admin controls | TypeScript web client (`apps/admin`), also packaged with Capacitor | A web page for any phone or browser; one code base for the iPhone and Android apps |
| Tests | Vitest for simulation, protocol and server, Playwright for game tabs and admin page | Whole sessions run headless, locally and in GitHub Actions |
| Automation | The owner's computer for the agent, GitHub Actions for CI and deploys | The agent needs Blender and the terminal (D11) |

## Repository layout

```
apps/game          The game web app (client of the game server, plus local mode)
apps/admin         Admin controls: mobile web page
apps/mobile        The team lead's app for iPhone and Android (Capacitor), from apps/admin's modules
apps/solo          The game alone as an app for iPhone and iPad (D20, docs/specs/solo-app.md), from apps/game's modules
packages/sim       Headless game simulation, no rendering or Node-only imports
packages/protocol  Shared message types, packets and the Transport interface
services/game      Game server: sessions, simulation, limits (AWS)
services/account   Team lead sign-in, session credits, payment and purchase check (AWS)
tools/art          Image manifest, style lock, generation and cleanup scripts
tools/audio        Manifest and scripts for sound effects, music and speech
tools/media        Screenshot, video and gallery scripts
tools/playtest     Bot clients and headless playtests
docs/              Product and design documents (source of truth)
ops/               Agent state: backlog, decisions, questions, logs
```

## Roles in a session

| Role | Runs on | Does |
| --- | --- | --- |
| Game server | AWS | Runs the simulation at 60 ticks per second, validates every input and admin command, sends snapshots, enforces session limits |
| Client | Every player's game tab | Sends input, predicts its own hero, interpolates everything else |
| Admin controls | The team lead's phone (app or web page) or a browser | Sends admin commands, shows lobby and run state, buys sessions |

The team lead's game tab is a client like any other. All players have the same network delay conditions, and no session depends on anyone's laptop.

## Networking

- **One connection type.** Each game tab and the admin controls hold one secure WebSocket to the game server on port 443. This passes company proxies and firewalls. There are no direct connections between players.
- **Transport interface.** All code talks to a `Transport` (connect, disconnect, input packets, reliable messages). Implementations: in-memory for tests (with optional latency, jitter and loss) and WebSocket for real sessions.
- **Local mode.** For development and for the playtest site before AWS exists, a game tab can run the simulation itself for a single player. No session, no other players.

| Channel | Direction | Content | Rate |
| --- | --- | --- | --- |
| Input | Client to server | Sequence number, move vector, aim direction, button bitmask | 60 per second |
| Snapshot | Server to client | Positions and states of all heroes (for the minimap) and of enemies and projectiles near the client's hero; last input sequence applied; a hero's current action, so its attack can be drawn | 20 per second |
| Private state | Server to client | Own health, resource, cooldowns, loot, inventory changes | On change |
| Own numbers | Server to client | What this player's own blows and heals have just done (`numbers`, protocol 52): the server sends nobody the figures of anybody else | As it happens, at most 20 per second |
| Explored | Server to client | Squares of the floor that anybody of the party has seen, for the minimap; all of them on joining and on a new floor, then only new ones | On change, at most 4 per second |
| Control | Client to server | Join, hero choice, equip, spend point, shop, vote | On action |
| Admin | Admin controls to server and back | Lock, switch the shared link, remove or mute a player, let a bot play for one, bring a hero to the party, divine intervention, start, pause, new run, restart from the last boss beaten, settings; lobby, run state and progress | On action or change |
| Lead state | Server to admin controls only | Floor, camp and boss with their time and health, gold and what was bought, for each hero class, health, connection, whether they are done choosing, and the figures of the run; after the end the last run's, with names | Once a second |

Input packets that arrive late or out of order are ignored. The server applies one input per tick from a short queue that evens out jitter, drains a backlog at double speed (button presses are kept), and stops a hero whose tab has sent nothing for a fifth of a second. The client eases corrections in over about 200 ms. Messages carry a version field so an outdated client can be told to reload.

### Client netcode

- **Prediction.** The client applies its own movement input at once with the same movement code as the simulation, then corrects itself when a snapshot disagrees.
- **Interpolation.** Other heroes, enemies and projectiles are drawn slightly in the past (about 100 ms) and interpolated between snapshots.
- **Hits and damage** are decided by the server only. The client plays attack animations at once and shows damage when the server confirms it.
- **Targets.** A client's own movement reacts within one frame. With an 80 ms round trip, confirmed hits show within 150 ms.
- **Snapshot size.** Snapshots are binary, limited to what is near each client's hero, and delta-compressed from the vertical slice onward.

## Voice chat

Voice is separate from the game traffic, so a problem in one does not break the other. There is no video.

- **Media server.** Every game tab sends its microphone to a media server (LiveKit, self-hosted) and receives the others from it. It runs locally (`npm run dev:voice`) and in CI; on AWS on the game server's machine, once the owner has switched it on (`infra/aws/README.md`, "Voice chat"). The game server offers voice only where `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` are set; without them nothing of it shows.
- **Rooms and tokens.** One voice room per session. Only the game server makes rooms (`room.auto_create: false`), before every token, because an empty room goes after a while: a modified client whose token the media server renews cannot bring back a room that was deleted. The game server sends a token to every tab that joins, and a fresh one on request. It is good for 60 seconds to get in, for one room, and for the microphone only: no video, screen or data.
- **Mute and removal.** The team lead's one mute covers chat and voice. The game server tells the media server, which unpublishes the microphone; no tab holds rights over another. Who is removed or drops is taken out of the voice room, and the end of the session ends the room. Every 5 seconds the server puts right whoever came back with an older token.
- **In the game.** The join screen has an optional microphone check, off until ticked. V or the button turns the microphone on and off. Who speaks shows as waves at the name over the hero and in the party list. After a mute the microphone stays off until the player turns it on. A reload of the tab keeps it as it was.
- **Failure.** A tab that cannot reach the media server says so on the button and tries again, less and less often. The game goes on.
- **Company networks.** Voice falls back from UDP (port 7882) to TCP (7881) and then to TLS on port 443 through the server's built-in relay. The game and the relay share port 443 by the name that the browser asks for (`infra/aws/server/voice.sh`). Tried in a network of our own that lets through only port 443; it must be tested on real company networks. A proxy that opens TLS connections will probably stop the relay. The relay sends to the media server only.
- **Connection test** (#124, `/admin/check.html`). A lead can try all of this beforehand: `docs/specs/connection-test.md`.
- **Cost and load.** Voice for 10 people needs little traffic and little processing power, on the server and on the laptops.
- **Privacy.** The microphone is optional and off until the player allows it, and turning it off releases it. Nothing is recorded or stored; the media server only forwards. Browsers contact no server but ours: LiveKit's default STUN servers (Google, Twilio) are replaced.
- **Game audio** plays in each tab and is lowered while someone speaks.

## Text chat

- **Path.** A `chat` message goes over the game's own connection to the server, which sends it to every connected player, the writer included, in the lobby and in a pause too. The simulation knows nothing of it.
- **Limits, on the server.** One line of plain text, 200 characters; five messages at once, then one every two seconds for each player, reloads included. What is over the limit goes back to the writer with the reason.
- **Mute.** The team lead mutes a player from the admin page or the host controls. It holds through reloads, new runs and restarts of the game server ("What outlives a restart"); `muted` is part of the roster. With a personal link it sticks to the seat (see "Personal links"). Somebody who opens the shared link in another tab is a new player and not muted: the lead can lock, remove or switch that link off.
- **Privacy.** Nothing is stored or logged: a message is passed on and forgotten, so whoever joins later or reloads does not see earlier ones. The admin controls do not receive messages.

## Calls

"To me" (G) and "Rescue needed" (R), also as buttons, are switches: on until pressed again, and off when the sender's connection goes. A "Rescue needed" made in trouble (down, under the Supper bell, or with an ailment) also ends by itself, for everybody, in the tick in which none of these is left (`endCalls` in `services/game/src/session.ts`; the server sends the usual `signal` with `on: false`). One made without trouble, for example for healing, stays on until pressed again, also if trouble comes and goes meanwhile. The client sends `signal` with `on`; the server passes it on to every other player ("to me") or to the other Clerics, to everyone if there is none ("rescue needed"), and back to the sender, whose button shows what is on. The same call goes on at most every 2 s. Who joins is told the calls that are on. Those who get one see a ring on the minimap (with a cross for rescue) and a word over the sender, or an arrow at the border. Protocol 27.

## Join flow

1. The team lead signs in with an email address, in the admin app or on the web, and requests a session: a free trial (1 hour, 2 people) or a team session. The owner confirms it, a team session is then paid, and the link is released (D19).
2. The game server creates the session and returns an invite link.
3. A booked session can be joined from 10 minutes before its start; the run waits for the start (`docs/specs/accounts-booking.md`, "Joined early"). The team lead opens the link on a computer to play, and shares it with the team. The admin controls stay open on the phone, or in a panel next to the game for a team lead without a phone at hand.
4. A player opens the link in a desktop browser, enters a name, checks the microphone (optional), picks a class and spawns next to the party. Team members need no account. On a phone the link shows a page that says the game needs a computer, with ways to send the link there and the way to the admin controls; it loads no game and takes no seat (`apps/game/src/phone.ts`). A tablet shows that page first and can go on to the game; laptops with touch screens get the game. A browser that cannot run the game says so before anything of it is loaded (`apps/game/public/able.js`; `docs/specs/limits.md`, "Browsers"). A link that opens nothing says why before anybody types a name: unknown or mistyped, not confirmed yet, cancelled or over (`apps/game/src/trouble.ts`; the reason comes from the account service).
5. Whoever joins a started run on floor 1 or deeper is settling in: for 60 seconds, or until they press Use or a camp starts, the simulation counts them as away, so stairs, bosses and the King's puzzle do not wait for them. The roster says so (`settling`), only so that the numbers at the stairs and at the thank-you card leave them out as the server does; nothing else shows it. A reload neither starts nor ends it, but whoever comes back after their hero has left joins anew.
6. If a player's tab closes or drops, the hero follows the party on autopilot for 30 seconds, then leaves. With a bot in their place (see "A bot stands in") the hero stays for as long as anybody is connected. Reopening the link in the same browser restores it. After a lost connection the page comes back by itself, with the same hero (`apps/game/src/rejoin.ts`): it takes 5 seconds without a snapshot for a loss, says so over the game, and tries again after 0, 1, 2, 4 and then every 8 seconds until the server lets it in, refuses it, or says that the session is gone. The microphone is off meanwhile and then as it was. A page that is out for good (removed, playing elsewhere, refused, session gone) draws the game only once a second behind the panel that says so.
7. If the team lead's tab or phone drops, the session goes on. Admin controls return when the team lead reconnects.
8. The session ends when the team lead ends it or its time limit is reached; players get a warning 10 minutes before. Everybody is then shown the end screen with the awards: of a run that was won, else of the last one that left the surface. Whoever opens or reloads the link afterwards gets it too, for as long as the server has the session (a booked one until its booked time is over, others for 10 minutes with nobody in it).
9. The lead can take the end back while there is time ("Open it again"): the session is an empty lobby again, everybody joins anew, and the time that has passed stays used. An end by a cancelled booking is final. On the wire this is the command `restart` for an ended session.

## Personal links

Every invitation mail carries a link for one person (#95, protocol 46): `?code=<code>#seat=<token>&name=<name>`. Seat and name stand after the "#", so no server on the way sees them.

- **The token** (`services/game/src/seats.ts`) is worked out from the address (without regard to capitals) with the key of the session's controls, and carries a seal that the server checks. So the same person always gets the same link, also after a restart of the game server, and nothing has to be kept about who was invited. Nobody without that key can make one or tell an address from it, and it gives no admin rights.
- **One seat.** The server takes the token as the player's own. Opening the link again, in any browser, takes over the hero: the page opened last plays, the older one says so (`moved`) and stops. A page that lost its connection and comes back by itself (`back`, with the name of the page), or that never got in and tries again, does not take the seat from another page that has it; loading it again by hand does.
- **Mute and removal** stick to the seat until the session is over: through reloads, other browsers, new runs, an end that is taken back and, for a booked session, a restart of the game server ("What outlives a restart"). There is no way to undo a removal. They hold for the link, not for the person: while the shared link is on, somebody muted or removed can come in with it as a new player (without what stands after the "#", or from another browser), which the controls say beside the players. A browser in which somebody was removed presents that token again with either link and is refused (`apps/game/src/identity.ts`). Somebody who joined by the shared link, was removed and opens their own mail link in another browser gets in: that takes a second removal.
- **The name** in the link fills in the join form and can be changed there.
- **Places.** An invitation keeps no place free: a trial has two and a locked session lets nobody new in, personal link or not.
- **The shared link** stays for a team chat. "Switch this link off" in the controls ends that: then only personal links let anybody new in (`personal` tells the others, before they type a name), whoever has joined can come back until the lead ends the session, and the host's own link still works. It stays off when the lead takes the end back, unlike a lock, because personal links still open the session; who had come by the shared link then needs a personal one, or the switch. It also stays off after a restart of the game server, and whoever had come by it before gets back in then.

## What outlives a restart

A restarted game server makes a booked session anew when its link is next asked for. The run goes on from the start of the floor the party was on, and what the team lead has decided about players still holds. Sessions without a booking are gone.

**The run** (#119, `services/game/src/runs.ts`, `packRun` in `packages/sim/src/checkpoint.ts`):

- **Kept:** the run as the party came to its floor (classes, gear, boons, figures, gold, quests, keys, secrets, bosses beaten, the map), the checkpoint of the last boss, the clock, the lock, the pause, holiday decorations, quests and the website's address at the end as ticked, and who played: number, class, colour and whether a bot plays. Also the counts of the session for all players together (`docs/specs/reports.md`), with their id, and for whom the game has failed. Of a player only the SHA-256 of their token; no names, which the players' own pages bring back.
- **When:** from the first start of a run on; the counts alone from the first player on. Written anew on every staircase, up or down, when a boss falls, and when somebody joins or leaves or the lead changes something; for the counts also every 30 seconds if they have changed, and as the server stops; into a new file that then takes the place of the old one.
- **Where:** `RUN_FOLDER`, one file for each session; on AWS `/var/lib/crawl-game/runs/<code>.json`, beside the decisions. Without it, as in local development, nothing is written.
- **Coming back.** The pages do it by themselves (`rejoin.ts`; the lead's controls too). Nothing moves before the first player is back; then the others' heroes are there as those of players who are away, for 30 seconds (one a bot plays for stays, but is waited for no longer than that), and the camp that every new floor begins with waits for their pick. Whoever comes later gets their hero all the same, also into a locked session. The message `resumed` names the floor: players, host and lead read that the server was restarted and where the run goes on. It is only added, so the protocol stays the same and a page from before the restart plays on without those words.
- **Once the boss of a floor has fallen** the run goes on from the floor below, as with the lead's restart from there. A party that had just been wiped out gets its floor once more. After a won run, or an end by the lead, the session is a lobby with the clock where it was.
- **The clock goes on** while the server is off.
- **How long:** until the booked time is over or the booking is found to be cancelled or deleted; if the server is off then, the file goes when it is next started. An end by the lead deletes run and players from it at once.
- **If a file does not fit** this version of the program (`RUN_FORMAT`, and every field is compared) it is dropped, the log says `runs: ...`, and the session is an empty lobby. The same if the server has gone down five times in a row within a minute of taking it up. A session that an error has closed goes on in the same way, without a restart.
- **Who hears of it:** beside the runs, `presence` holds how many players were connected, written every 30 seconds while there are any. A server that starts within 5 minutes of that says so in `/health`, and the account service mails the operator (`docs/operator-alerts.md`).
- **Not kept:** what was done on the floor itself, the special reward (the lead's own words may name somebody; the field is empty again and players see the default), the end screen, calls and chat.

**Decisions about players** (#107, `services/game/src/decisions.ts`):

- **Kept:** mutes, removals (the host's too) and whether the shared link is off; while it is off, also who had come by it, or a restart would shut them out. A file, `DECISION_FILE`, has this beside the code of the session: of a player only the SHA-256 of their token, so no name and no address, and nothing that lets anybody in. Whoever shows such a token goes on with it instead of getting a new one.
- **Where:** on AWS `/var/lib/crawl-game/decisions.json` on the game server's own disk, readable by that program only. It outlives a crash, a new program and the idle stop; a replaced machine (`create.py --replace`) starts without it. Without `DECISION_FILE`, as in local development, nothing is written.
- **How long:** until the booked time is over, also if the lead ends the session before, because an end can be taken back; or until the booking is found to be cancelled or deleted. If the server is off then, the entry goes when it is next started. A session about which nothing is decided is not in the file.
- **If the file cannot be written or read** the game goes on and the log says `decisions: ...`; writing is tried again every 30 seconds.
- **Not kept:** names, and which page holds a seat.

## The lead's help during a run

All three are in the session controls (Party, one player; Setup, The run; intervention also on the first screen of a boss fight) and in the host controls (protocol 26).

- **Bring to party.** Moves a player's hero, the lead's own included, to a free spot beside the largest group of the others on their feet (heroes within 200 units, one to the next, are a group; those with a player at the controls count first). A downed hero is moved and stays down, to be revived there; an away hero is moved too. Nothing happens when nobody else stands.
- **Divine intervention.** Weakens the boss of the place the party has got to, awake or still ahead, by a quarter of its full health and damage, at most twice per boss and run, only in a started run, after a second tap. The boss keeps the share of health it has, so this cannot beat it, and the thirds of the Lantern King's shield stay. Called fiends are not weakened. Everybody sees a line about it. Several bosses in one arena (`specs/foundry.md`) are weakened together, twice at most, whatever each was before.
- **Progress.** Floors 1 to 10 with the bosses marked, and the session time used with the planned run marked as a stretch of the bar, 90 to 120 minutes (owner, 2026-12-27; before: marks at 90 and, as "double", 180), and a line on the pace. On pace is a run that will be done within 120 minutes, so 12 minutes a floor; up to 3 hours is slower and still fine; beyond that it is slow, up to the point where it no longer fits into the session. Double the plan is the whole session of 4 hours, so it has no mark of its own. The server gives the times, so a reload keeps them.

## What the lead sees

The team lead's screens follow the party (#111, protocol 50): the place behind them, and the one thing to tap that fits the moment.

- **The message** `lead` (`LeadState` in `packages/protocol/src/messages.ts`, made in `services/game/src/leadState.ts`) goes once a second to connections that have shown the admin key, and to nobody else. Pages work everything out from it; the simulation only answers two questions for it (`bossAwake`, `stillChoosing`).
- **Connections.** The server pings each player's socket and averages the time there and back; an answer that is overdue counts with the time it has taken so far. Rounded to 5 ms. Three bars up to 100 ms, two up to 250, one above.
- **Nothing is stored.** The figures live as long as the run; those of the last run stay in the server's memory until the session is gone, so that they can be read after the end. The privacy text names them.
- **Versions apart.** The message is only added. An older page or app ignores it and works as before. A newer page with an older server has no such figures: it takes the floor from the progress, shows no health, connection, gold or statistics, and every control works. Admin connections carry no version; players' tabs with another protocol are told to reload, as always.
- **The situations** are worked out in one pure function (`apps/admin/src/session/situation.ts`): waiting to start, exploring, somebody away, camp and merchant, boss fight, introduction, everybody down, paused, the players' vote below the King (#159, protocol 51), won, ended. Each has a main action.

## A bot stands in

For a break (#70, protocol 41): "Let a bot play" beside each player on the admin page and in the host controls, and "Stop the bot".

- **The hero stays the same**, with gear, boons and gold. `bot` in the roster tells everybody: "(bot)" at the name over the hero, "bot" in the party list, "(a bot plays)" on the controls, and a notice with "I am back" on the player's own screen.
- **The player is back at once** with that button, a fresh press of a game key, a click into the game, or by picking a boon, using the merchant or calling the others. A chat line, the microphone, a reload or a key held since before does not count. The lead can end it too.
- **What it does** (`packages/sim/src/standIn.ts`, pure, no randomness, no memory): steps out of red shapes, helps the fallen up, follows the nearest player at the controls, fights what is near, uses the skills of its class except Stealth, and drinks potions. Where all four bosses fight at once it also keeps apart from the others and off patches (`docs/specs/foundry.md`). It never presses Use: no stairs, countdown, shrines or doors shut.
- **What it leaves alone.** It neither proposes nor votes at the merchant's. As long as the player is connected, their boon cards wait for the full time of the camp (30 s, 45 s with a merchant); only then is the first one taken, as for everybody. For a disconnected player nobody waits, and the first card is taken when the camp ends. What the bot does counts for no award; what the player did before does.
- **Nobody waits for it.** It counts as away: at stairs, for the countdown on floor 9 and the loading of floor 10, for bosses, the King's puzzle, quests and votes. It goes down with the party. The boon cards of a connected player are the one exception. If bots play all the others, a newcomer's minute of settling in ends at once, because nobody else is there to go ahead.
- **Connection.** The switch holds through a reload, a new run and a restart. If the player's connection drops, the hero stays for as long as anybody else is connected; with nobody connected the usual 30 seconds count, so the server still goes idle. In a full session such a hero gives up its place to whoever joins, the one longest disconnected first, so that the same person gets in from another computer (with a new hero). Whoever comes back in the first browser finds the old hero as it was, if there is room.
- Local play has no such switch.

### When the last one standing does nothing

A run ends only when everybody is down, and a hero whom no fiend sees is never attacked. So that somebody who is connected but not there does not hold up the rest (#108, protocol 49, `watchIdle` in `services/game/src/session.ts`):

- **When it counts.** Somebody at the controls is down, and everybody at the controls who still stands does nothing: no key, no click into the game, no chat line, no call. Time before the others fell does not count, nor does a pause, a camp or the introduction of a boss. Mouse movement alone does not reach the server and is no sign. Auto-attack would be one, so the page lets it rest after 25 s in which the player did nothing at all (`QUIET_TICKS` in `apps/game/src/mouse.ts`); the count begins after that.
- **After 40 s** a warning with a countdown and a sound, on the screens of those standing only: "Somebody is down and needs you. Press any key of the game, or a bot plays your hero in 20 s." Any of the signs above, or its button "I am here", gives the whole time again.
- **After 60 s** a bot plays the hero, exactly as if the lead had switched it on: it goes to the fallen wherever they lie, and the player is back with one press. Nothing is lost.
- **If only bots or disconnected heroes stand for 120 s** and nobody is being helped up, they fall too and the run is over, so the lead can restart from the last boss. That also holds for bots the lead has switched on.
- There is one count for all who stand. It starts anew whenever one of them does something and whenever others stand than before (a fall, a revive, somebody comes or goes, a bot is switched), so nobody loses the hero without the full 20 s of warning. The message is `idle` with the tick at which the bot takes over, or 0.

## Address

The public address is `wickwardens.com`, with the game server at `game.wickwardens.com` (#87). The first address, `couchcrawl.derschweigert.de`, stays and leads there with path, query and fragment. Both are served by the same distribution and the same server, and the owner switches between them with one script: `infra/aws/README.md`, "The address".

## Invitation mails

- **Path.** On the admin page the team lead enters their own name and up to ten lines of name and address. The page sends them to the game server, which passes them to a second program on the same machine; that one writes the mail and sends it through Amazon SES. The game server itself has no AWS credentials.
- **Who may send.** For a session that exists: somebody with the create key, or the lead of a booked session with the key of its controls (`X-Admin-Key`), which the account page has. The key of a session that was not booked sends nothing. 30 mails for a session, 100 a day (UTC); mails that were not sent do not count.
- **Content.** Fixed words, in text and HTML: what the game is, the personal link, a laptop with mouse and keyboard, and that the lead says when to join, because the server sleeps when idle. Of what was entered only the checked names appear in it, never in the subject.
- **How long the link works.** A session that has invited is kept for 30 minutes with nobody in it instead of 10; the server on AWS stops after 30 minutes without players as well. So invitations go out shortly before playing.
- **Sending again.** The admin page keeps whom a mail may have reached in the lead's browser, for the current session only, and offers the same link again per person or to all, within the same limits. The list carries the end of its session, as the game server says it (four hours from the mail while the server has not said it yet). It is deleted when the lead forgets it, or creates or opens another session, and at the latest when that time is over: within a minute on any open page of the lead (account page, admin page, app). Controls that are open also delete it at once when the session ends early; ended early elsewhere (another device, a cancelled booking), it stays until the time is over. With no page open a browser deletes nothing, so then the next of these pages does. A list without an end, from before 2026-12-28, goes at the first of them. A session that is opened again after its end starts with an empty list.
- **Privacy.** On the server, names and addresses are used for the mail and forgotten: not stored, not logged, not repeated in errors. Only the number of mails of the day is kept. Once a personal link is opened, its token (a number worked out from the address, "Personal links") is held in memory with the seat for as long as the session exists. SES is told not to put addresses on its suppression list; it necessarily handles them for the delivery.
- **Result.** The page shows for each address whether SES took the mail or refused it. A bounce later is not seen.

## Game simulation

- **Fixed tick.** 60 updates per second on the game server; clients render with interpolation.
- **Deterministic.** All randomness comes from a seeded generator. The same seed and inputs give the same run. This serves tests and replays; clients are kept in sync by snapshots, not by lockstep.
- **Pure.** `packages/sim` uses no rendering, DOM or Node-only code, because it runs both on the server and in the browser.
- **Scaling.** Enemy count, health and loot scale with the number of heroes in or near a room, re-evaluated when heroes enter or leave, because the party may split up.
- **Camera.** Each tab's camera follows its own hero. The simulation knows nothing about cameras.
- **Dungeon generation.** Seeded: hand-built room templates stitched by a graph generator.
- **Performance.** On the server: tick time under 4 ms for 10 heroes and about 100 enemies, so one processor core carries several sessions. On clients: sprite batching and object pooling; a typical company laptop with integrated graphics sets the budget.

## Asset pipeline

All assets are generated by AI models or by code and committed to the repository like code. `docs/06-asset-generation.md` has the full list per kind of asset.

- **PixelLab only where Blender does not reach.** Its [API](https://api.pixellab.ai/v2/llms.txt) stays configured in `.mcp.json`; the look is not pixel art (D6).
- **Blender for all sprites.** On the owner's computer the agent can build models and animations with Blender's Python interface and render them as sprites; see `docs/06-asset-generation.md`.
- **fal.ai for everything else.** Key art and marketing images, sound effects, music and spoken lines, through the models it hosts.
- **Code where possible.** Visual effects, simple sound effects and UI are made in code.
- **Manifests.** `tools/art/manifest.json` and `tools/audio/manifest.json` list every asset with its prompt, tool, parameters and status. Scripts read them, call the APIs, clean up the results and write sprite sheets, atlas files and audio files. Re-running regenerates only what changed.
- **Style lock.** One camera, one light set-up and one material set in Blender; team colours and enemy colours are fixed in one place.
- **Checks and gallery.** Technical checks run in CI; a gallery page on the playtest site shows and plays every asset.
- **Keys.** `PIXELLAB_API_KEY` and `FAL_KEY` live in `~/.config/couch-crawl/env` on the owner's computer, outside the repository, and also as GitHub Actions secrets for the cloud fallback. Never commit them.
- **Spend cap.** See `ops/SPEND.md`.

## Data and persistence

- **Team lead account.** Email address, session credits, purchase and invoice records, list of past sessions with their team summaries. Sign-in by one-time code sent by email; no password.
- **Team members.** No account. Name and hero live in the session on the server and in the browser's local storage for rejoining; they are deleted from the server when the session ends, except what the team summary shows.
- **Session state** lives in the game server's memory. For a booked session the run as it was at the start of the floor, and what the team lead has decided about players, are also on the server's disk and outlive a restart ("What outlives a restart").
- **Assets** are static files, cached by the browser after the first visit.

## Backend on AWS

| Service | AWS building block | Purpose |
| --- | --- | --- |
| Web game, admin page and assets | S3 and CloudFront | Serves everything over HTTPS |
| Game server | Node service on Fargate | Sessions, simulation, snapshots, limits |
| Media server | LiveKit on the game server's machine, with its TLS relay | Voice chat for each session |
| Accounts and credits | Cognito and DynamoDB | Team lead sign-in, session credits, session records |
| Payment | Lambda, with Stripe (`specs/stripe.md`) | Payment by card or invoice, on the web only (D16); adds credits |
| Config and telemetry | S3 and a small ingest endpoint | Balance values, crash and session metrics |

Until an AWS account is connected, the game server and media server run only locally and in CI, and the playtest site on GitHub Pages offers local mode for one player.

## Where work runs

The agent works on the owner's computer (decision D11); checks and deploys run in GitHub Actions.

| Work | Where it runs |
| --- | --- |
| Implementation by the agent | The owner's computer: `scripts/agent-start.sh` in a terminal, the Claude Desktop app, or `claude remote-control` |
| Gate and push to `main` | `scripts/ship.sh` on the owner's computer, run by the agent at the end of each session |
| Tests and type checks on every push | GitHub Actions (`ci.yml`) |
| Playtest builds | GitHub Pages (`deploy.yml`) |
| Asset generation | The owner's computer: Blender, and the PixelLab and fal.ai APIs with keys from `~/.config/couch-crawl/env` |
| AWS deploys | A GitHub release (`npm run release`) starts `deploy-aws.yml`, which uses an OIDC role and deploys only a commit whose CI has succeeded; `infra/aws/README.md` |
| Admin app builds for iPhone and Android, store uploads | GitHub Actions macOS and Linux runners (Beta phase) |
| Cloud fallback for an agent session, without Blender | GitHub Actions (`drive.yml`, started by hand) |

## Development order: no native builds and no real payment until Beta

| Work | Before Beta | Beta |
| --- | --- | --- |
| Gameplay, content, balance | All of it | Nothing |
| Game server, networking, join, reconnect | Local server, browsers and bot clients; on AWS once connected | Hardening |
| Voice chat | Local media server; on AWS once connected | Hardening on company networks |
| Admin controls | Mobile web page | Capacitor projects for iOS and Android, store listings. Begun ahead of Beta on the owner's word of 2026-12-25 (#89, `apps/mobile`) |
| Accounts | Email code sign-in and booking with a fake store (`docs/specs/accounts-booking.md`, owner, 2026-12-23) | Hardening |
| Payment | Fake store that grants credits | Web payment by card or invoice; none in the app (D16) |

## Trust and safety

- The server validates every input and admin command. Admin commands need the team lead's signed-in session.
- All game logic and all limits run on the server, so a modified client can neither cheat nor extend a trial.
- Sessions are invite-only by link, shared or personal. Voice is live only and never recorded. The team lead can mute or remove a player. User-generated content is player names, chat messages and the team lead's reward: length-limited, filtered and shown as plain text only.
- Personal data is kept to the team lead's email address and purchase records. One exception: up to ten pictures of the game per booked session, without names, for 30 days (`docs/specs/pictures.md`, D17). The reports of the operator keep counts and sums by month that name nobody; the game server tells the account service how a booked session was played, in counts for all players together (`docs/specs/reports.md`), and the team lead sees the result once it is over. If the game fails on a page, the page says so with kind, version and family of browser; the error's words are cleaned and only in the log for 14 days. So that a run survives a restart, the game server's disk has it until the booked time is over, with players as the digest of their token ("What outlives a restart"). The mails with a team lead about a booking are kept with it as text for 90 days (`docs/specs/accounts-booking.md`, "Mails kept").

## Testing

- Unit tests run the simulation headless: many seeded runs to check balance and catch crashes.
- Netcode tests run server and clients over an in-memory transport that adds latency, jitter and loss, and check prediction error and snapshot size.
- A bot client simulates 10 players against a local game server for load and soak tests; several sessions at once measure how many one core carries.
- Playwright opens 10 game tabs and the admin page against a local game server and plays a scripted session end to end.
- Voice chat is tested in Playwright with the browser's fake microphone against a local media server: join, mute, admin mute, reconnect.
- Human online sessions of 4 and 8 to 10 players at each milestone gate, including colleagues who do not usually play games.
