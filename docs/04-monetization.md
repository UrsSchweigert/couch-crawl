# Monetization strategy

The admin pays once and everyone in the session plays free. A game that needs up to ten people cannot ask each of them to pay before the first session, so the paywall sits with the one person who runs the session.

Prices and scenarios are planning assumptions, not forecasts. They were made for a consumer game. Since 2026-12-21 the buyers are team leads in large companies (see the business proposal), and neither the price nor the scenarios below have been redone for that market. Two points are open:

- **Price.** The owner decided on 2026-12-21 that the price will be significantly higher than the 17.99 EUR of the consumer plan. The amount and the model (one-time, per team, per session) are not set yet. Question Q14. Every figure below that builds on 17.99 EUR (unit economics, scenarios, price test, the prices of packs and expansions) is out of date until then.
- **Running cost per session.** Built-in voice and video chat cost server traffic for every hour played, also in free sessions. A one-time price has to cover unlimited sessions. This must be estimated before the price is set; limits on free sessions may be needed. Question Q14.
- **Purchase route.** A team lead who wants to expense the purchase needs a proper receipt, and some will want to pay by company card or invoice. An In-App Purchase on a private phone gives a store receipt only. Question Q8.

## What is sold

| Product | Where | Type | Price (EUR) | When |
| --- | --- | --- | --- | --- |
| Free tier: first biome, 2 classes, all 10 player slots | Web game | Free, no install | 0 | Launch |
| Admin app | iPhone and Android | Free download | 0 | Launch |
| Full game: all biomes, classes, daily run, full meta progression | Admin app | One-time In-App Purchase by the admin | Open; significantly above 17.99 | Launch |
| Cosmetic packs: hero skins, pets, emotes, loot beam colours | Admin app | One-time purchases | 1.99 to 4.99 | About 3 months after launch |
| Expansions: new biome plus new class | Admin app | One-time purchase | 5.99 | From 6 months after launch |
| Supporter pack: cosmetics bundle and credits mention | Admin app | One-time purchase | 9.99 | Launch |

Every purchase happens in the admin app, through Apple's or Google's store. The web game has no store. A session is fully unlocked when its admin owns the full game. The free tier keeps all ten slots open on purpose: the ten-player session is the product demo and the marketing.

## Guests do not pay

Guests have no app and no store, so in 1.0 nothing is sold to them. Cosmetic packs are bought by the admin; whether a pack dresses only the admin's hero or can be handed out to the session is open question Q12 (default: the admin's hero only). Selling cosmetics to guests would need web payment (question Q8).

## Deliberately left out

- **Ads.** They break a session and earn little at this scale.
- **Loot boxes and paid random rewards.** Regulatory risk in several European countries, and they clash with a game whose core is free loot.
- **Pay-to-win items, energy timers, paid revives.** One player's wallet would change everyone's run.
- **Subscription at launch.** Not enough recurring content to justify one.

These exclusions are locked product decisions. The agent must not add any of them.

## Store terms

- Digital content is sold through In-App Purchase; in the EU, alternative payment options may be offered alongside it.
- The [App Store Small Business Program](https://developer.apple.com/app-store/small-business-program/) sets commission at 15% for developers under 1 million USD in yearly proceeds.
- Under [Apple's EU terms effective 1 October 2026](https://www.apple.com/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union/), the standard In-App Purchase commission is 26%, and 15% for Small Business Program members.
- The full-game unlock must be restorable on any phone signed in with the same store account.
- Google Play charges a 15% service fee on the first 1 million USD of yearly earnings. This figure is from memory and must be checked against Google's current terms before Beta.

## Unit economics

At 17.99 EUR including 19% German VAT and 15% commission, one full-game unlock nets about 12.85 EUR. Covering the 46,000 EUR lean budget takes about 3,600 unlocks.

## Year-one scenarios (full-game unlocks only)

| Scenario | Admins | Conversion | Unlocks | Net revenue (EUR) |
| --- | --- | --- | --- | --- |
| Cautious | 20,000 | 4% | 800 | 10,300 |
| Base | 60,000 | 6% | 3,600 | 46,300 |
| Strong (viral clips, creator pickup) | 200,000 | 8% | 16,000 | 205,600 |

The base case roughly covers the budget in year one; the cautious case does not. Priorities that follow: short-video marketing and the guest-to-admin loop.

## Levers after launch

- Seasonal events with free content and a paid cosmetic pack
- A price test between 14.99 and 19.99 EUR in the first weeks
- Launch discount for the first two weeks to drive early reviews
- Bundles of full game plus first expansion

## What this means for implementation

- Purchases sit behind a `Store` interface. Until the Beta packaging phase the implementation is a fake store that grants any purchase.
- Entitlements are data on the player profile: `fullGame`, `expansions[]`, `cosmetics[]`. The host tab asks the paired admin app for an unlock token; in development the token is unsigned.
- Free-tier gating is a content flag per biome, class and mode, checked in the simulation, never in the renderer.
