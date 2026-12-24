# Reports for the operator

Issue #96. Owner, 2026-12-24: "please also create statistics and reports i might find relevant". What is shown was chosen by the agent; the owner prunes it.

A page of the operator panel ("Reports", `operator.html#reports`), made for a desktop, for a month or a year. Every chart has its table beside it, every table its CSV file (semicolons, decimal commas, for Excel in Germany; text that begins like a formula is made harmless). "Print, or save as PDF" gives the same page dark on white. No analytics service, no tracking.

## What the figures rest on

Months, weekdays and hours are those of Germany. Trials are in no amount.

| Figure | What it is | Counted in the month of |
| --- | --- | --- |
| Money received | What was still due when the operator pressed "Mark as paid", or was paid online. A credit is no new money. Not known: the day on the bank statement, and money the operator pays back themselves | the payment |
| Paid sessions, worth | The price agreed at the request (`prices`), or for what a credit paid what was once received for that credit, 0 for a gift. Host included. Done: its time is over. To come: before that | the session |
| Average | Worth divided by paid sessions, host included, gifts as 0, sessions of unknown worth left out | the session |
| Not paid yet | Confirmed, what is still due. Asked for and not confirmed stands beside it | the session |
| Kept after late cancellation | What was paid for a session cancelled too late (#100). Not among the paid sessions, but in the money received | the session |
| Owed as credits | What was received for credits that nobody has used yet, now | |
| Given back | What went back as credits because a session fell through | the day it fell through |
| Requests and what became of them | Every request in exactly one of: took place, to come, still open, declined, cancelled free, cancelled late, lapsed | the request |
| Trials followed by a paid session | The same lead has a later session that is paid | the trial |
| Returning leads | The same lead had an earlier paid session | the session |
| Host's fee for an hour | The fee alone, divided by the hours inside (kick-off 20 minutes, assumed; whole session 4 hours) and the assumed time to prepare, which the owner sets (30 minutes by default) | the session |

"Took place" means that the booked time is over, not that somebody came.

## What cannot be shown

- Sessions deleted before counting began, that is before the first run of the service with this change; the page names the day. Credits given and taken back by hand are counted from then on.
- For bookings from before 2026-12-24 without prices: what was received. For those without a history: when they were requested, and when and how much was paid. The page counts them and says how many there are; it does not guess.
- Returning leads and trials that led to a session beyond about 90 days: the earlier booking is forgotten by then. Remembering more would mean keeping more about people.

## How it is kept

- Bookings are removed about 90 days after they are over (and beyond 20 of one account). As long as a booking is there, it is counted when somebody opens the page. Just before it is deleted, by age or with its account, it is counted for good by the same rules into totals by month (`services/account/src/totals.ts`). So nothing is counted twice and a year stays complete.
- The totals are counts and sums (`Totals` in `packages/protocol/src/reports.ts`): no address, company, name, booking number or code. A session to come of a deleted account counts as cancelled.
- A booking carries three small facts for this until it goes: `received` (when, EUR), `returned` (what went back as credits), `returning`.
- Room: ten years at most, under 25 KB together with ordinary use, in the one item that holds the state (390 KB). If that is full, kept mails go first, then histories, then the older half of the totals, and only then would anything be refused. A booking that cannot be counted is deleted all the same, with a line in the log.
- Settings (time to prepare, other turnover, mail) are in the same item. The page asks for the figures only when somebody opens it.

## § 19 UStG

Three meters: last year against 25,000 EUR, this year against 25,000 EUR (which decides about next year) and this year against 100,000 EUR. The values are in one place, `SMALL_BUSINESS` in `packages/protocol/src/reports.ts`. **They are not verified:** nothing in the repository records them, and the law's text could not be opened when this was built. They are the agent's knowledge of § 19 (1) UStG as in force since 2025-01-01. The page says "check with your tax adviser".

All of the owner's businesses count together, so the owner can add other turnover for this year and last year. Counted is all money received in the calendar year, also what was kept after a late cancellation; whether that is turnover is for the tax adviser.

## Invoices

The invoices issued in the period, by the date on them, with the CSV for the tax adviser. Cancellation invoices are negative. Nothing about invoicing itself has changed; it moves to Stripe with #90, and then this list has to follow.

## The monthly mail

Off by default. Once a month is over the timer mails its sums to the operators' addresses, once; if the mail service fails, it is not tried again and the page says so. Switched on in the middle of a month, the first mail is about that month. It names nobody.
