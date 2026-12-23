# Pricing, group sizes and host

**Decided by the owner on 2026-12-23** (D15). The website shows group sizes and the host, but no amounts. Balance per size is M1-26 (#58); booking a host is M1-27 (built locally with a fake store; see "As built" in `accounts-booking.md`).

## Prices

| Tier | Players | Price, VAT included | Per head | Net of 19% VAT |
| --- | --- | --- | --- | --- |
| Trial | 2, 1 hour, once per account | 0 | | |
| Small team | 4 to 5 | 90 EUR | 18 to 23 | about 76 |
| Team | 6 to 7 | 120 EUR | 17 to 20 | about 101 |
| Full team | 8 to 10 | 150 EUR | 15 to 19 | about 126 |

- Every tier has all content and 4 hours. Only the number of seats differs, enforced by the server.
- Upgrading a booking before it starts costs the difference. Not in the app since the request flow (D19): another size is cancel and request anew, and the organiser settles the difference (`ops/QUESTIONS.md` Q25).
- More than 10 people book two sessions.
- Teams of 3 pay the small tier; the game runs with any number.
- The top price stays at 150, so the website and budget need no rework.

## What it costs us

With an equal mix of the three tiers the net per session is about 101 EUR instead of 126, so covering the 19,000 EUR budget takes about 190 sessions instead of 150 (before payment fees). Tiers pay off only if they bring at least a quarter more sessions. Nobody has tested that.

## Market, for orientation

Online team events listed by German providers start at about 20 to 29 EUR per person ([gokonfetti: online escape room](https://gokonfetti.com/en-us/e/online-escape-room-das-virtuelle-teamevent-z3opvz), undated listings, VAT not always stated, looked up 2026-12-23). Those often include a host, which we do not.

## Host

| Option | Price, VAT included |
| --- | --- |
| Kick-off: gets the party started | 50 EUR |
| Whole session | 150 EUR |

The owner hosts; no freelancers for now. A host can only be booked where the owner has marked themselves free in the operator panel.

## Still open

How long a kick-off lasts (assumed 20 minutes), the host's languages, whether a lower first paid session is offered, prices with or without VAT for company buyers.
