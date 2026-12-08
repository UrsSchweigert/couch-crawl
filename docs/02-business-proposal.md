# Business proposal

All budget figures, prices and scenarios in this file are planning assumptions, not quotes or forecasts. This is not legal or financial advice.

## Opportunity

No real-time action RPG lets a large group play on one TV with nothing but their phones. Couch co-op normally needs one gamepad per player, which caps most households at 2 to 4. Phones remove that cap, and the phone screen solves the genre's oldest couch problem: inventory management that stops everyone else.

The idea is validated at smaller scale. [Sunderfolk](https://news.xbox.com/en-us/2025/04/23/sunderfolk-mobile-integration-redefines-xbox-co-op/) (Secret Door / Dreamhaven, April 2025) is a phone-controlled couch co-op RPG on consoles and PC. It is turn-based, supports up to four players, and listed at [$49.99 on Xbox](https://www.xbox.com/games/store/Sunderfolk/9NKT0W32RM3K). [AirConsole](https://apps.apple.com/app/id1017688554) has sold phone-as-controller party games by subscription for years, mainly casual titles.

## Target audience

- **Primary: hosts.** Adults 25 to 45 with a TV and a laptop, console or smart TV browser, who played Diablo-style games and now host friends or family. They buy.
- **Secondary: guests.** Friends, partners and older children with an iPhone. They play free and become hosts later.
- **Occasions.** Game nights, family weekends, parties, office socials.

The host needs no particular hardware, so any household with a TV can host; players need an iPhone.

## Competitors and positioning

| Product | What it is | Players | Gap Couch Crawl fills |
| --- | --- | --- | --- |
| Sunderfolk | Turn-based tactical RPG, phone as controller, console and PC | 1 to 4 | Real-time action, 10 players, lower price, no console needed |
| AirConsole | Subscription catalogue of casual phone-controlled games | Varies by game | One deep game instead of many shallow ones |
| Diablo-style ARPGs on console | Full action RPGs with gamepads | Up to 4 local | No hardware per player, private inventory screens |
| Party game packs | Phone-as-controller trivia and drawing games | 8 or more | Real gameplay depth and progression |

Positioning line: *the dungeon crawler your whole party can play tonight, with the phones already in their pockets.*

## Go-to-market

1. **Party playtests by web link** from the vertical slice onward. Ten-player sessions produce the video footage that sells the concept.
2. **App Store editorial pitch** 6 to 8 weeks before launch. Only the controller is an App Store product, so featuring is less likely than for a native game.
3. **Short video.** Clips of ten people shouting at one TV are the core marketing asset.
4. **Creators.** Send early builds to couch co-op and party game channels.
5. **Built-in virality.** Every session exposes up to nine guests, each of whom installs the controller app.

Apple Arcade is not an option for a web-hosted game.

## Team

| Role | Share | Covers |
| --- | --- | --- |
| Developer and designer | Full time (AI-driven, see CLAUDE.md) | Host game, controller app, networking, game design |
| Pixel artist | Contract | Style guide, cleanup of generated sprites, key art |
| UI/UX designer | Contract | Controller layouts, phone screens, TV HUD |
| Audio | Contract | Music, sound effects |
| QA and playtest host | Part time | Multi-device testing, party sessions |

## Budget (lean plan, EUR)

| Item | Amount |
| --- | --- |
| Pixel art generation: PixelLab and fal.ai plans and credits | 1,000 |
| Pixel artist: style guide, cleanup pass, key art | 5,000 |
| UI/UX design | 8,000 |
| Music and sound | 7,000 |
| Test devices (older iPhones, a streaming stick) | 3,000 |
| Tools, licences, asset store | 4,000 |
| Localisation, legal (name and IP check), store assets | 4,000 |
| Launch marketing (trailer, creators) | 8,000 |
| Contingency, about 15% | 6,000 |
| **Total** | **46,000** |

Running costs after launch are low because the game runs in the host's browser: Apple Developer Program, static hosting plus a small signalling and relay service on AWS, analytics.

## Milestones

1. **Prototype, 8 weeks.** One room, one class, desktop host on the TV, 10 phones joining in the browser. Gate: controls feel immediate on home Wi-Fi and a 4-player test is fun.
2. **Vertical slice, 3 months.** One biome, 2 classes, loot, one boss, phone inventory. Gate: testers ask to play a second run.
3. **Alpha, 4 months.** Full run loop, 4 classes, meta progression, all on the desktop host with browser controllers. Gate: a 10-player session holds 60 fps on a mid-range laptop and on one tested smart TV browser.
4. **Beta, 3 months.** All content and localisation, then the Xcode phase: the iPhone controller app with its Swift shell, StoreKit, iCloud backup, public TestFlight. Gate: crash-free sessions above 99%, store review passed.
5. **Launch.** Web app and iPhone controller on the same day.

Total: about 12 to 14 months from start to launch.

## Success measures for year one

- Share of sessions with 4 or more players
- Free-to-full-game conversion among hosts
- Guests who later host their own session
- Runs per host per month
