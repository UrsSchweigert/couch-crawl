# Locked decisions

These were made by the owner. The agent must not change them. If one blocks progress, open a `needs-human` issue and work on something else.

| ID | Decision | Consequence |
| --- | --- | --- |
| D1 | The host is a web app shown on the TV. No Apple TV app. | No tvOS code, ever. |
| D2 | Controllers are iPhone apps. During development the controller is a web client in a browser. | The controller is built as a web client and wrapped in a Swift shell in Beta. |
| D3 | TypeScript with Phaser 4. No Unity. | No engine that needs an editor. |
| D4 | Up to 10 players on one shared screen. | Every system is designed and tested for 10. |
| D5 | Isometric action RPG roguelike with Diablo-like mechanics, original names and art. | Never copy names, text, art or UI from another game. |
| D6 | Pixel art, generated with PixelLab and fal.ai. | Art comes from the manifest pipeline, within the spend cap. |
| D7 | Everything is tested with non-iOS clients first. Xcode, the iPhone app and real payments come last. | No Swift before the Beta milestone. Fake store until then. |
| D8 | Backend on AWS. The simulation never runs in the cloud. | Host-authoritative simulation in the browser tab. |
| D9 | Voice chat through the phones; game audio through the TV. | See system design for routing. |
| D10 | One buys, all play. No ads, loot boxes, pay-to-win, energy timers or launch subscription. | See monetization. |
| D11 | All automation runs in GitHub Actions. | Nothing may depend on the owner's computer. |
| D12 | The repository is public. | No secrets, keys, personal data or private notes in the repo, issues or logs. |
| D13 | Heroes can be anywhere on the floor while sharing one screen. The camera zooms out freely to a readable limit, then uses inset windows for far-away groups, then a map-style overview. | No leash. Enemy scaling follows the heroes near each pack, not the whole party. |

Decisions the agent makes itself are recorded in `ops/DECISIONS.md`.
