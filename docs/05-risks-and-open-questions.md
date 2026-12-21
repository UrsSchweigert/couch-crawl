# Risks and open questions

## Risks

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Weaker differentiation | The first plan (10 phones, one TV) had little direct competition; an online browser ARPG competes with established games | Lean on no install, no guest account, one purchase per group; test the pitch with real groups at the prototype gate |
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
| Built-in voice chat | Not built; players use their own voice tool |
| Which browsers to support | Current Chrome, Edge, Firefox and Safari on desktop |
| In-App Purchase only, or also web payment | In-App Purchase only |
| Can a session be hosted without the admin app (browser-only trial)? | No; the admin app is always needed to host |
| Player accounts and cloud saves | None; profiles live in each browser |
| Do cosmetic packs dress only the admin's hero or the whole session? | The admin's hero only |
| May the simulation move to a server later if host-in-browser proves too fragile? | No; D8 stands |

## Sources

- [Phaser on GitHub](https://github.com/phaserjs/phaser)
- [PixelLab API reference](https://api.pixellab.ai/v2/llms.txt), [PixelLab API pricing](https://www.pixellab.ai/pixellab-api), [PixelLab MCP server](https://www.pixellab.ai/mcp)
- [Apple: App Store Small Business Program](https://developer.apple.com/app-store/small-business-program/), [Apple Newsroom: changes for apps in the EU, August 2026](https://www.apple.com/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union/)
- [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions)
