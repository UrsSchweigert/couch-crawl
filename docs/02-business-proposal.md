# Business proposal

All budget figures, prices and scenarios in this file are planning assumptions, not quotes or forecasts. This is not legal or financial advice.

## Opportunity

Online action RPGs ask every player to buy, install and create an account before the first fight. That is a high bar for a mixed group of friends, colleagues or family. Here a group of up to 10 plays within a minute: one person pays and runs the session, everyone else opens a link in a browser.

This changed on 2026-12-21. The first plan was a couch game with phones as controllers on one TV; it had little direct competition at that scale. The new plan is simpler to build and reaches groups that are not in one room, but it competes with established online action RPGs and with free browser games. The case now rests on three things: no install, no account for guests, and one purchase for the whole group.

## Target audience

- **Primary: admins.** Adults 25 to 45 who played Diablo-style games and now organise game evenings for friends who live elsewhere, or for a team at work. They buy.
- **Secondary: guests.** Friends, partners, colleagues and older children with any laptop or desktop computer. They play free and become admins later.
- **Occasions.** Online game nights, remote team socials, family weekends across households.

Guests need a computer with a current browser, a keyboard and a mouse. The admin also needs an iPhone or Android phone.

## Competitors and positioning

| Product | What it is | Players | Gap this game fills |
| --- | --- | --- | --- |
| Diablo-style ARPGs on PC and console | Full action RPGs, bought and installed per player | Usually up to 4 | No install, no purchase for guests, 10 players |
| Free browser multiplayer games | Instant-join arena and survival games | Many | Real build depth, co-op runs with a beginning and an end, private sessions |
| Co-op roguelikes on PC stores | Run-based co-op, bought per player | Usually up to 4 | One purchase for the group, larger parties |
| Party game packs | Join-by-code trivia and drawing games, one buyer | 8 or more | Real gameplay depth and progression |

Positioning line: *the dungeon crawler your whole group can play tonight: one link, no install, one of you pays.*

## Go-to-market

1. **Online playtests by link** from the vertical slice onward. Ten-player sessions produce the video footage that sells the concept.
2. **Short video.** Clips of a ten-player run, recorded from the players' screens.
3. **Creators.** Send early builds to co-op and roguelike channels; a streamer can admin a session and invite viewers by link.
4. **Built-in virality.** Every session exposes up to nine guests to the game with no barrier; each can host their own session by installing the admin app.
5. **Store presence.** Only the admin app is in the App Store and Google Play, so store featuring is unlikely. Discovery comes from links, not from stores.

## Team

| Role | Share | Covers |
| --- | --- | --- |
| Developer and designer | Full time (AI-driven, see CLAUDE.md) | Game, admin app, networking, game design |
| Pixel artist | Contract | Style guide, cleanup of generated sprites, key art |
| UI/UX designer | Contract | Game HUD and overlays, admin app screens |
| Audio | Contract | Music, sound effects |
| QA and playtest host | Part time | Multi-device testing, party sessions |

## Budget (lean plan, EUR)

| Item | Amount |
| --- | --- |
| Pixel art generation: PixelLab and fal.ai plans and credits | 1,000 |
| Pixel artist: style guide, cleanup pass, key art | 5,000 |
| UI/UX design | 8,000 |
| Music and sound | 7,000 |
| Test devices (an older iPhone, an Android phone, a low-end laptop) | 3,000 |
| Tools, licences, asset store | 4,000 |
| Localisation, legal (name and IP check), store assets | 4,000 |
| Launch marketing (trailer, creators) | 8,000 |
| Contingency, about 15% | 6,000 |
| **Total** | **46,000** |

Running costs after launch: Apple Developer Program and Google Play registration, static hosting, the purchase check and the relay service on AWS, analytics. The simulation runs in the admin's browser, so there are no game servers. The relay carries all session traffic until direct connections exist, so its cost grows with play time; it has not been estimated yet.

The budget has not been re-estimated for the new premise. Test devices cost less than planned; the second store adds some work.

## Milestones

1. **Prototype, 8 weeks.** One room, one class, 10 players each in their own browser, admin page on a phone. Gate: controls feel immediate for remote players and a 4-player online test is fun.
2. **Vertical slice, 3 months.** One biome, 2 classes, loot, one boss, inventory overlay. Gate: testers ask to play a second run.
3. **Alpha, 4 months.** Full run loop, 4 classes, meta progression, direct connections. Gate: a 10-player online session holds 60 fps on a mid-range laptop for host and clients.
4. **Beta, 3 months.** All content and localisation, then the packaging phase: the admin app as a Capacitor app for iPhone and Android with store purchases, TestFlight and Play testing. Gate: crash-free sessions above 99%, both store reviews passed.
5. **Launch.** Web game and admin app on the same day.

Total: about 12 to 14 months from start to launch. This estimate is carried over from the first plan and has not been redone.

## Success measures for year one

- Share of sessions with 4 or more players
- Free-to-full-game conversion among admins
- Guests who later run their own session
- Runs per admin per month
