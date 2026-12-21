# Locked decisions

These were made by the owner. The agent must not change them. If one blocks progress, open a `needs-human` issue and work on something else.

| ID | Decision | Consequence |
| --- | --- | --- |
| D1 | The game is a web app. Every player plays in a desktop browser on their own computer, with their own view. | No shared screen, no TV mode, no console or desktop installer. |
| D2 | Each session has one admin: the paying player. The admin plays on a computer like everyone else and controls the session from an admin app on their phone. The admin app is a web client packaged with Capacitor for the App Store and Google Play. | The admin app is built and tested as a web page first and packaged in Beta. Other players never need a phone. |
| D3 | TypeScript with Phaser 4. No Unity. | No engine that needs an editor. |
| D4 | Up to 10 players per session, playing online from anywhere. | Every system is designed and tested for 10 clients over the internet. |
| D5 | Isometric action RPG roguelike with Diablo-like mechanics, original names and art. | Never copy names, text, art or UI from another game. |
| D6 | Pixel art, generated with PixelLab and fal.ai. | Art comes from the manifest pipeline, within the spend cap. |
| D7 | Everything is tested as web clients first. Capacitor packaging, Xcode and Android builds, and real payments come last. | No native projects and no real store before the Beta milestone. Fake store until then. |
| D8 | Backend on AWS. The simulation never runs in the cloud. | The simulation runs in the admin's game tab (host-authoritative). Other players are clients of that tab. |
| D9 | Voice chat and video chat are built into the game, in each player's browser. | A team needs no separate video call. Microphone and camera are optional per player; nothing is recorded. Media runs through a media server on AWS. |
| D10 | One buys, all play: the admin pays, guests play free. No ads, loot boxes, pay-to-win, energy timers or launch subscription. | See monetization. |
| D11 | All automation runs in GitHub Actions. | Nothing may depend on the owner's computer. |
| D12 | The repository is public. | No secrets, keys, personal data or private notes in the repo, issues or logs. |
| D13 | Each player has their own camera that follows their own hero. Heroes can be anywhere on the floor. | No leash, no shared camera. Enemy scaling follows the heroes near each pack, not the whole party. |

Decisions the agent makes itself are recorded in `ops/DECISIONS.md`.

## Revision history

**2026-12-21, premise change by the owner.** The old premise was a couch game: one web host on a TV and up to 10 iPhones as controllers. The owner replaced it with: players play in a browser on their own computers, online from anywhere; one paying admin plays on a computer and has the admin controls on a phone; the admin app is a Capacitor app, tested on the web, shipped on iOS and Google Play.

- Stated by the owner: D1, D2, D4 and D7 as written above.
- Stated by the owner later the same day: the market is team building for distributed teams (see the business proposal), and D9: voice and video chat are built in.
- Derived from the new premise and open to correction by the owner: D8 keeps "no simulation in the cloud" by making the admin's game tab the authority; D13 becomes a camera per player; hosting a session always needs the admin app (question Q10).
