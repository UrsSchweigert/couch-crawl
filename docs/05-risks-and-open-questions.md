# Risks and open questions

## Risks

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Touch controls without looking | A glass screen has no tactile buttons; action combat may feel imprecise | Few large zones, floating stick, aim assist, haptics; test early in the prototype |
| Latency on real home Wi-Fi | Ten phones on a busy router can stutter | Tiny input packets, measure on several routers, relay only as fallback |
| Readability with 10 players | The screen becomes noise | Colour rings, zoom rules, effect budgets per player; design 4-player first |
| TV browser performance | Smart TV browsers are slow and vary widely | Recommend a laptop or console browser, publish a tested TV list, keep pixel art light |
| Content cost | ARPGs need many enemies, items and effects | Procedural generation, generated art, a tight scope table |
| Revenue below break-even | The cautious scenario does not recover costs in year one | Cosmetics, expansions, lean budget, web link sharing |
| Similarity to Diablo | Too-close naming or art invites legal trouble | Original world, names and art; legal check before naming |
| Generated art | Commercial-use terms and copyright protection of purely generated art are unverified | Owner checks terms; human cleanup pass; original designs |
| App Review | A controller that is mostly web content may be rejected | Clear native value: purchases, haptics, voice |
| Autonomous agent drift | An unattended agent can build the wrong thing well | Locked decisions, milestone gates, small commits, test gate before every push |

## Open questions (owner decides)

Each has a default the agent uses until the owner answers. See `ops/QUESTIONS.md` for the live list.

| Question | Default until answered |
| --- | --- |
| Final name; "Couch Crawl" is a placeholder | Keep the placeholder; keep the name in one constant |
| Pixel art tile size and palette | 32 px isometric tiles, 32-colour palette |
| Voice chat only between rooms, or also inside one room | Between rooms only |
| Remote play in 1.0 or later | Later; do not build |
| Android or browser controllers supported officially | Not for 1.0; do not break the browser controller |
| App Clip for instant join | Decide in Beta |
| Oldest iPhone and which TV browsers to support | iPhone with iOS 17; Chrome, Safari, Edge on desktop |
| In-App Purchase only, or also web payment | In-App Purchase only |

## Sources

- [Xbox Wire on Sunderfolk](https://news.xbox.com/en-us/2025/04/23/sunderfolk-mobile-integration-redefines-xbox-co-op/), [Xbox store listing](https://www.xbox.com/games/store/Sunderfolk/9NKT0W32RM3K)
- [AirConsole on the App Store](https://apps.apple.com/app/id1017688554)
- [Phaser on GitHub](https://github.com/phaserjs/phaser)
- [PixelLab API reference](https://api.pixellab.ai/v2/llms.txt), [PixelLab API pricing](https://www.pixellab.ai/pixellab-api), [PixelLab MCP server](https://www.pixellab.ai/mcp)
- [Apple: App Store Small Business Program](https://developer.apple.com/app-store/small-business-program/), [Apple Newsroom: changes for apps in the EU, August 2026](https://www.apple.com/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union/)
- [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions)
