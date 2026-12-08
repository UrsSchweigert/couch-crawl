# Monetization strategy

The host pays once and everyone in the room plays free. A game that needs up to ten people cannot ask each of them to pay before the first session, so the paywall sits with the one person who hosts.

Prices and scenarios are planning assumptions, not forecasts.

## What is sold

| Product | Where | Type | Price (EUR) | When |
| --- | --- | --- | --- | --- |
| Free tier: first biome, 2 classes, all 10 player slots | Web app | Free, no install | 0 | Launch |
| Controller app | iPhone | Free download | 0 | Launch |
| Full game: all biomes, classes, daily run, full meta progression | Controller app | One-time In-App Purchase by the hosting player, Family Sharing on | 17.99 | Launch |
| Cosmetic packs: hero skins, pets, emotes, loot beam colours | Controller app | One-time purchases | 1.99 to 4.99 | About 3 months after launch |
| Expansions: new biome plus new class | Controller app | One-time purchase | 5.99 | From 6 months after launch |
| Supporter pack: cosmetics bundle and credits mention | Controller app | One-time purchase | 9.99 | Launch |

Every purchase happens in the iPhone app, because the host is a web page with no store. A session is fully unlocked when the player who started it owns the full game. The free tier keeps all ten slots open on purpose: the ten-player session is the product demo and the marketing.

## Why cosmetics sit on the phone

Each guest's hero is visible to the whole room on the TV. Cosmetics are bought by the person who wears them, on their own device, and travel with their profile to any host. This is the only revenue from guests and it never affects power.

## Deliberately left out

- **Ads.** They break a living-room session and earn little at this scale.
- **Loot boxes and paid random rewards.** Regulatory risk in several European countries, and they clash with a game whose core is free loot.
- **Pay-to-win items, energy timers, paid revives.** One player's wallet would change everyone's run.
- **Subscription at launch.** Not enough recurring content to justify one.

These exclusions are locked product decisions. The agent must not add any of them.

## Apple's terms

- Digital content is sold through In-App Purchase; in the EU, alternative payment options may be offered alongside it.
- The [App Store Small Business Program](https://developer.apple.com/app-store/small-business-program/) sets commission at 15% for developers under 1 million USD in yearly proceeds.
- Under [Apple's EU terms effective 1 October 2026](https://www.apple.com/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union/), the standard In-App Purchase commission is 26%, and 15% for Small Business Program members.
- The full-game unlock must be restorable on any iPhone signed in with the same Apple ID, and shareable through Family Sharing.

## Unit economics

At 17.99 EUR including 19% German VAT and 15% commission, one full-game unlock nets about 12.85 EUR. Covering the 46,000 EUR lean budget takes about 3,600 unlocks.

## Year-one scenarios (full-game unlocks only)

| Scenario | Hosting players | Conversion | Unlocks | Net revenue (EUR) |
| --- | --- | --- | --- | --- |
| Cautious | 20,000 | 4% | 800 | 10,300 |
| Base | 60,000 | 6% | 3,600 | 46,300 |
| Strong (viral clips, creator pickup) | 200,000 | 8% | 16,000 | 205,600 |

The base case roughly covers the budget in year one; the cautious case does not. Priorities that follow: short-video marketing and the guest-to-host loop.

## Levers after launch

- Seasonal events with free content and a paid cosmetic pack
- A price test between 14.99 and 19.99 EUR in the first weeks
- Launch discount for the first two weeks to drive early reviews
- Bundles of full game plus first expansion

## What this means for implementation

- Purchases sit behind a `Store` interface. Until the Xcode phase the implementation is a fake store that grants any purchase.
- Entitlements are data on the player profile: `fullGame`, `expansions[]`, `cosmetics[]`. The host asks the session owner's controller for an unlock token; in development the token is unsigned.
- Free-tier gating is a content flag per biome, class and mode, checked in the simulation, never in the renderer.
