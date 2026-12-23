# Monetization strategy

The team lead pays for a session and the whole team plays free. The product is the team event, not a game licence.

All figures are planning assumptions, not forecasts. The plan was rewritten on 2026-12-21; the earlier consumer plan (17.99 EUR one-time, cosmetic packs, expansions) is gone.

## What is sold

| Product | Price (EUR) | What it includes |
| --- | --- | --- |
| Trial session | 0 | 1 hour, 2 people (the team lead and one colleague), all content, voice chat |
| Team session, 4 to 5 players | 90, including VAT | All classes and content, voice chat, team summary |
| Team session, 6 to 7 players | 120, including VAT | The same |
| Team session, 8 to 10 players | 150, including VAT | The same |
| Host, kick-off (optional) | 50, including VAT | The owner gets the party started |
| Host, whole session (optional) | 150, including VAT | The owner stays throughout |

See `docs/specs/pricing.md` (owner, 2026-12-23). The unit economics below still assume 150 EUR.

Nothing else is sold: no cosmetic packs, no expansions, no supporter pack, no subscription. A paid session includes everything, so there is no content gating.

Defaults the agent uses until the owner decides otherwise (question Q15):

- **Trial.** Once per team lead account.
- **Session length.** A paid session is valid for 4 hours from its start; restarts within that time are included.
- **Failed sessions.** If a session cannot be played because of a fault on our side, the credit is returned automatically.

## How the team lead pays

Both routes exist (D16). A team lead requests a session, the owner confirms it, then it is paid (D19). Credits on the account come from cancelled paid sessions and grants by the owner.

| Route | For whom | Notes |
| --- | --- | --- |
| Web payment by card, with invoice | Team leads who expense the cost or pay by company card | Through a payment provider; invoice with company name and VAT. Lowest fees. Needs a payment account and a legal entity (see `ops/HUMAN_TODO.md`). |
| In-App Purchase in the admin app | Team leads who prefer to pay on the phone | Apple or Google handle payment and tax and take their commission. |

## Deliberately left out

- **Ads.** They break a session and have no place in a paid team event.
- **Loot boxes and paid random rewards.** Regulatory risk in several European countries.
- **Pay-to-win items, energy timers, paid revives.** One player's wallet would change everyone's run.
- **Subscription.** Team events are occasional; a session price matches how they are budgeted.
- **Anything sold to team members.** They never pay and never see a store.

These exclusions are locked product decisions. The agent must not add any of them.

## Store terms

- The [App Store Small Business Program](https://developer.apple.com/app-store/small-business-program/) sets commission at 15% for developers under 1 million USD in yearly proceeds. Under [Apple's EU terms effective 1 October 2026](https://www.apple.com/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union/), the standard In-App Purchase commission is 26%, and 15% for Small Business Program members.
- Google Play charges a 15% service fee on the first 1 million USD of yearly earnings. This figure is from memory and must be checked against Google's current terms before Beta.
- Unverified: whether both stores accept an app that sells session credits used in a web game, next to a web payment route for the same credits. Their rules must be read before Beta. If a store refuses, the app in that store only controls sessions and payment happens on the web.

## Unit economics

At 150 EUR including 19% German VAT, one session nets about 126 EUR before fees.

| Route | Net per session (EUR) | Sessions to cover the 19,000 EUR budget |
| --- | --- | --- |
| Web payment (before the provider's fee of a few percent) | About 126 | About 150 |
| In-App Purchase at 15% commission | About 107 | About 180 |

Not yet included: the running cost of each session (game server time and voice traffic for up to 10 people for up to 4 hours), and the cost of free trials. Both must be estimated in the vertical slice. Without video they should be small against 150 EUR; this is an expectation, not a measurement.

Year-one scenarios have not been made for this market. They need a number that does not exist yet: how many team leads can be reached and what share buys. Pilot sessions are the first source.

## Levers after launch

- A price test between about 99 and 199 EUR
- A lower price for the first paid session after a trial
- New dungeons and seasonal themes, so the same team books again
- Later, if companies ask: session bundles bought centrally by HR or events teams. This would need a decision by the owner.

## What this means for implementation

- Purchases sit behind a `Store` interface with two real implementations in Beta (web payment, In-App Purchase). Until then the owner marks a confirmed request as paid (a fake "Pay now" on one computer).
- The team lead's account holds session credits. The game server checks the credit when a team session starts and enforces the limits: 2 players and 1 hour for a trial, the seats of the booked size (5, 7 or 10) and 4 hours for a paid session.
- Limits are checked on the server, never in the client.
