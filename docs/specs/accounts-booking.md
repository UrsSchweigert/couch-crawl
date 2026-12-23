# Accounts and booking

Owner's wish of 2026-12-23: whoever asks for a session needs an account; an operator panel manages trial and play slots and their times; session keys and links reach the team lead through the account and by email, and can be viewed and changed in the account and in the app. Built now with a fake store (D7). Players still need no account (D17).

## Roles

| Who | Signs in | Can |
| --- | --- | --- |
| Team lead | Email address and a one-time code | Request a trial, buy (fake) and book sessions, see the link, move or cancel, send invitations, delete the account |
| Operator (the owner) | The same sign-in, for addresses in the server's operator list | Set opening times and how many sessions run at once, see and change every booking, grant or take back credits |
| Player | Nobody | Join by link with a name |

## Rules

- **Group size and host** (M1-27): a play booking has a size (4 to 5, 6 to 7 or 8 to 10 players) that sets its price and the seats the server allows. A host can be added, kick-off or whole session, only in times the operator has marked as hosting times. Prices: `pricing.md`.
- **Trial:** once per account, 1 hour, 2 players (D15). **Play:** a credit of its size, 4 hours from the start, 5, 7 or 10 players. The game server enforces both.
- **Opening times** are weekly windows plus closed dates. Times are stored in UTC and shown in the viewer's time zone.
- **Capacity:** sessions that may run at the same time, 1 by default. A play booking holds 4 hours, a trial 1 hour.
- **Booking:** pick a free start, at least 15 minutes ahead and at most 90 days. Move or cancel until the start; a cancelled play booking returns the credit, a cancelled trial can be booked again.
- **Link:** made when the booking is made, the same after a move, dead after a cancellation or when the time is over. The team lead's controls open only for the signed-in team lead.
- **Before the start** the link shows when the session begins. The server is woken 10 minutes ahead.
- **Mails:** sign-in code; booking confirmation with link and time; change; cancellation. Sent from the address invitations use.

## Parts

- `services/account`: sign-in, accounts, credits, bookings, opening times. Storage, mail and sign-in sit behind interfaces, so all of it runs and is tested on one computer with a memory store and codes printed to the console.
- Team lead pages: account, bookings and booking form, in `apps/admin` (the same pages become the app in Beta).
- Operator panel: opening times, capacity, bookings, credits.
- On AWS: Lambda and DynamoDB, sign-in by Cognito email code, a scheduler to wake the server. **Nothing is created before the owner has confirmed the cost.**

## Data

Email address, credits, bookings (time, kind, state), sign-in records. No player names or addresses (invitations stay as they are). Deleting an account removes all of it, except that an account whose trial had begun leaves a keyed fingerprint (HMAC) of its address, saying only that the trial is spent (owner, 2026-12-23; the privacy text must name it); invoices, once there is payment, are kept as the law asks. The website's privacy text and IT section are updated when accounts go live.

## Not now

Real payment and invoices, app store packaging, more than one team lead per account, reminders, calendar files.

## As built: group sizes and host (M1-27)

- **Credits:** one for each thing that can be bought: a session for 4 to 5, 6 to 7 or 8 to 10 players, a host for the kick-off, a host for the whole session (`packages/protocol/src/tariffs.ts`, prices in `pricing.md`). At most 100 of each. A play booking takes one of its size and, with a host, one of that host; cancelling gives both back.
- **Buying:** the booking form shows the price of the choice and buys what is missing with one button (fake store).
- **Seats:** the game server gets the booking's size and lets 5, 7 or 10 players in; the lead's controls count against that number.
- **Upgrade:** a play booking that has not started can get a larger size. A spare credit of that size is swapped for the booked one, otherwise the difference is paid. The link stays; a mail goes out. There is no downgrade.
- **Host:** chosen when booking and kept when the booking moves; to add or drop one, cancel and book again. Never on a trial.
- **Hosting times:** weekly windows of their own in the operator panel; closed dates shut them too. A kick-off needs its first 20 minutes inside them, a whole session all 4 hours. The session itself still needs the opening times. There is one host: two bookings never have them at once, whatever the capacity. The operator may move a hosted booking outside the hosting times, but not onto another hosted one.
- **Not built:** the host takes a seat if they join by link; the operator sees hosted bookings in the panel but gets no mail about them (`ops/QUESTIONS.md`).

## Order

1. `services/account` with tests (M1-22).
2. Team lead pages and mails, locally (M1-23).
3. Operator panel (M1-24).
4. AWS, after the cost is confirmed (M1-25).

## As built: the service (M1-22, `services/account`)

