# Monetization strategy

The team lead pays for a session and the whole team plays free. The product is the team event, not a game licence.

Since 2026-12-29 there is a second, separate product: the game as an app for gamers (D20), below under "The app for gamers". Everything else on this page is about the team sessions.

All figures are planning assumptions, not forecasts. The plan was rewritten on 2026-12-21; the earlier consumer plan (17.99 EUR one-time, cosmetic packs, expansions) is gone.

## What is sold

| Product | Price (EUR) | What it includes |
| --- | --- | --- |
| Trial session | 0 | 1 hour, 2 people (the team lead and one colleague), all content, voice chat |
| Team session, 4 to 5 players | 99 | All classes and content, voice chat, team summary |
| Team session, 6 to 7 players | 149 | The same |
| Team session, 8 to 10 players | 199 | The same |
| Host, kick-off (optional) | 50 | The owner gets the party started |
| Host, whole session (optional) | 150 | The owner stays throughout |

No VAT is charged (§ 19 UStG; owner, 2026-12-24): these are the final prices. See `docs/specs/pricing.md` (owner, 2026-12-24).

Nothing else is sold: no cosmetic packs, no expansions, no supporter pack, no subscription. A paid session includes everything, so there is no content gating.

Defaults the agent uses until the owner decides otherwise (question Q15):

- **Trial.** As often as a team lead asks (owner, 2026-12-24); each one waits for the owner's confirmation.
- **Session length.** A paid session is valid for 4 hours from its start; restarts within that time are included.
- **Failed sessions.** If a session cannot be played because of a fault on our side, the credit is returned automatically. As built (#129): when the game server was away for 30 minutes of the booked time and the team did not win, as the terms say (owner, 2026-12-27); unclear cases go to the operator (`docs/specs/accounts-booking.md`).

## How the team lead pays

On the web only, by card or invoice (D16). The team lead app sells nothing, shows no prices and links to no checkout. A team lead requests a session, the owner confirms it, then it is paid (D19). Credits on the account come from paid sessions cancelled for a credit (possible until 24 hours before the start, #115) or by us and grants by the owner.

| Route | For whom | Notes |
| --- | --- | --- |
| Web payment, by card or invoice | Team leads who expense the cost or pay by company card | Card on Stripe's page (built; test mode until the owner goes live, `go-live.md`; bank transfer not yet, `specs/stripe.md`, "Cards only"); invoice with company name, without VAT (§ 19 UStG). Needs a payment account and a legal entity (see `ops/HUMAN_TODO.md`). |

There is no purchase in the app, so that no commission goes to Apple or Google (owner, 2026-12-24).

## Deliberately left out

- **Ads.** They break a session and have no place in a paid team event.
- **Loot boxes and paid random rewards.** Regulatory risk in several European countries.
- **Pay-to-win items, energy timers, paid revives.** One player's wallet would change everyone's run.
- **Subscription.** Team events are occasional; a session price matches how they are budgeted.
- **Anything sold to team members.** They never pay and never see a store.

These exclusions are locked product decisions. The agent must not add any of them.

## Store terms

- With nothing sold in the app there is no commission to Apple or Google.
- Unverified: whether both stores accept an app that controls sessions paid for on the web, without selling them or saying where to pay. Their rules must be read before Beta. If a store refuses, the team lead uses the same controls as a web page (D2).

## Unit economics

No VAT is charged (§ 19 UStG), so a session brings in its whole price before fees: 199 EUR for a full team, 149 EUR on average with an equal mix of the three sizes, a host not counted.

| Sessions sold | Income per session (EUR), before the payment provider's fee of a few percent | Sessions to cover the 19,000 EUR budget |
| --- | --- | --- |
| Full teams only | 199 | About 96 |
| Equal mix of the three sizes | 149 | About 128 |
| Small teams only | 99 | About 192 |

Not yet included: the running cost of each session (game server time and voice traffic for up to 10 people for up to 4 hours), and the cost of free trials. Both must be estimated in the vertical slice. Without video they should be small against the price; this is an expectation, not a measurement.

Year-one scenarios have not been made for this market. They need a number that does not exist yet: how many team leads can be reached and what share buys. Pilot sessions are the first source.

## The app for gamers (D20)

One player with healer bots on iPhone and iPad, offline, in the Apple App Store. Decided by the owner on 2026-12-29; the app itself is in `specs/solo-app.md`.

| | Price (EUR) | What it includes |
| --- | --- | --- |
| Download | 0 | Floors 1 and 2 with all classes; the first boss, on floor 3, is not among them |
| One purchase, for good | 6.99; 4.99 at launch (proposed: the first two weeks) | The rest of the game |

- **The bans hold here too:** no ads, loot boxes, pay-to-win, energy timers or subscription, no coins and no second purchase needed to finish the game.
- **What is left of a sale:** 4.99 EUR of 6.99, 3.56 EUR of 4.99, after 19% VAT, which Apple collects, and Apple's 15%, before income tax. The 15% need the Small Business Program, which has to be joined before the first sale; without it Apple takes 26% in the EU.
- **Estimated first year:** about 300 EUR if it goes badly, 2,250 EUR in the middle, 12,000 EUR if Apple features it. These are guesses, not measurements.
- **It must not undercut the team price.** The app names and links neither the team sessions nor their prices. A later multiplayer is for at most 3 players (owner, 2026-12-29), since a team session begins at 4, and without voice chat, the lead's controls, a host or the team summary.
- **After 90 days** (limits proposed, for the owner to confirm before the launch): 300 or more unlocks, plan multiplayer; 60 to 300, leave it on sale and only fix faults; under 60, stop.

## Levers after launch

- A price test around the present 99, 149 and 199 EUR
- A lower price for the first paid session after a trial
- New dungeons and seasonal themes, so the same team books again
- Later, if companies ask: session bundles bought centrally by HR or events teams. This would need a decision by the owner.

## What this means for implementation

- Purchases sit behind a `Store` interface with one real implementation in Beta, the web payment. The team lead app has none and must show no price and no link to a checkout. Built on 2026-12-25 with Stripe (`specs/stripe.md`), and in its test mode until the owner goes live (`go-live.md`). Until it is on the owner marks a confirmed request as paid (a fake "Pay now" on one computer).
- The team lead's account holds session credits. The game server checks the credit when a team session starts and enforces the limits: 2 players and 1 hour for a trial, the seats of the booked size (5, 7 or 10) and 4 hours for a paid session.
- Limits are checked on the server, never in the client.
