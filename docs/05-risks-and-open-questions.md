# Risks and open questions

## Risks

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Game too hard for non-gamers | Many team members never play action games and use a trackpad; a frustrated colleague spoils the event | Keyboard-only scheme with aim assist, relaxed default difficulty, guided first minute; test with non-gamers at every gate |
| Company networks and laptops | Proxies and firewalls block unusual traffic; old or locked-down browsers; weak graphics hardware | Relay over standard HTTPS WebSockets on port 443 as the permanent fallback, light pixel art, a connection test page for the team lead |
| Tone unsuitable for work | Combat and dark fantasy can put off colleagues or HR | No gore or horror, humorous tone, original art reviewed for workplace fit |
| Expensing the purchase | A store receipt from a private phone may not be accepted, and company phones may block app installs | Decide the purchase route (Q8) and browser-only hosting (Q10) before Beta |
| Corporate data protection | Works councils and IT security ask what data is collected; live video of employees is sensitive | No accounts, no text chat, no recording, camera optional, media server only forwards, minimal telemetry, a one-page data statement for team leads |
| Voice and video on company networks | Firewalls often block media traffic; a failed call ruins the event | Fallback to TLS on port 443, device and connection check before joining, test on real company networks from the vertical slice on |
| Cost of voice and video | Video traffic for 10 people is paid per hour by us, against a one-time purchase, and free sessions cost too | Low video resolution, estimate cost per session hour before setting the price (Q14), AWS spend cap |
| Video load on weak laptops | Nine video streams next to the game can drop the frame rate | Small tiles, video off automatically under load, voice kept |
| Unproven demand | Team building is a new market for this game; no team lead has been asked yet | Pilot sessions with real teams before the vertical slice is finished |
| Team-building value is thin | A dungeon run alone may feel like "just a game" to a buyer | Role dependence, shared goals, end-of-run team summary as a talking point |
| Latency over the internet | Remote clients see the host's world late; action combat can feel soft | Client prediction for own movement, interpolation, direct connections in Alpha; test with simulated latency in CI |
| Host connection quality | The admin's computer and upload carry the whole session | Small binary snapshots limited to what is near each hero, delta compression, measured upload budget |
| Host tab closes | The session depends on one browser tab; there is no host migration | Saved run state, 2-minute pause and resume, clear warning before closing the tab |
| Relay cost | All traffic passes through AWS until direct connections exist | Measure bytes per session in the prototype; set an AWS cap before deployment |
| Readability with 10 players | The screen becomes noise | Colour rings, effect budgets per player; design 4-player first |
| Admin app friction | Hosting needs a phone app, which slows the first session | Pairing by QR in seconds; free download; question Q10 keeps a browser-only trial open |
| Content cost | ARPGs need many enemies, items and effects | Procedural generation, generated art, a tight scope table |
| Revenue below break-even | The cautious scenario does not recover costs in year one; guests can no longer buy cosmetics | Expansions, lean budget, link sharing; revisit web payment (Q8) |
| Similarity to Diablo | Too-close naming or art invites legal trouble | Original world, names and art; legal check before naming |
| Generated art | Commercial-use terms and copyright protection of purely generated art are unverified | Owner checks terms; human cleanup pass; original designs |
| Store review | An admin app that is mostly web content and unlocks content used outside the app may be questioned | Clear app value: session control and purchases; read both stores' rules before Beta |
| Autonomous agent drift | An unattended agent can build the wrong thing well | Locked decisions, milestone gates, small commits, test gate before every push |

## Open questions (owner decides)

Each has a default the agent uses until the owner answers. See `ops/QUESTIONS.md` for the live list.

| Question | Default until answered |
| --- | --- |
| Final name; "Couch Crawl" is a placeholder and no longer fits | Keep the placeholder; keep the name in one constant |
| Pixel art tile size and palette | 32 px isometric tiles, 32-colour palette |
| Which browsers to support | Current Chrome, Edge, Firefox and Safari on desktop |
| In-App Purchase only, or also web payment | In-App Purchase only |
| Can a session be hosted without the admin app (browser-only trial)? | No; the admin app is always needed to host |
| Price and offer for companies: the price will be significantly higher than 17.99 EUR; amount and model (one-time, per team, per session) are open | No amount in use; the fake store shows a placeholder |
| Player accounts and cloud saves | None; profiles live in each browser |
| Do cosmetic packs dress only the admin's hero or the whole session? | The admin's hero only |
| May the simulation move to a server later if host-in-browser proves too fragile? | No; D8 stands |

## Sources

- [Phaser on GitHub](https://github.com/phaserjs/phaser)
- [PixelLab API reference](https://api.pixellab.ai/v2/llms.txt), [PixelLab API pricing](https://www.pixellab.ai/pixellab-api), [PixelLab MCP server](https://www.pixellab.ai/mcp)
- [Apple: App Store Small Business Program](https://developer.apple.com/app-store/small-business-program/), [Apple Newsroom: changes for apps in the EU, August 2026](https://www.apple.com/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union/)
- [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions)
