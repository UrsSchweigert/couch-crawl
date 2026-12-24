# Business proposal

All budget figures, prices and scenarios in this file are planning assumptions, not quotes or forecasts. This is not legal or financial advice.

## Opportunity

Distributed teams in large companies rarely meet in person, and their team leads look for something to do together online that is more than a quiz in a video call. Most online team events need a booked facilitator, a per-head budget and a date weeks ahead. Here a team lead starts a 90 to 120 minute co-op dungeon run for up to 10 people the same afternoon: the lead pays 99 to 199 EUR for the session, by group size, and runs it from a phone, everyone else opens a link in the browser on their work laptop. Voice chat is built in, so the game tab is the whole event and no separate call is needed. Nothing is installed, and guests need no account.

The positioning changed twice. The first plan was a couch game with phones as controllers on one TV. On 2026-12-21 the owner changed the premise to an online browser game and then set the market: team building for distributed teams. The game is sold as a team activity, not as a consumer game.

## Target audience

- **Buyers and admins: lower and middle management in large corporations.** Team leads, group leads and department heads with 4 to 10 direct reports spread over several sites or working from home. They have a small budget for team events that they can spend without a procurement process, and they run the session themselves. A session costs 99, 149 or 199 EUR by group size, about 20 to 25 EUR per head, and no VAT is added (§ 19 UStG). A free trial of 1 hour for 2 people lets the team lead check that it works on the company network first.
- **Players: their teams.** Mixed ages and mixed gaming experience, many with none. They play on company laptops, often with a trackpad, inside a company network.
- **Occasions.** Team days, quarterly kick-offs, onboarding of new colleagues, the last hour of a workshop, a regular team social.

What this audience demands from the product:

- **Anyone can play.** A colleague who never plays games must be useful within two minutes.
- **It fits a meeting slot.** The run itself takes 90 to 120 minutes; with joining and a wrap-up a session needs a little over two hours at the most.
- **It rewards cooperation.** Roles, revives and shared goals give a team something to talk about afterwards.
- **It works on a locked-down laptop.** No install, no plugin, no unusual network ports.
- **It is appropriate at work.** Fantasy action without gore, and nothing a team lead has to explain to HR.

## Competitors and positioning

Prices and offers of competitors have not been researched yet; the table describes categories, not specific products.

| Alternative | What it is | Gap this game fills |
| --- | --- | --- |
| Facilitated online team events (escape rooms, workshops, tastings) | Booked in advance, usually paid per participant, run by a host | No booking, no facilitator, one price for the team, start the same day |
| Quiz and party games in a video call | Cheap, instant, one buyer | Real cooperation and roles instead of individual answers |
| Consumer co-op games | Bought and installed per player | No install on work laptops, one purchase by the team lead |
| Team building in person | Travel and a full day | An hour, from any location |

Positioning line: *a team event you can start this afternoon: one link, one hour, ten colleagues, one dungeon.*

## Go-to-market

1. **Pilot sessions with real teams** from the vertical slice onward, found through the owner's network. They give testimonials and footage.
2. **A landing page for team leads** that explains the session in work terms: duration, group size, what the team needs, what it costs, how to expense it.
3. **LinkedIn and word of mouth.** Posts and short clips aimed at team leads; a "run this with your team" link at the end of every session.
4. **Built-in spread.** Every session shows the game to up to nine colleagues, some of whom lead their own teams or move to other teams.
5. **HR and internal-events teams** as a later channel: they recommend formats to managers but buy through procurement, which this plan avoids at first.

## Team

The project is an AI development challenge: everything that can be made by AI is (decision D18).

| Role | Who | Covers |
| --- | --- | --- |
| Developer, designer, artist, sound, writer, translator | The AI agent and its subagents (see CLAUDE.md and `docs/06-asset-generation.md`) | Game, server, admin controls, game design, all assets, texts, marketing material |
| Owner | One person, little time | Accounts, payments, legal sign-off, review of the gallery, pilot contacts |
| Test players | Friends, colleagues, pilot teams | Human sessions at the milestone gates |

## Budget (lean plan, EUR)

Redone on 2026-12-21 for the team-building product with generated assets. All amounts are assumptions; none comes from a quote.

| Item | Amount |
| --- | --- |
| Asset generation: PixelLab and fal.ai credits for art, sound, music, speech | 2,000 |
| Test devices (an older iPhone, an Android phone, a low-end laptop) | 1,500 |
| Tools, licences, store registrations | 1,000 |
| Legal: name and trademark check, terms, privacy and data statement, review of store rules | 4,000 |
| Launch marketing aimed at team leads (landing page reach, LinkedIn) | 8,000 |
| Contingency, about 15% | 2,500 |
| **Total** | **19,000** |

Not in this budget, because nobody has estimated them yet: the model usage of the AI agent over the whole development (question Q9), AWS during development and pilots, and the cost of setting up a company for invoicing if none exists.

The first plan had 46,000 EUR. Most of the difference is the contracted pixel artist, UI designer and audio work (20,000 EUR), now replaced by generation; the rest is smaller device, tool and contingency lines.

Running costs after launch: Apple Developer Program and Google Play registration, static hosting, accounts and payment, and for every session game server time and voice traffic on AWS. Session costs grow with play time and also arise in free trials. They have not been estimated yet; without video they should be small against 99 to 199 EUR per session. No VAT is charged (§ 19 UStG), so covering the budget takes about 96 sessions of full teams, or about 128 with an equal mix of the three group sizes, before running costs and payment fees.


## Milestones

1. **Prototype, 8 weeks.** One room, one class, 10 players each in their own browser, admin page on a phone. Gate: controls feel immediate for remote players and a 4-player online test is fun.
2. **Vertical slice, 3 months.** One biome, 2 classes, loot, one boss, inventory overlay. Gate: testers ask to play a second run.
3. **Alpha, 4 months.** Full run loop, 4 classes, team record, session credits with a fake store. Gate: a 10-player online session holds 60 fps on a typical company laptop, and one server core carries several sessions.
4. **Beta, 3 months.** All content and localisation, then real sign-in and payment (on the web only, by card or invoice, D16) and the admin app as a Capacitor app for iPhone and Android. Gate: crash-free sessions above 99%, both store reviews passed, a real payment made on the web by card and one by invoice.
5. **Launch.** Web game, web payment and admin app on the same day.

Total: about 12 to 14 months from start to launch. This estimate is carried over from the first plan and has not been redone.

## Success measures for year one

- Share of sessions with 4 or more players
- Share of sessions that complete a run
- Teams that play again within three months
- Share of trial sessions that lead to a paid session
- Guests who later run their own session
- Paid sessions per team lead per year
