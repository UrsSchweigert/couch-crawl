# Reports for the operator

Issue #96. Owner, 2026-12-24: "please also create statistics and reports i might find relevant". What is shown was chosen by the agent; the owner prunes it.

A page of the operator panel ("Reports", `operator.html#reports`), made for a desktop, for a month or a year. Every chart has its table beside it, every table its CSV file (semicolons, decimal commas, for Excel in Germany; text that begins like a formula is made harmless). "Print, or save as PDF" gives the same page dark on white. No analytics service, no tracking.

## What the figures rest on

Months, weekdays and hours are those of Germany. Trials are in no amount.

| Figure | What it is | Counted in the month of |
| --- | --- | --- |
| Money received | What was still due when the operator pressed "Mark as paid", or was paid online. A credit is no new money. The operator enters the day the money arrived (today by default, no day to come and none before the request); online it is the moment of the payment. One marked before the panel asked for the day (#101) counts on the day it was marked | the day it arrived |
| Corrections | What the operator entered because money was paid back or a payment was marked wrongly. Beside the money received, which stays as it was; the § 19 meters take both | the day entered |
| Paid sessions, worth | The price agreed at the request (`prices`), or for what a credit paid what was once received for that credit, 0 for a gift. Host included. Done: its time is over. To come: before that | the session |
| Average | Worth divided by paid sessions, host included, gifts as 0, sessions of unknown worth left out | the session |
| Not paid yet | Confirmed, what is still due. Asked for and not confirmed stands beside it | the session |
| Kept after cancellation | What was paid for a session cancelled too late, and the 20% kept when a lead chose money after the 14 days (#115). Not among the paid sessions, but in the money received | the session |
| Owed as credits | What was received for credits that nobody has used yet, now | |
| Given back | What went back as credits because a session fell through | the day it fell through |
| Requests and what became of them | Every request in exactly one of: took place, to come, still open, declined, cancelled free, cancelled late, lapsed, failed through our fault (#129) | the request |
| Trials followed by a paid session | The same lead has a later session that is paid | the trial |
| Returning leads | The same lead had an earlier paid session | the session |
| Host's fee for an hour | The fee alone, divided by the hours inside (kick-off 20 minutes, assumed; whole session 4 hours) and the assumed time to prepare, which the owner sets (30 minutes by default) | the session |

"Took place" means that the booked time is over, not that somebody came; the sessions as played say more.

## Corrections

A form under the reports adds a correction: a day of this year or the last one, an amount (minus for less money) and one of three reasons. Nothing is typed, so that nobody is named.

- A correction is a record of its own with the day it was entered. None is ever changed or deleted; an opposite one takes it back. At most 500 are kept, and one more is refused. The page gives each a random id and keeps it until the service has answered, so one that is sent again after a lost answer is added once.
- Money paid back counts on the day it was paid back. A wrongly marked payment is taken off on the day it was entered for. A payment on the wrong day needs two: minus on that day, plus on the right one; so does money that arrived before the request, which "Mark as paid" does not take. Which year paid back money belongs to is for the tax adviser.
- The page shows the sum, a column by month and each correction (with its CSV file) where there are any; the monthly mail says the sums of the month and the year.
- It changes no booking, credit or invoice. If the money for a booking never came, the booking is cancelled in the table and the credit that this gives back is taken away under "Credits".

## What cannot be shown

- Sessions deleted before counting began, that is before the first run of the service with this change; the page names the day. Credits given and taken back by hand are counted from then on.
- For bookings from before 2026-12-24 without prices: what was received. For those without a history: when they were requested, and when and how much was paid. The page counts them and says how many there are; it does not guess.
- Returning leads and trials that led to a session beyond about 90 days: the earlier booking is forgotten by then. Remembering more would mean keeping more about people.

## Sessions as played

The game server counts each booked session (`services/game/src/tally.ts`), for all of its players together, and hands the counts to the account service: `POST /session/<code>/played` with the server key it has had before, every ten minutes if there is news, sooner once a run is over or nobody is there, at once when the session ends, and when it stops. It has no AWS credentials for this and waits for nothing: if the account service cannot be reached, it tries again later.

| Count | What it is |
| --- | --- |
| Players | The most connected at the same time, against the seats booked |
| Minutes | With the game running and somebody connected; no lobby, no pauses |
| Floors | The deepest floor; on which floor the whole party fell; runs begun from the start (a retry from a checkpoint is not counted, and the page says so) and won, also after a retry. Below the King come the Old Foundry, floors 11 and 12, and the Casting Hall, floor 13 (`foundry.md`). Winning there is no second win |
| Bosses, quests, secrets | The most of each in one run. For the team lead only ("What the team lead sees"): in no report and no sum. Quests only if a run had any |
| All four at once | Only of parties that went down to the Casting Hall: beaten or not. For the team lead only, like the bosses |
| Came back | A lost connection, or the page loaded again |
| Loading | Seconds from opening the page until the game was loaded; 20 or more is slow |
| Poor frame rate | The game had to make the light cheaper or give up sharpness or light by itself, or was still under 45 frames a second. After a minute on a dungeon floor in a visible tab each computer says so once (message `health`) |
| Browser | The family only (Chrome, Edge, Firefox, Safari, other), from the header of the connection |

No names, addresses, chat, heroes or single players, and nothing for sessions without a booking (of test sessions only the crash-free stays below). All values are bounded, and a message with anything out of bounds is refused. If the server is started again within a session, the counts go on under the same id, since they are in the file of the run (`docs/03-system-design.md`, "What outlives a restart"); without that file they begin anew as a second part, and at most four parts are kept; one without a run goes first. The counts stay on the booking until that is deleted, then only in the sums by month; the page lists the latest 200 sessions one by one. When the store is full they go first after the mails. A session is in the report once its booked time is over; counts are taken until a day after that.

An old page open in a player's tab sends no `health` and is not in the technical counts; an old game server ignores the message. No new protocol version. The account service has to be released before the game server: an older one answers 401, and the game server tries again until the new one takes the counts.

## Crash-free stays

Issue #127, for the gates of M4 and M5: more than 99%, over at least 100 stays (`CRASH_FREE_GOAL`). The unit is the owner's answer of 2026-12-26; the four conditions are the default until the owner says otherwise (`ops/QUESTIONS.md`).

**One person's stay in one booked or test session is one stay**, however often they come back. It is crash-free if

1. no uncaught error stopped the game,
2. the picture was not lost for good,
3. the game server did not restart while they were connected, and
4. they were not out for more than 60 seconds for a reason on our side.

| Kind | When | Who says it |
| --- | --- | --- |
| `start` | The page says "The game could not start" | the page |
| `error` | An uncaught error from our own files, and then no picture for 3 seconds in a visible tab (or the page is left before one) | the page |
| `graphics` | The browser took the graphics away and has not given them back after 30 seconds in a visible tab, or the page is left before that | the page |
| `out` | Connection lost for more than 60 seconds, and either the account service answered while the game server did not, or two new connections came to nothing although the server had answered. A network that is gone altogether is not our side | the page |
| `crash` | The game server fell over, or an error closed the session | the game server, when the session is next opened |
| `restart` | The game server was told to stop with somebody connected, such as by a release | likewise |
| `stall` | The game server did nothing for 5 seconds or more. Counted, but by itself it fails no stay | the game server |

- **Exactly once.** Each kind counts once for a person, also crashes, restarts and stalls. A page keeps its failures in its tab (`sessionStorage`) and says all of them again whenever it is let in; the server knows them already by the random id of each, also when they come from a duplicated tab. One stay with several kinds is one failed stay, so the kinds can add up to more than the stays with a failure.
- **How it travels.** From the page over the game's own connection (message `failure`), or, if the game could not start, by `POST /sessions/<code>/failures` on the game server: 2 KB, 3 seconds, 20 at a time, 30 a minute and ten people a session (429 beyond that, without reading), only while that session is open. Over a connection 20 are heard. The words are looked at only if the failure is news, and cut before that, so that nobody can keep the server busy with them. The account service has no public address for it: the counts come to it with "Sessions as played". Whatever goes wrong with a report is silent.
- **What is kept:** the full hour, kind, version, family of browser (not if one player was alone) and how many people it hit; the latest hundred, beside the sums by month. Sums by version go after a year. Test sessions are counted here only and nothing else of them is kept.
- **The error's words** and its places in our files are only in the game server's log, kept 14 days (its copy on the server's disk until the next start): `failure: error, v0.1.33, chrome: ... (main-Bx1.js:1:2345)`. The page and the server both take out links, addresses, tokens, codes, the names of the players and whatever was quoted (`cleanWords`), and cut the rest at 200 characters. A cleaner cannot know everything: a name that is part of another word would stay.
- **On the server's disk** until the booked time is over, in the file of the run: the digest of each player's token with the kinds of failure, who was connected, and the random ids of the failures. That is how the next start knows whom a crash cut off. A session has such a file from its first player on, not only from its first run.
- **The version** is the release's tag (`VERSION`, from `deploy-aws.yml`), or the commit's first seven characters. Stays count for the version of the game server, a page's failure names the page's own.
- **The rate** is rounded down, so 98.96% is not shown as 99%. A session counts once its time is over, the latest failures at once.

What it cannot see: a page that was closed at once and never came back can take its failure with it, as can one that could not start while the session was not open on the server; after a crash the count comes only when somebody opens the session again; somebody who left up to 30 seconds before a crash may be counted as cut off; a tab with a page from before this change says nothing and passes as crash-free. Somebody who tries again in a new tab after a failure is let in as a new person and counts as two stays, one of them failed. Anybody with a session's link could make up failures: for ten people who never got in, and for each player they join as.

## What the team lead sees

Issue #125. Once the booked time of a session is over, its page in the account and in the app says "How far your team got", from the counts above: won or not, deepest floor, bosses beaten, all four at once (only if they tried), quests done, secrets found, time played, players at the same time. Its line under "Past sessions" says "Won", the floor or "No result".

- **What counts.** Floor, bosses, quests and secrets are the most in one run, the time is of all runs together. A quest counts once it is done to the end: all fifty prisoners, all three sealed doors, or one of the four favours of the King's Staff; six at most.
- **"Your best so far"** stands above the past sessions once two of them have a result: the best of each figure, and how many sessions were won. It is worked out on the page from what is kept, and nothing of it is stored.
- **"No result"** where no run was begun, or nothing was counted or kept. A session that did not take place (cancelled, declined, lapsed) says nothing. A figure that an older game server did not count is left out, not shown as 0; quests are also left out if no run had any.
- **The team as a whole** (D17): no names, no awards, nothing by player. If one person played alone it is their result; the privacy texts say so.
- **How long.** It is part of the booking: up to about 90 days, and gone with the account. When the store is full it goes with the other counts of sessions.
- **In the answer** (`GET /account`): `result` on a booking that is over, `null` for none (`resultOf` in `packages/protocol/src/played.ts`). An older page or app ignores it; from an older service it is missing, and a newer page then says nothing.

## How it is kept

- Bookings are removed about 90 days after they are over (and beyond 20 of one account). As long as a booking is there, it is counted when somebody opens the page. Just before it is deleted, by age or with its account, it is counted for good by the same rules into totals by month (`services/account/src/totals.ts`). So nothing is counted twice and a year stays complete.
- The totals are counts and sums (`Totals` in `packages/protocol/src/reports.ts`): no address, company, name, booking number or code. A session to come of a deleted account counts as cancelled.
- A booking carries three small facts for this until it goes: `received` (when, EUR), `returned` (what went back as credits), `returning`.
- Room: ten years at most, under 25 KB together with ordinary use, in the one item that holds the state (390 KB). If that is full, kept mails go first, then how sessions were played, then histories, then the older half of the totals, and only then would anything be refused. A booking that cannot be counted is deleted all the same, with a line in the log.
- Corrections are in the same item, one by one, and are never given up for want of room. Those of months that were given up count no more.
- Settings (time to prepare, other turnover, mail) are in the same item. The page asks for the figures only when somebody opens it.

## § 19 UStG

Three meters: last year against 25,000 EUR, this year against 25,000 EUR (which decides about next year) and this year against 100,000 EUR. The values are in one place, `SMALL_BUSINESS` in `packages/protocol/src/reports.ts`. **They are not verified:** nothing in the repository records them, and the law's text could not be opened when this was built. They are the agent's knowledge of § 19 (1) UStG as in force since 2025-01-01. The page says "check with your tax adviser".

All of the owner's businesses count together, so the owner can add other turnover for this year and last year. Counted is all money received in the calendar year, by the day it arrived and with the corrections, also what was kept after a cancellation; whether that is turnover is for the tax adviser.

## Invoices

The invoices issued in the period, by the date on them, with the CSV for the tax adviser. Cancellation invoices are negative. It lists our own invoices only. Those that Stripe writes (`stripe.md`) are exported in Stripe's dashboard; their money, refunds and disputes are in the sums above, but Stripe's fees are not taken off. Once payments are live only real money is counted; the report says since when (`stripe.md`, "Test data once it is live").

## The monthly mail

Off by default. Once a month is over the timer mails its sums to the operators' addresses, once; if the mail service fails, it is not tried again and the page says so. Switched on in the middle of a month, the first mail is about that month. Payments and corrections entered later for a month that was mailed are only in the panel, and the mail says so. It names nobody.
