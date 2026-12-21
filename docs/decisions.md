# Locked decisions

These were made by the owner. The agent must not change them. If one blocks progress, open a `needs-human` issue and work on something else.

| ID | Decision | Consequence |
| --- | --- | --- |
| D1 | The game is a web app. Every player plays in a desktop browser on their own computer, with their own view. | No shared screen, no TV mode, no console or desktop installer. |
| D2 | Each session has one admin: the paying team lead. The admin plays on a computer like everyone else and controls the session from admin controls on their phone. The admin controls are a web client: usable as a web page, and packaged with Capacitor for the App Store and Google Play. | Built and tested as a web page first, packaged in Beta. Hosting never requires the app. Other players never need a phone. |
| D3 | TypeScript with Phaser 4. No Unity. | No engine that needs an editor. |
| D4 | Up to 10 players per session, playing online from anywhere. | Every system is designed and tested for 10 clients over the internet. |
| D5 | Isometric action RPG roguelike with Diablo-like mechanics, original names and art. | Never copy names, text, art or UI from another game. |
| D6 | Pixel art, generated with PixelLab and fal.ai. | Art comes from the manifest pipeline, within the spend cap. |
| D7 | Everything is tested as web clients first. Capacitor packaging, Xcode and Android builds, and real payments come last. | No native projects and no real payment before the Beta milestone. Fake store until then. |
| D8 | Backend on AWS. The simulation runs on a game server on AWS, which is the authority for the session. | Every player's tab, the team lead's included, is a client. No session depends on anyone's laptop. |
| D9 | Voice chat is built into the game, in each player's browser. No video chat. | A team needs no separate call. The microphone is optional per player; nothing is recorded. Voice runs through a media server on AWS. |
| D10 | The team lead pays, the team plays free. No ads, loot boxes, pay-to-win, energy timers or subscription. | See monetization. |
| D11 | All automation runs in GitHub Actions. | Nothing may depend on the owner's computer. |
| D12 | The repository is public. | No secrets, keys, personal data or private notes in the repo, issues or logs. |
| D13 | Each player has their own camera that follows their own hero. Heroes can be anywhere on the floor. | No leash, no shared camera. Enemy scaling follows the heroes near each pack, not the whole party. |
| D14 | The market is team building for distributed teams. Buyers are lower and middle management in large corporations. | Players are colleagues on work laptops, many of them not gamers. See the business proposal. |
| D15 | The product is one paid session: 150 EUR per session, all content included. Nothing else is sold. A trial session of 1 hour for 2 people is free. | No content gating, no cosmetic packs, no expansions. Limits are enforced on the game server. |
| D16 | Payment works both as In-App Purchase in the admin app and as web payment by card with an invoice. | Two purchase routes behind one `Store` interface; purchased sessions are credits on the team lead's account. |
| D17 | Only the team lead has an account (email sign-in). Team members join by link with a name. | No personal data of team members is stored beyond the session. |

Decisions the agent makes itself are recorded in `ops/DECISIONS.md`.

## Revision history

**2026-12-21, premise change by the owner, in one working session.**

The old premise was a couch game: one web host on a TV and up to 10 iPhones as controllers, sold once to the host for 17.99 EUR, with the simulation in the host's browser. The owner replaced it step by step:

1. Players play in a browser on their own computers, online; one paying admin plays on a computer and has the admin controls on a phone; Capacitor app, tested on the web, shipped on iOS and Google Play (D1, D2, D4, D7).
2. The market is team building for distributed teams (D14).
3. Voice and video chat are built in (D9); later the same day reduced to voice only, to cut running cost, load on weak laptops and data protection concerns.
4. Per-session price of 150 EUR (first set at about 99 EUR), free trial of 1 hour for 2 people, nothing else sold (D15); both payment routes (D16); hosting also works from the browser without the app (D2); the simulation moves to a server on AWS (D8, reversing the old "never in the cloud"); accounts for the team lead only (D17).

Derived by the agent and open to correction: D13 as a camera per player; the details listed as defaults in `ops/QUESTIONS.md`.
