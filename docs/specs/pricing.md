# Pricing, group sizes and host

**Decided by the owner on 2026-12-23, amounts raised on 2026-12-24** (D15, #91). Since 2026-12-27 the website shows the amounts too, per session, with the host's (the owner's word; before that none). Balance per size is M1-26 (#58); booking a host is M1-27 (built locally with a fake store; see "As built" in `accounts-booking.md`).

## Prices

| Tier | Players | Price | Per head |
| --- | --- | --- | --- |
| Trial | 2, 1 hour, as often as asked and confirmed | 0 | |
| Small team | 4 to 5 | 99 EUR | 20 to 25 |
| Team | 6 to 7 | 149 EUR | 21 to 25 |
| Full team | 8 to 10 | 199 EUR | 20 to 25 |

- No VAT is charged (§ 19 UStG; the owner is a small business, 2026-12-24): the prices are final.
- Every tier has all content and 4 hours. Only the number of seats differs, enforced by the server.
- Upgrading a booking before it starts costs the difference. Not in the app since the request flow (D19): another size is cancel and request anew, and the organiser settles the difference (`ops/QUESTIONS.md` Q25).
- More than 10 people book two sessions.
- Teams of 3 pay the small tier; the game runs with any number.
- A booking keeps the price it was requested at, also with a new time. The amounts stand in one place, `packages/protocol/src/tariffs.ts`; requests from before 2026-12-24 keep 90, 120 and 150 EUR.
- A page that shows other prices than today's (left open over a change) is told to reload; nothing is booked.
- A credit pays for a session of its size, whatever that cost when it was paid. The booking and its invoice then state what was received for the credit: 90 EUR for one from a 90 EUR session, 0 ("free of charge") for one the operator gave. For a credit from before 2026-12-24, and for what was already paid on a booking from before then, that is not known: it still pays, but the panel makes no invoice for it, and the owner writes that one by hand. Credits that were paid for are used first, then gifts, then those; but one that can still be had as money instead (#115) goes after all others.
- What a cancellation brings back goes in steps: all, 80% as money or a credit, a credit, nothing (#115, `accounts-booking.md`). The numbers are in `packages/protocol/src/cancelling.ts`.
- Taking a credit back in the panel is for gifts, not for refunds: it removes credits of unknown worth first, then gifts, and only then those that were paid for.
- If a credit pays for a booking that has an open invoice, the panel asks for a cancellation invoice.

## What it costs us

No VAT comes off the price. With an equal mix of the three tiers a session brings in 149 EUR on average instead of 199, so covering the 19,000 EUR budget takes about 128 sessions instead of 96 (before payment fees: about 4 EUR of 199 by card, `stripe.md`). Tiers pay off only if they bring at least a third more sessions. Nobody has tested that.

## Market, for orientation

Online team events listed by German providers start at about 20 to 29 EUR per person ([gokonfetti: online escape room](https://gokonfetti.com/en-us/e/online-escape-room-das-virtuelle-teamevent-z3opvz), undated listings, VAT not always stated, looked up 2026-12-23). Those often include a host, which we do not.

## Host

| Option | Price |
| --- | --- |
| Kick-off: gets the party started | 50 EUR |
| Whole session | 150 EUR |

The owner hosts; no freelancers for now. A host can only be booked where the owner has marked themselves free in the operator panel.

## Still open

How long a kick-off lasts (assumed 20 minutes), the host's languages, whether a lower first paid session is offered.
