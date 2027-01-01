# Accounts and booking

Owner's wish of 2026-12-23: whoever asks for a session needs an account; an operator panel manages trial and play slots and their times; session keys and links reach the team lead through the account and by email, and can be viewed and changed in the account and in the app. Built now with a fake store (D7). Players still need no account (D17).

**Since 2026-12-23 a session is requested, not bought** (D19, "As built: request and confirmation" below). Since 2026-12-27 requests without a host can be confirmed automatically ("As built: automatic confirmation"); the switch for it is on in the live service until the operator unticks it. Where the older "As built" sections speak of booking and buying, that section counts.

## Roles

| Who | Signs in | Can |
| --- | --- | --- |
| Team lead | Email address and a one-time code | Request a trial or a session, pay once confirmed, see the link, ask for a new time or cancel, send invitations, delete the account |
| Operator (the owner) | The same sign-in, for addresses in the server's operator list | Set opening times and how many sessions run at once, confirm or decline requests, mark as paid, see and change every booking, grant or take back credits |
| Player | Nobody | Join by link with a name |

## Rules

- **Group size and host** (M1-27): a play booking has a size (4 to 5, 6 to 7 or 8 to 10 players) that sets its price and the seats the server allows. A host can be added, kick-off or whole session, only in times the operator has marked as hosting times. Prices: `pricing.md`.
- **Trial:** 1 hour, 2 players (D15), as often as somebody asks, also beside another one (owner, 2026-12-24, #86); each needs the operator's confirmation. **Play:** paid after confirmation, 4 hours from the start, 5, 7 or 10 players. The game server enforces both.
- **Opening times** are weekly windows plus closed dates. Times are stored in UTC and shown in the viewer's time zone.
- **Capacity:** sessions that may run at the same time, 1 by default. A play booking holds 4 hours, a trial 1 hour.
- **Request:** pick a free start, at least 15 minutes ahead and at most 90 days. New time or cancel until the start; a paid booking can be moved until 48 hours before it, and what a cancellation brings back goes in steps ("As built: cancelling" below).
- **Link:** released when the booking is confirmed and paid, the same after a new time is confirmed, dead after a cancellation or when the time is over. The team lead's controls open only for the signed-in team lead.
- **Before the start** the link shows when the session begins. **From 10 minutes before the start** (`EARLY_MINUTES`; owner, #157: "people/lead can join 10 min before. those 10min go on me") players, team lead and host can join, in every kind of session, trials included. These minutes are for the lobby and the microphones: the run can start from the booked start on, and the end stays where it is. Everything else counts from the booked start as before: payment, moving, cancelling, refunds, failed sessions, free starts and capacity. The server is woken 25 minutes before the start.
- **Mails:** sign-in code; booking confirmation with link and time; change; cancellation. Sent from the address invitations use.

## Parts

- `services/account`: sign-in, accounts, credits, bookings, opening times. Storage, mail and sign-in sit behind interfaces, so all of it runs and is tested on one computer with a memory store and codes printed to the console.
- Team lead pages: account, bookings and booking form, in `apps/admin` (the same pages become the app in Beta).
- Operator panel: bookings with their mails; opening times, capacity, texts and credits as settings.
- On AWS: Lambda and DynamoDB, sign-in by Cognito email code, a scheduler to wake the server. **Nothing is created before the owner has confirmed the cost.**

## Data

Email address, time zone, credits, bookings (time, kind, state, the date and time of each step, for paid ones whom the invoice goes to), sign-in records; the operator's invoice details and texts; issued invoices; for 30 days up to ten pictures of a session (`pictures.md`), files in a private bucket, their number and time with the booking, and when the thank-you mail went out; for 90 days the mails with the team lead, as text ("Mails kept", below); for 90 days after the last one the mails with whoever writes to `info@wickwardens.com`, as text ("Answering mails to info@", below); for two years at most what the lead wrote about a session ("Feedback and testimonials", below). No player names or addresses (whom the lead has invited is in the lead's own browser, at the latest until the booked time is over or the lead's next page after that: `docs/03-system-design.md`, "Sending again"). Deleting an account removes all of it but the monthly totals of the reports, which name nobody (`reports.md`); nothing of a trial stays (#86). Counts of requests and sign-in codes, under a keyed hash of the address, stay for about a day and are named in the privacy texts. Fingerprints of spent trials kept before that are dropped at the first write; invoices, once there is payment, are kept as the law asks. The website's privacy text and IT section are updated when accounts go live.

## Not now

Real payment and invoices, app store packaging, more than one team lead per account, reminders, calendar files.

## As built: group sizes and host (M1-27)

- **Credits:** one for each thing that can be bought: a session for 4 to 5, 6 to 7 or 8 to 10 players, a host for the kick-off, a host for the whole session (`packages/protocol/src/tariffs.ts`, prices in `pricing.md`). At most 100 of each. A play booking takes one of its size and, with a host, one of that host; cancelling in time gives both back.
- **Seats:** the game server gets the booking's size and lets 5, 7 or 10 players in; the lead's controls count against that number.
- **Host:** chosen when booking and kept when the booking moves; to add or drop one, cancel and book again. Never on a trial.
- **Hosting times:** weekly windows of their own in the operator panel; closed dates shut them too. A kick-off needs its first 20 minutes inside them, a whole session all 4 hours. The session itself still needs the opening times. There is one host: two bookings never have them at once, whatever the capacity. The operator may move a hosted booking outside the hosting times, but not onto another hosted one.
- **Not built:** the host takes a seat if they join by link; the operator sees hosted bookings in the panel but gets no mail about them (`ops/QUESTIONS.md`).

## As built: request and confirmation (D19)

- **States:** `requested`, `awaiting-payment`, `booked` (confirmed and paid, or a confirmed trial), `declined`, `cancelled`, `lapsed`. A request holds its time (and its host) like a booking. A request that is not confirmed and paid by its start lapses and frees the time.
- **Lead:** the button names what is asked for and what it costs ("Request a free trial: 0 EUR"). Only the lead changes between trial and play session, never the page (#86). The operator gets a mail about it; the lead gets one when it is confirmed or declined. Cancel at any time before the start; what a paid session brings back depends on when ("As built: cancelling").
- **Confirm:** credits of the asked size and host pay what they can; if nothing is left to pay, or for a trial, the booking is `booked` and the link is mailed. Else it awaits payment.
- **Payment:** through Stripe once it is switched on (`stripe.md`; in its test mode or, once the owner has said so, its live mode). Until then there is no provider and no real payment before Beta (D7): the lead is told that payment details follow from the organiser, and the operator has "Mark as paid", which asks for the day the money arrived (`reports.md`). On one computer there is a fake "Pay now".
- **Changes:** a new time (lead) puts the booking back to `requested`: it has to be confirmed again, what was paid stays with it, and the link does not work meanwhile. Another size or host: cancel and request anew. There is no upgrade. A move by the operator keeps the state.
- **About to lapse:** the timer that wakes the game server also mails the lead and the operator once when a request is still not confirmed or not paid: 24 hours before the start, or for one made later than that after an hour, or halfway to the start if that is sooner. A new time or the confirmation starts this anew. It needs no new service.
- **Limits:** trials included, 3 requests not yet confirmed and paid per account at a time; 10 requests and new times a day per account, 100 in all.
- **Credits:** one per product (three sizes, two kinds of host). They come back from a declined or lapsed booking that held them, or one cancelled for a credit or by us, or the operator grants them. They are not sold on their own.

## As built: automatic confirmation (owner, 2026-12-27)

The owner's word: `docs/decisions.md`, 2026-12-27. The switch is in the panel (wheel, "Automatic confirmation"). What the operator has set always counts. Until they have set it, it is **on in the live service** (`autoConfirm` in `lambda.ts`; the owner: "push switched on") and off everywhere else, tests and the dev server included. While it is off nothing is different.

- **What:** a trial or a paid session **without a host** is confirmed in the same step in which it is requested, by the same code as the operator's "Confirm" (`Bookings.confirmIn`). Opening times and capacity are checked there too, so two requests at once cannot both get the last place, and nothing is ever confirmed by half. A new time that the lead asks for is a request again and goes the same way.
- **What still waits for the operator:** a request with a host; a trial while the same account has another one that is requested or confirmed and not over; a session with something to pay for which no invoice can go out by itself (payments not through Stripe, invoice details missing, an invoice of our own still open, a payment that needs a look, or Stripe does not answer within 4 seconds); and what is over the limits below. The operator's mail says why, but for a host; without Stripe it says that payments do not go through Stripe yet. What waited when the switch was turned on still waits.
- **Mails:** the lead gets the mail they would get after a confirmation by hand, not "Request received" before it. The guides go with the mail that brings the link. The operator gets "a session was confirmed automatically" for each. The history says "It was confirmed automatically".
- **If Stripe breaks off just after the confirmation:** as after one by hand, the timer goes on, and the lead gets the mail once there is a page to pay on.
- **Deadline** (`payUntil`), only for what was confirmed automatically and is not paid: 5 days after the confirmation, or 24 hours before the start if that is sooner. If that would leave less than an hour (a start less than 25 hours away), the start is the limit, as for all others. Mail, account page and app say it, and the invoice at Stripe is due then.
- **Reminder:** the one about lapsing, a day before the deadline; if there is less time, after an hour or halfway.
- **Limits within 24 hours** (`limits.ts`), beyond which a request waits for the operator: 1 trial confirmed automatically for one account and 3 over all accounts, because each starts the paid game server (a new time for one that is confirmed does not count); 3 invoices made automatically for one account, because each stays on record. Within 30 days: from 2 paid sessions of one account on that were confirmed automatically and ended unpaid (withdrawn by the lead, lapsed while it was to be paid, or gone with the account; not one that lapsed while it waited for the operator), its next one waits, or a time could be held by asking for it again and again. Only the times of the newest 2 are kept, under a keyed hash of the address, for 30 days, or for a day once the account is deleted, as the privacy text says. A session that a 100% discount covers waits while the account has 2 such sessions confirmed and still to come. The limits for all requests are looked at before Stripe is asked anything.
- **Release:** never on what we have stored alone, because Stripe's word of a payment may be late or lost. 10 minutes after the deadline the invoice is voided at Stripe. If it was paid, Stripe refuses that and the session is booked; once it is void nobody can pay it, and the session is released. While Stripe does not answer the session is kept and Stripe is asked again at every turn of the timer; at its start it lapses in any case. The state is `lapsed`, credits that were used come back, lead and operator get a mail. Money that Stripe tells of only after that is a credit, as after every lapse (`stripe.md`).
- **The deadline begins anew** when the operator moves the session (with a new invoice that says so), and when there was no page to pay on when it was over: nobody loses a session that they could not pay. **A new time by the lead does not:** the earlier of the old deadline and what the new start allows counts, or a time could be held unpaid for ever. With less than an hour of it left the new time waits for the operator.
- **Turned off again:** what is confirmed stays confirmed, and keeps its deadline.
- **Warning:** beside the switch while Stripe is in test mode, because its made-up cards pay. It is not a block, and gone once payments are live.
- **Calls:** `automatic` in `GET /operator/opening`; `PUT /operator/automatic {on}`.

## As built: invoices and texts (2026-12-23)

This is our own invoicing. Once Stripe is switched on it makes no new invoices (`stripe.md`); those issued stay.

- **Who and what.** A request for play carries whom the invoice goes to (company, address, optionally VAT ID and purchase order number); the account page prefills it from the last request. The operator may correct it before issuing. The issuer's details (name, address, tax number or VAT ID, bank details, payment term, reply-to, § 19 switch) are entered in the panel and kept in the database only. § 19 UStG (no VAT) is the default and what applies (owner, 2026-12-24); with the switch off 19% would be taken to be included in the price.
- **Flow.** For a confirmed paid session: preview (PDF and mail, number "DRAFT", nothing kept), then "Send invoice". Numbers are `CC-<year>-<sequence>`, one sequence, taken only when the document is stored with it. A sent document is never changed; "Send again" mails the same bytes. A booking has at most one invoice that is not cancelled. When it is cancelled, lapses or moves to another day the panel asks for a cancellation invoice (Storno), which has its own number and takes the lines back.
- **E-invoice.** ZUGFeRD / Factur-X, profile EN 16931: a PDF/A-3b with the CII XML inside (`services/account/src/invoice/`). § 19 is tax category E with the reason; a cancellation is type 384 referring to the invoice. Checked by our tests (content and sums) and `xmllint` (well-formed) only; `tools/invoice/validate.sh` runs the schema, EN 16931 and PDF/A-3 checks once somebody gives it the Mustang validator.
- **Texts.** Every mail, the invoice's introduction, payment note and footer, and the invitation have a default and can be changed in the panel, with named placeholders, required ones enforced, preview and reset. The invitation is sent by the game server's mail program: it takes the operator's words at its next start from a file it cannot write, keeps the sender, the link and the closing lines its own, and accepts no address in the text.
- **Data.** Billing details are kept with the booking. Issued invoices (all that is printed on them, and the address they went to) are kept apart and outlive a deleted account, as tax law asks.

## Order

1. `services/account` with tests (M1-22).
2. Team lead pages and mails, locally (M1-23).
3. Operator panel (M1-24).
4. AWS, after the cost is confirmed (M1-25).

## As built: the service (M1-22, `services/account`)

- **Sign-in:** 6 digits, 10 minutes, 5 tries, then a token for 30 days. A code belongs to the page that asked for it (a ticket), so codes that others ask for neither replace it nor use up its tries. Tries: 30 an hour from one place. A place is an IPv4 address or an IPv6 /56.
- **How many codes:** at most 200 mails a day, in three parts, so that whoever asks for many keeps few others out:

  | Asked for by | For one address | From one place | In all, a day |
  | --- | --- | --- | --- |
  | A browser that has not signed in with the address before | 5 an hour, 10 a day; from one place 1 a minute, 3 an hour, 5 a day | 10 an hour, 15 a day; 3 a day once 65 of the day's codes are gone | 130 |
  | A browser that has (within 180 days) | 1 a minute, 5 an hour, 10 a day | 15 a day | 50 |

  The other 20 are for the operators' addresses: from a known browser first of all, from another one when the 130 are gone. Known browsers go on with the 130 when the 50 are gone.

  The browser keeps a signed proof for each address (`cc.account.known`, without the address); it only chooses the row, it signs nobody in, and says nothing about whether there is an account. The mail that uses up an address's first row also has a long code (16 letters and digits, once, for a day) that works on any page (`signin_last` in the texts), so an address can never be locked out by asking.
- **Times:** starts are on quarter hours. The whole booked time must lie in opening windows (windows that touch count as one, also over midnight) and touch no closed date, both in UTC. Nothing is open until the operator sets windows; `npm run dev` opens every day around the clock.
- **Operator:** may move a booking outside opening times and notice, but not beyond capacity and not after its start, and may cancel one while it runs. The lead gets the same mails. Lowering capacity or changing opening times leaves bookings as they are.
- **Credits:** at most 100 of each product by purchase or grant, 10 in one purchase.
- **Mails** are plain text. Times are in the time zone of whoever reads them, as their browser last told the account page (`GET /account?zone=`), with its name: "Tue, 5 January 2027, 10:00 CET (Europe/Berlin)". The operator's mails use the operator's zone, else the lead's; without any it is UTC.
- **Their order** (#143, owner), in every mail to a customer: a greeting, why it comes and what it is, the content, what to do next (or that there is nothing to do), thanks, "Wickwardens team". Short and plain; "we" are Wickwardens, never "the organiser". A line that the program adds goes before the thanks (`withParagraph`). The draft behind "Mail the link" is the lead's own and has no signature of ours. The sentences on prices, cancelling, refunds and privacy change only after the lawyer has seen them.
- **The team lead's own link** (`account.html?session=<id>`, no key in it, sign-in needed) is in every mail about a booking that is confirmed and still to come, also while it is not paid (`{lead_note}`), apart from the players' link and named as not for them. Edited templates get it added. A mail that cannot bring both links yet says when each comes by mail and where the account page has it: the players' link once the session is booked, the way to the controls ("Open the session") from 10 minutes before the start until the end. The page keeps the address through the sign-in and, before the start, says when the controls open.
- **Link:** `GET /link/<code>` says when the session can be joined (`opens`), begins and ends, or in its 404 why it does not open: unknown (`not-found`), a request or a new time not confirmed or paid yet (`link-waiting`), `link-cancelled`, `link-over`.

## As built: team lead pages and the link (M1-23)

- **Page:** `apps/admin/account.html` (port 5174 in development), in the look of the controls: sign-in by mailed code, fake credits, booking by day and free start in the viewer's time zone, change (the booking's own time does not block it), cancel and delete with a second tap, copy the link. While a session can be joined, `?session=<booking id>` shows its controls; `?code=<code of the link>` finds that booking first, which is where "Open the controls" on a phone leads. "Mail the link" opens a mail of the lead's own with link and time, for the days before the session. A build for a public site leaves the page out unless `VITE_ACCOUNT_URL` is set.
- **Link:** the game asks `GET /sessions/<code>` on the game server. The server asks the account service (`GET /session/<code>`, header `X-Server-Key`) and, from 10 minutes before the booked start, makes the session with the booking's plan (trial: 2 players; play: the seats of its size) and admin key, and for a booking with a host the key of the host's own link (`village.md`), which only the operator sees. It ends at the end of the booked time, however late the run was started. Before that the page says when it begins and opens by itself. While the game server does not answer (it is stopped until 25 minutes before the start), a game built with `VITE_ACCOUNT_URL` asks `GET /link/<code>` instead, at most every 5 minutes, shows the same screen, and says why if the link is dead (also when the game server knows no such session); the game server is still asked every 30 s (10 s once it can be joined).
- **Joined early (#157):** the account service names two times, `opens` and `start`; the game server opens at the first and holds the run until the second (`Session.holdUntil`). Until then "Start the run" shows from when on it works and cannot be tapped, the server ignores it from any page, and the players read "You are early: the session begins at 10:00." The start opens the button by itself. The run's time is counted from its start and never goes beyond the booked end. The lead's page has the controls (`adminKey`) and `early: true`: change and cancel stay as they are until the booked start. A session that is cancelled or moved while the first are in it closes within half a minute, and never says that it is over: the link gives the players the reason (cancelled, not confirmed yet, or the new time), and the lead's controls say that it was moved or closed. One that is confirmed, paid or moved less than 25 minutes before its start wakes the server at once instead of waiting for the timer; the server then has 9 minutes to answer before the operator gets an alert. What a team plays with before the start (practice, players there) is told from then on, and no judgement of a failed session counts those minutes.
- **Ending:** "End session" says first that it ends the booking for everybody and how much time is left, and waits for "End my booking"; afterwards "Open it again" is offered while there is time.
- **Controls:** the admin key goes only to the game server and to the signed-in team lead while the session runs.
- **Cancelled while it runs** (operator, or account deleted): the game server asks every 30 s and ends the session. If the service does not answer, the session goes on.
- **A booked session is kept** for all of its time, also with nobody in it. Ended by the lead, it can be opened again while its time runs; a restarted game server makes it anew, with the run at the start of the floor and the mutes, removals and the switch of the shared link from before (`docs/03-system-design.md`, "What outlives a restart").
- **Run locally:** `npm run dev:account`; the codes are in the console. Browser test: `npm run e2e:account`.

## As built: the operator panel (M1-24, table and mails #85)

- **Page:** `apps/admin/operator.html`, beside the account page and signed in with the same mailed code; the account page links to it for an operator. Built for a public site only together with the account page.
- **Access:** the service answers the operator calls only for a signed-in address in `OPERATOR_EMAILS` (403 otherwise, 401 signed out). The page itself is a static file that holds no data.
- **Made for a desktop** (owner, 2026-12-24): the whole width, dense lines, bar and column heads that stay, search ("/" goes there) and order by column. It fits a window from 1280 pixels on; below that each line is a card, down to a phone.
- **Bookings:** one table in three parts. Future: what is asked for, awaits payment or is confirmed. Ongoing: confirmed and begun. Archived, folded: the rest, the last on top. One line for each session: day, time, contact, company, kind and size, host, state, payment, invoice, link, mails, and all that can be done with it: confirm, decline, invoice, mark as paid, move until the start (also outside opening times), cancel until the end, pictures, credits. What cannot be taken back wants a second tap. Under the line open its invoices, the form for a new time, and the mails sent and received.
- **Reports** have a page of their own: `reports.md` (#96).
- **Settings** are behind the wheel: opening and hosting times, closed dates, capacity, credits, texts, invoice details, and all invoices, also those of deleted accounts.
- **Credits:** grant or take back by address, taking back with a second tap; the answer says what the account has then.
- **Opening times:** weekly windows shown in the operator's time zone at today's offset (where clocks change, they show an hour later or earlier; stored UTC does not move); windows that touch come back as one. Closed dates are days in UTC, and the panel says when such a day begins and ends locally. One save for windows, dates and capacity; the last save wins.
- **Run locally:** `npm run dev:account`, then http://localhost:5174/operator.html as `operator@example.test`. Browser test: `npm run e2e:operator`.

## As built: the overview

The owner asked on 2026-12-27 for an entry in the panel, for the phone, that tells what is happening on the server and sums up all tables.

- **Page:** `apps/admin/overview.html`, first in the bar of the operator panel ("Overview"), with "Full panel" as the way back. It has its own address to bookmark or put on the home screen, and opens in the browser, so it shares the panel's sign-in. Same access as the panel. Made for 390 pixels; two columns on a wide screen.
- **Read-only:** it has no action that changes data, apart from signing in and out. Loading the bookings lets requests lapse that are due to, as opening the panel does. What is to be done leads to the panel: each card opens its table there (`operator.html#future`, `#archived` and so on).
- **Now:** trouble ("Something is wrong", as in the panel); whether the game server is awake; the sessions whose time is on, with the players connected and whether they play; the next confirmed session.
- **Tables:** future, ongoing, archived, sessions that need a decision, money to pay back, payments through Stripe (newest two months), what the test time left, our own invoices, reports (this month and this year). A part with nothing in it is left out, as in the panel.
- **Where it comes from:** `GET /operator/now` (`services/account/src/now.ts`) asks the game server's public `/health` once, for 2.5 seconds at most (a second time if there is no answer while a booked session is on), with a ticket of the kind `look`. Only for that ticket does `/health` name the open sessions with phase and players; their codes stay in the account service. The rest are the panel's own calls.
- **It never wakes the game server.** The start function is not called: it starts a stopped machine, so it cannot be asked for the state alone. No answer therefore means "Asleep" (most likely off) while no session needs the server; "Starting" in the 25 minutes before a booked session, unless the timer has already found the server missing, and in the first 15 minutes of a test session; "Does not answer" in red while a booked session is on. Later in a test session it says that the server does not answer and may have gone to sleep for want of players. The look does not count as use, so the server goes to sleep as before.
- **Age:** loaded on opening, every minute while the page is visible, when it is looked at again, and by "Refresh". The bar at the bottom says from when the figures are, in gold from 3 minutes on. Stripe's figures are as old as the last question to Stripe, which the card names.
- **Not shown:** load, memory and costs of the machine. They would need new AWS permissions.
- **A game server from before it** names no sessions: then the page says that who is in them is not known.
- **Browser test:** `e2e/overview.spec.ts`, part of `npm run e2e:operator`.

## As built: test sessions (#106)

- **What:** "New test session" in the bar of the operator panel makes a session on the live game server that runs from that moment: 4 hours, 10 seats, voice, chat and controls as in a booked one, no host and no pictures. Its two links stand above the table, in a section that is there only while there is one and is folded after a reload.
- **Links:** the players' link is the usual one, one for all; whoever has it can join. The team lead's is `account.html?session=<id>` and holds no key: the page gets the key of the controls from the service, for a signed-in operator only.
- **Who:** only the operator's sign-in (`POST /operator/tests`, 403 for others). At most 3 at a time and 20 in a day, so that also a stolen sign-in has a limit.
- **No booking:** kept apart from the bookings (`services/account/src/testSessions.ts`), so table, reports, totals, mails, invoices, credits, trials, free starts and capacity know nothing of it. The counts of how it was played are refused by the service and dropped. Kept are an id, the code and the start, nothing about a person. The service sends no mail; the controls can send invitations, as for any session, if the operator does so.
- **Load:** it runs beside booked sessions on the same machine, and nothing stops the operator from making one while customers play.
- **End:** by itself after 4 hours, or with "End it"; the game server notices within 30 s. The timer then removes the record.
- **The server:** making one calls the start function, and the timer does so again for 15 minutes, in case the server was just stopping. After that it is left alone: it stops after 30 minutes without players as always, and unlike for a booked session nothing starts it again. The test is then lost, and a new one is made.

## As built: the history of a booking (#98)

- **Account page:** each part is a screen with an address of its own (`#booking/<id>`, `#past`, `#pictures/<id>`, `#request`, `#account`), so that the browser's way back works. The first one has the requests and sessions that are still to come: the next one in full, with what became of it, what happens next, and the link with "Copy link" and "Mail the link" once it is confirmed and paid; the others in a line each. "All about this booking" has the history, pictures, change and cancel. What has just been asked for opens there at once. Those that are over or fell through are behind "Past sessions", with how far the team got and the best so far (#125, `reports.md`, "What the team lead sees"). Nothing here controls a running session; "Open the session" leads to that, on a page of its own (`?session=<id>`), which in turn has nothing of the booking.
- **Panel:** the state in a line opens the same history, in the operator's words and time zone.
- **Steps:** requested, new time (asked for by the lead, or moved by us), confirmed (with what was left to pay, or paid by credit), paid, declined, cancelled (by whom), lapsed, failed through our fault (#129). Each keeps its time, the start of the session it was about, and amounts; never text that somebody typed. A request lapses at its start, so that is the time shown, whenever the service noticed.
- **Bookings from before** show what is certain, with "Time not recorded" where nobody knows. The time of the request is known if the booking was neither moved nor confirmed since.
- **Limits:** the request and the newest 29 steps (`MAX_HISTORY`). They are part of the booking, so they go with it and with the account. If the database has no room, histories are dropped before a booking is refused: first the mails go, then the histories of what is over, then the others.

## As built: cancelling (#115, before it #100)

The owner's rule and the approved words: `docs/decisions.md`, 2026-12-26. The words are in `apps/site/index.html` and `apps/admin/account.html`; a test holds both to the approved text. The numbers are in `packages/protocol/src/cancelling.ts`.

| When a paid session is cancelled | What comes back |
| --- | --- |
| Within 14 days after the first confirmation, and at least 48 hours before the start | Everything, as money or as credit |
| Later, and at least 48 hours before the start | 80% as money, or 100% as credit |
| Less than 48, at least 24 hours before the start | 100% as credit |
| Less than 24 hours before the start | Nothing |

- **Counting:** exact hours, also when the clocks change; exactly 48 or 24 hours before still counts as in time. The 14 days run from the first confirmation; the 14th day counts whole, by the calendar in Germany. A new time does not start them again. The host's fee is included.
- **Always free, until the start:** a request that is not yet confirmed or not fully paid (credits used for it come back), and a trial.
- **Paid with a credit:** that part comes back as a credit, never as money. The percentage counts for the part paid with money.
- **New time:** a paid session can be moved until 48 hours before its start. Until the new time is confirmed only the 14 days (and what we promised) count, however near the start is, so cancelling gives everything or 80%; page, app and mail say that first, and apart from it what counts once it is confirmed. If the request lapses, everything comes back.
- **Ours:** if we cancel or decline, or a request lapses, everything comes back, however late. It comes as a credit at once; the booking then offers "Take the money instead" while that credit is unused (`POST /bookings/<id>/money`). As soon as credits are spent or taken back, no more offers stay open than there are such credits left (`closeOffers`), so a credit from another booking never stands in for a spent one; a credit without an offer is spent first, whatever was paid for it, a gift too; only then one with an offer, and of the same price the oldest offer closes. If only the host's credit is left, that one can still be had as money. If we move a paid session, everything comes back for 48 hours from our move, at most until the new start; a promise already made is never shortened, also not when the lead then asks for another time. The date is in the mail, the line of the booking and the history.
- **What was requested before** keeps its conditions, also after a new time. Each booking carries them as numbers: `freeHours` 24 with `moneyBack` (days, hours, percent) now; `freeHours` 48 alone for #100 (credit until 48 hours before, then nothing); neither for older ones (credit until the start).
- **The service decides** (`services/account/src/conditions.ts`). A request says which conditions its page showed; a page left open from before is refused ("reload"). Cancelling names what the lead was told: `?credit=money`, `part`, `back` (credit) or `none`. If less would come back than that, it is refused and nothing is cancelled. Pages and apps from before still get the credit.
- **Money** (`services/account/src/refunds.ts`): the program sends none. Choosing it makes a record with amount, address, invoice and the day it is due (14 days after the cancellation). The panel shows it on top under "Money to pay back", overdue ones marked. What was paid through Stripe goes from there by itself once Stripe reports that much as sent back, and returns if that refund fails; what was paid otherwise has "Mark as sent", which also enters the correction in the reports. The record outlives booking and account until it is done.
- **Never both:** with money no credit is given, and taking the money removes the credit. If money went back beside a credit, the panel warns.
- **Where it is said:** the steps beside the request button, with the dates for the chosen start; in the line of the booking what counts now, the later steps in a closed "Read more"; at the second tap of each choice what comes back; in the history; in the mails, which name the step that counts for that booking. The account page names amounts, the app only percentages (D16).
- **What we keep:** the panel shows "Cancelled late" and "Paid, kept" for a session that brought nothing back. The 20% are in the reports under "Kept after cancellation". For our own invoices the panel asks for a cancellation invoice as before; the 20% have no document of their own.
- **Deleting the account** gives up what is paid for sessions to come; the page says to cancel first. Money already due stays due, and the address is kept until it is sent.

## As built: a session that failed through our fault (#129)

Everything that was paid comes back once, by itself, if the failure is certain. In doubt nothing happens by itself and the operator is asked. Code: `services/account/src/faults.ts` (the rules, without store or mail) and `Bookings.watchServer`.

- **Failed, for certain:** all of these. The game server was away for 30 minutes of the booked time in all (`FAILED_MINUTES`); a page with the session's link asked for it while it was away; play had not stopped before; the team did not win; the game server has not told that the lead ended the session, and if it told of any play, it has told that the lead did not; no money has gone back and none is disputed; the operator gave this lead no credit since the start, nor entered any money as paid back. A session that could not be opened at all because the server was away is the same case.
- **How that is known:** only from what the account service has seen itself. Its timer asks the game server every 5 minutes, from 20 minutes before the start, and once more after the end if it did not answer last. Time counts as away for certain only between two looks that both found nobody; next to an answered look it only "may have been". So the count is up to 10 minutes low for each outage; nor does it see that players could not reach a server that we could.
- **Only if what we saw is clean:** nothing comes back by itself, however long the outage, if there were more than 11 minutes between two looks (our timer was off), or the game server was there while it did not answer: it called us, whatever for, and the next look was still silent, or it tells of more minutes played than there was time for beside the outage. If it calls and then answers, it has come back, which is fine. What it says after the end does not count. If it cannot have been away for 30 minutes even at the most, neither matters and nobody is asked.
- **A page asked for the session:** it asks the account service only when the game server does not open the link. Anybody with the link can do that, and a tab that was left open does it with nobody before it, so it is never enough alone. Whether play had stopped is judged where an outage begins: there had been play, and neither its minutes nor its runs had grown for more than 20 minutes (`IDLE_MS`), not counting time in which the server may have been away. A team that waits in the lobby has not stopped. If less than 30 minutes are left without outages after play, the operator is asked.
- **When:** 30 minutes after the end of the booked time, so that the game server can still say how it went. Each session is judged once (`judged`).
- **What then:** state `failed`, credit and the offer of money as when we cancel ("Ours", above), the invoice's cancellation, the history, and a mail. A trial has nothing to give back: its mail invites to another one. In the reports it is "Failed through our fault, given back", not among the sessions that took place; how it was played still counts for the crash-free rate.
- **In the terms** (owner, 2026-12-27: name the 30 minutes): website and account page say when everything comes back without asking, that we go by our own checks, and that unclear cases are decided by hand, with all other rights untouched; the team lead's guide says it short and points to them. That we give everything back for a session we "cannot run" stands as before. Tests hold the number to `FAILED_MINUTES`.
- **"Look at this"** in the operator panel, above the table, with the reasons (`DOUBTS` in `packages/protocol/src/failed.ts`): it may have been 30 minutes, or nobody looked; our looks had a gap, or the game server was there without an answer; it was 30 minutes, but no page asked for the session, play had stopped, the lead ended it, the game server did not tell whether the lead had, or something was given back already; a page asked for the session and it never opened; the game failed for at least half of the people, which is only what their pages say. "Give it back" does all of the above, "Nothing comes back" ends the note; each wants a second tap. `POST /operator/failed`.
- **Nothing, and no note:** nobody came and the server was there; the lead ended it; the team won; it was cancelled.
- **Never twice:** only a booked session can fail, and failing changes its state in the same transaction that gives the credit; a cancelled one is not judged, and a failed one cannot be cancelled. If money has gone back or is disputed, the panel offers no button and the service refuses. What the operator gave by hand since the start is looked up anew each time: the note says so, and the service refuses ("given") unless the panel had shown the latest of it.
- **The mail:** that it has to go out is written with the credit (`toTell`), also for a request that lapsed. If the function is cut off before it is sent, the timer sends it; if the mail service refuses it, up to 5 tries. Cut off just after sending, the lead gets it twice; the credit never.
- **Kept with the booking:** the looks (a few numbers), whether a page asked for the session, whether it opened, was won or ended by the lead, and the last report of play (minutes, runs, when they last grew). A new time deletes them.
- **From when on:** every session that ended after the timer first watched (`watchedSince`), however long the timer was off since. One that is running at the release may show up as not clear.

## As built: discounts by address (owner, 2026-12-27)

The rules are in `pricing.md`, "Discounts".

- **Data:** `discounts` in the one item (`Discount` in `database.ts`); a booking has its reduced `prices` and `discount: {percent, normal}`. Nothing new on AWS: no table, no permission.
- **Calls:** `GET /operator/discounts`; `PUT /operator/discounts {email, percent, until?}` enters or changes, `{email, remove: true}` removes. The address is never in the path, so in no access log. `GET /account` has `discount` while one is valid; a booking has `discount: {percent, normal, price}` for what no credit paid.
- **Shown:** the request form, the booking, the mails about price and payment, the operator's mails and table, the invoice. The app shows no prices and is unchanged.

## As built: feedback and testimonials (owner, 2026-12-28)

The team lead is asked how it was. Nobody buys a testimonial: a thank-you follows one, and is not announced.

- **Asked:** in the thank-you mail that a person sends (`pictures.md`), and in no other mail. It links to `account.html#feedback`; the sign-in leads on to it. The account page has a quiet line, "How was it?", for every lead whose session was played, which is also the way back. Whoever has written once can write again after the session is forgotten (90 days), up to the 5.
- **The form:** feedback (2,000 characters, for us alone), testimonial (1,000), name, role and company as they want them shown (80 each), and an unticked box that allows publishing. One of the two texts is enough. Name and consent are kept only with a testimonial.
- **The thank-you:** only after a testimonial was sent, whatever it says and whether or not it may be published, the page thanks and asks which address should get 20% off for six months (`GIFT_PERCENT`, `GIFT_MONTHS`), the lead's own by default. It waits on the first screen until an address is chosen; skipping is fine. Once for each account. Feedback alone gets a plain thank you.
- **Never told before:** not by the mail, the form, the privacy texts, a refusal or `GET /account`; tests hold the texts to that. Whoever adds words for leads keeps it so. (The repository is public, and these notes are in it.)
- **Nothing leaks:** the answer to choosing an address is the same whatever that address has. We never write to the address (owner, 2026-12-28): the lead gets one mail that confirms address, percentage and last day, worded so that it can be forwarded as it is, with the way to use it and the link to the privacy text, and nothing of the testimonial. If that mail may not have gone out, the page says so and the panel shows whom to tell, until the operator taps "They know now"; only for that time, and no longer than the discount itself is kept, does the service keep who gave the discount to whom.
- **Operator panel**, settings: each entry, whether it may be published, whether it was written before the account page had told of the discount (the first one) or after (any later one; `knew`), and that a published one has to say that its author got a discount. For one that is published the operator saves a copy of the entry, the proof of the permission, for as long as it is published. An entry can be deleted. Nothing is published by itself.
- **Kept:** in the one table item (`feedback` in `database.ts`), two years or until the account goes, at most 5 for an account and 200,000 characters in all; then a new one is refused. A discount given to another address outlives the giver's account. After deleting the account, a new one with a newly played session can get the thank-you again. Nothing new on AWS: no table, no permission, no cost.
- **Calls:** `POST /feedback`, `POST /gift`, `GET` and `POST /operator/feedback` (`api.ts`). Code: `services/account/src/feedback.ts`, `apps/admin/src/account/feedback.ts`, `apps/admin/src/operator/feedback.ts`.
- **The app** shows none of it (D16).

## As built: how-to guides (#112)

- **Four PDFs** for team lead, players, host and operator, A5: readable on a phone, two pages on a printed A4. Source: `tools/guides/<id>.html` with `look.css`; pictures of the running pages with made-up people from `tools/guides/shots.ts`; `npm run guides` prints them into `services/account/guides`, which is in the repository and goes into the function's zip (`infra/aws/build_account.sh`). A test fails if a source has changed and the PDFs have not.
- **Mails:** the guides for team lead and players go with "Request received", "Confirmed, nothing to pay" and "Paid: the link", with a line under the text that says so. Not with the mail about paying, where files would look like the invoice, nor with any other. No mail to a team lead ever carries the other two.
- **Host:** the owner sends the host's guide and link by hand. The service knows no address of a host.
- **If it fails:** a mail that is refused with its guides, or not answered within 3.5 seconds, goes once more without them. In the second case somebody may get it twice. The panel keeps the one that went last. A guide that cannot be read is left out and logged.
- **Size:** about 0.7 MB each, 2 MB for the mail with both. SES takes 40 MB, many mailboxes 10. The right to send mails with files (`ses:SendRawEmail`) is there since the invoices.
- **Operator panel:** all four behind the wheel, "How-to guides" (`GET /operator/guides/<id>`, operators only).
- **Rules for the texts:** nothing for team lead or players names a price, a way to pay, the host's link or the operator (D16); no addresses. What stands on a button is marked `<b class="ui">` and tested against the pages; the numbers of the cancellation steps (`data-fact`) against the code. Whoever changes a page changes its guide.

## As built: mails kept (#85)

- **Sent:** every mail to a team lead about a booking is kept with it: when, subject, text, names of the files, and whether it went out. Not kept: sign-in codes, mails to the operator, the files themselves. Mails from before are not there, and the panel says so.
- **Received:** once the owner has run `infra/aws/setup_replies.py`. Mails to a team lead then ask for answers at an address of the booking, `r-<20 characters>@reply.wickwardens.com`; the characters are a keyed hash, so nobody can work out that of another booking. SES puts what arrives into a private bucket, and the timer of the account service looks there every five minutes. A mail belongs to the booking whose address it was sent to; else to the likeliest booking of its sender, which the panel names as a guess; else to none, and then it is only handed on.
- **Handed on:** each one goes to "Replies to mails go to" of the invoice details, or to the operators, with the original attached (not if SES found a virus). The operator answers from their own mailbox; those answers are not in the panel. A mail that could not be handed on is tried five times. What SES takes for spam, and what has no usable sender, is not handed on but held back (`held/`, 14 days), unless it is about a booking.
- **The public address** `info@wickwardens.com` (owner, 2027-01-01) takes the same way through a folder of its own, once the owner has run `setup_replies.py --contact`. Answers to our mails are looked at first. Whoever writes is usually a stranger. The mail is handed on, and kept in the panel under "Mails" (next part); one from a team lead's address is also shown with their likeliest booking, as a guess.
- **No circles:** a stranger's mail from one of our own addresses, or an automatic answer, is deleted. "Replies to mails go to" takes no address of the website's own name. Copies ask programs not to answer them (`Auto-Submitted`, `X-Auto-Response-Suppress`), so that whoever wrote gets no out-of-office notice of the operator's.
- **Who wrote:** the copy names the sender, and an answer goes to them. It warns if DMARC says no, and for a sender known by the address alone if neither DMARC nor an SPF or DKIM pass for that very domain vouches for them.
- **The mail about a discount** asks for answers at `answers@reply.wickwardens.com`, no longer at the operator's own mailbox. Everything to that name arrives here.
- **A stranger's text:** kept and shown as text only. Of HTML only the words are taken; nothing is loaded, run or made a link; characters that hide or turn round text are removed. Limits: 6 MB for a mail, 20,000 characters of text, in a day 30 mails from one account, 60 from all accounts without a confirmed booking, 20 from strangers, and 40 from strangers at the public address. What is over is held back (`held/`, 14 days) and the operator is told once a day. A booking found by the sender's address alone is marked as a guess, in the panel and in the copy.
- **How long:** 90 days (chosen by the agent, for the owner to confirm), at most 40 for a booking and 600 in all, and never longer than booking and account. Originals go once they are handed on, after 14 days at the latest. When the database runs short of room, the older half of the mails goes first, so that bookings are never refused because of them.
- **The script has run** (owner, 2026-12-24). Without it answers go to the operator's mailbox only, and the panel says that receiving is not set up. `--off` goes back to that; answers to earlier mails still arrive.

## As built: answering mails to info@ (#173)

The operator panel has a part "Mails" (`operator.html#mails`, `apps/admin/src/operator/talks.ts`), and its button and the overview say how many wait. In the service it is `services/account/src/talks.ts`.

- **What is in it:** every mail to `info@wickwardens.com` that is handed on, by conversation, the newest first: sender, time, subject, text, names of files. Not in it: what is held back as spam or over the day's limit, and answers to our booking mails, which stay with their booking. The full copy still goes to the operator's own mailbox (owner, 2027-01-01) with the original attached, and now says where to answer. Files can be opened only there.
- **A conversation** is put together by the Message-IDs that a mail names, of theirs and of ours; else by the same sender and the same subject without "Re:" and the like, unless the checks speak against the sender. A mail from another address than the first one's says so.
- **Unanswered** is a conversation with a mail after which no answer went out. "No answer needed" ends that too. An automatic answer (out of office) does not make one wait, and is marked. What a program sends of its own accord (`auto-generated`), such as a notice or "we have received your mail", does.
- **Came back:** if SES reports that an answer was not delivered, the answer is marked, the conversation waits again, and the operator gets a mail. Only a report from `amazonses.com` or below it counts, with a passing check for that very domain; any other could be a stranger's and is deleted. The operator's mail has the status code only; what the other server said stands in the panel, as text. The answer is found by the Message-ID; if the report or the answer has none, as the last answer to that address within 7 days.
- **An answer** is text. It goes out as `Wickwardens <info@wickwardens.com>` to the sender of the mail it answers, never to another address that the mail names, with up to 5,000 characters of that mail quoted below. No address of an operator is in it: one in the typed text is refused, one in the quoted text or the subject is left out. An answer to it comes back to `info@` and so into the same conversation.
- **Once:** the page gives each answer an id, and the same id again sends nothing. It is written down before it goes out. Refused by the mail service: it is taken back and the text stays in the field. No answer from the mail service: it stays, marked as not known to have gone out, and is not sent again.
- **Strangers write these:** the limits and the text rules of "Mails kept" apply. Into the head of an answer goes nothing of theirs but the subject, encoded, and one Message-ID of plain characters. The panel shows text only, without links, pictures or files, and warns where the checks speak against the sender or nothing vouches for them. Where there is any doubt, an answer leaves out their text and their subject: else anybody could have us send their words to somebody else's address. Where the checks speak against the sender it also needs a second tap.
- **How long:** 90 days after the last mail of a conversation, then all of it goes, or at once with "Delete", also what a booking shows of it. Deleting an account deletes the conversations that its address wrote in. At most 300 conversations, 900 mails, 40 in one; over that go first those that were never answered, and of these first the ones whose sender the checks speak against, then the ones that nothing vouches for, then the oldest. The panel says how many went for lack of room, until 90 days after. If the database runs short, they go before anything about a booking. 100 answers a day.
- **Where:** sender, time and subject in the database, each text as a file `talks/<id>.json` in the mail bucket.
- **The right to send as `info@`** comes with `infra/aws/setup_replies.py --answer`, run by the owner. Until then the panel shows the mails and says what is missing, the copy reads as before, and nothing else changes.

**Left for M1-25 (AWS):** waking the server ahead of a session; the create-key way to make sessions still exists beside booked ones (the keyless one is closed on public servers since 2026-12-23); invitation mails can only be sent once the session is open (from then on also by the lead of a booked session on a hosted server; before, the page has the link to copy or to mail oneself).

## AWS cost estimate (M1-25, 2026-12-23; approved by the owner the same day with a cap of 11 EUR)

Assumes at most one session a day. List prices from memory, not rechecked; before tax.

| Part | What | USD a month |
| --- | --- | --- |
| Account service | One Lambda with a function URL, one DynamoDB table (on demand), logs | under 0.10 |
| Mails | Sign-in codes and booking mails through SES, about 200 | about 0.02 |
| Backup and alarm (#128) | Point-in-time recovery, one counted metric, one alarm; list prices of 2026-12-26 | 0.40 |
| Waking the server | A 5-minute timer; the server starts 20 to 25 minutes before a booking (#157: 10 minutes more than before, on us) | under 0.15 |
| Both pages | Added to the existing bucket and CloudFront | 0 |

- **Extra in all:** under 0.50 a month without the backup and alarm, which came later; no one-off charge. Proposed cap: 11 EUR (from 10).
- **Worst case:** a deliberate, sustained flood of the public function could cost some tens of USD until stopped; the 5 EUR budget alert warns.
- **Design that keeps the code small:** the storage interface is synchronous, so the Lambda runs one request at a time, loads the whole state from one item and writes it back. Good up to the item limit of 400 KB.
- **Needs one admin run** (owner's instruction): a role for the function (table, mail, starting the server) and the timer; `crawl-agent` has neither.
- SES has production access (read on 2026-12-23), so mails can reach any address.
- **Two calls at once** (`packages/protocol/src/refused.ts`): AWS answers what comes beyond the reserved 2 with a 429 of its own. A page therefore has at most 2 calls under way, and pages and game server make a refused call again for about ten seconds; it has done nothing. The game server looks a code up once for all who ask at that moment. Until 2026-12-26 the operator panel asked for five things at once and stayed dark.
- **As built** (`infra/aws/README.md`, "Account service"): as above; invoices are items of their own, the timer also calls through the existing start function (the account role has no right on EC2), and the function has a reserved concurrency of 2 and the table a bound on its throughput. A flood can therefore not run up a large bill; signed-in people stay signed in for 30 days, and browsers that have signed in before have sign-in codes of their own.