- **Sign-in:** 6 digits, 10 minutes, 5 tries, then a token for 30 days. Codes: 1 a minute, 5 an hour and 10 a day for an address; 20 an hour and 30 a day from one place; 200 a day in all. Tries: 30 an hour from one place.
- **Times:** starts are on quarter hours. The whole booked time must lie in opening windows (windows that touch count as one, also over midnight) and touch no closed date, both in UTC. Nothing is open until the operator sets windows; `npm run dev` opens every day around the clock.
- **Operator:** may move a booking outside opening times and notice, but not beyond capacity and not after its start, and may cancel one while it runs. The lead gets the same mails. Lowering capacity or changing opening times leaves bookings as they are.
- **Credits:** at most 100 of each product by purchase or grant, 10 in one purchase.
- **Mails** are plain text with the time in UTC.
- **Link:** `GET /link/<code>` says when the session begins and ends.

## As built: team lead pages and the link (M1-23)

- **Page:** `apps/admin/account.html` (port 5174 in development), in the look of the controls: sign-in by mailed code, fake credits, booking by day and free start in the viewer's time zone, change (the booking's own time does not block it), cancel and delete with a second tap, copy the link. While a session runs, `?session=<booking id>` shows its controls. A build for a public site leaves the page out unless `VITE_ACCOUNT_URL` is set.
- **Link:** the game asks `GET /sessions/<code>` on the game server. The server asks the account service (`GET /session/<code>`, header `X-Server-Key`) and, once the booked time has begun, makes the session with the booking's plan (trial: 2 players; play: the seats of its size) and admin key. It ends at the end of the booked time, however late the run was started. Before the start the page says when it begins and opens by itself.
- **Controls:** the admin key goes only to the game server and to the signed-in team lead while the session runs.
- **Cancelled while it runs** (operator, or account deleted): the game server asks every 30 s and ends the session. If the service does not answer, the session goes on.
- **A booked session is kept** for all of its time, also with nobody in it. Ended by the lead, it stays ended; a restarted game server makes it anew.
- **Run locally:** `npm run dev:account`; the codes are in the console. Browser test: `npm run e2e:account`.

## As built: the operator panel (M1-24)

- **Page:** `apps/admin/operator.html`, beside the account page and signed in with the same mailed code; the account page links to it for an operator. Built for a public site only together with the account page.
- **Access:** the service answers the operator calls only for a signed-in address in `OPERATOR_EMAILS` (403 otherwise, 401 signed out). The page itself is a static file that holds no data.
- **Bookings:** all of them with the team lead's address, past and cancelled ones folded away; move until the start (also outside opening times), cancel until the end, with a second tap.
- **Credits:** grant or take back by address, taking back with a second tap; the answer says what the account has then.
- **Opening times:** weekly windows shown in the operator's time zone at today's offset (where clocks change, they show an hour later or earlier; stored UTC does not move); windows that touch come back as one. Closed dates are days in UTC, and the panel says when such a day begins and ends locally. One save for windows, dates and capacity; the last save wins.
- **Run locally:** `npm run dev:account`, then http://localhost:5174/operator.html as `operator@example.test`. Browser test: `npm run e2e:operator`.

**Left for M1-25 (AWS):** waking the server 10 minutes ahead; the keyless and create-key ways to make sessions still exist beside booked ones; invitations need the create key on a hosted server, so the account page hides them there, and they can only be sent once the session runs.

## AWS cost estimate (M1-25, 2026-12-23; approved by the owner the same day with a cap of 11 EUR)

Assumes at most one session a day. List prices from memory, not rechecked; before tax.

| Part | What | USD a month |
| --- | --- | --- |
| Account service | One Lambda with a function URL, one DynamoDB table (on demand), logs | under 0.10 |
| Mails | Sign-in codes and booking mails through SES, about 200 | about 0.02 |
| Waking the server | A 5-minute timer; the server starts 10 minutes before a booking | under 0.15 |
| Both pages | Added to the existing bucket and CloudFront | 0 |

- **Extra in all:** under 0.50 a month, no one-off charge. Proposed cap: 11 EUR (from 10).
- **Worst case:** a deliberate, sustained flood of the public function could cost some tens of USD until stopped; the 5 EUR budget alert warns.
- **Design that keeps the code small:** the storage interface is synchronous, so the Lambda runs one request at a time, loads the whole state from one item and writes it back. Good up to the item limit of 400 KB.
- **Needs one admin run** (owner's instruction): a role for the function (table, mail, starting the server) and the timer; `crawl-agent` has neither.
- SES has production access (read on 2026-12-23), so mails can reach any address.
