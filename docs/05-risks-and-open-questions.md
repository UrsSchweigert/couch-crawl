# Risks and open questions

## Risks

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Game too hard for non-gamers | Many team members never play action games and use a trackpad; a frustrated colleague spoils the event | Keyboard-only scheme with aim assist, relaxed default difficulty, guided first minute; test with non-gamers at every gate |
| Company networks and laptops | Proxies and firewalls block unusual traffic; old or locked-down browsers; weak graphics hardware | Relay over standard HTTPS WebSockets on port 443 as the permanent fallback, light pixel art, a connection test page for the team lead (built, #124; not yet tried in a real company network) |
| Tone unsuitable for work | Combat and dark fantasy can put off colleagues or HR | No gore or horror, humorous tone, original art reviewed for workplace fit |
| Payment on the web only (D16) | It needs a payment account, a legal entity, invoices without VAT (§ 19 UStG); the stores may object to an app for sessions that are paid for elsewhere | Owner sets up the payment account; the app sells nothing, shows no prices and links to no checkout; read both stores' rules before Beta (done 2026-12-25 for #89: Apple's 3.1.3(f) allows free companion apps without purchases or calls to purchase); in a store that refuses, the web page does the same |
| Corporate data protection | Works councils and IT security ask what data is collected | No video, no recording (up to ten still pictures of the game without names, which the team lead can switch off, D17), text chat passed on but never stored or logged, no accounts for team members, voice only forwarded, minimal telemetry, a one-page data statement for team leads |
| Voice chat on company networks | Firewalls can block voice traffic; a failed call spoils the event | Fallback to TLS on port 443, microphone and connection check before joining, test on real company networks from the vertical slice on; the team can fall back to its usual call |
| Cost per session | Each session uses game server time and a little voice traffic, and free trials cost too | Trial limited to 2 people and 1 hour, each confirmed by the owner, estimate cost per session in the vertical slice, AWS spend cap |
| Unproven demand | Team building is a new market for this game; no team lead has been asked yet | Pilot sessions with real teams before the vertical slice is finished |
| Team-building value is thin | A dungeon run alone may feel like "just a game" to a buyer | Role dependence, shared goals, end-of-run team summary as a talking point |
| Latency over the internet | Every player sees the server's world late; action combat can feel soft, more so for colleagues far from the server region | Client prediction for own movement, interpolation, aim assist; test with simulated latency in CI; choose the server region near the team |
| Server failure during a paid event | A crash or bad deploy ruins an event the team lead paid for and scheduled | Session state saved at each floor, automatic return of the credit, no deploys onto running sessions, monitoring |
| Readability with 10 players | The screen becomes noise | Colour rings, effect budgets per player; design 4-player first |
| Content cost | ARPGs need many enemies, items and effects, all inside small monthly generation caps | Procedural generation, code-made effects and sounds first, batches spread over months, a tight scope table |
| Dispute over a late cancellation | From 24 hours before the start a paid session brings nothing back, and after 14 days only 80% as money (#115), but there are no written terms of sale; a customer may not accept that | Said before the request, in the mails, on the account page, at the second tap and on the website, and the service refuses to take anything from a page that did not say it; the owner can give a credit by hand; a lawyer looks at the rule and at terms of sale (`ops/HUMAN_TODO.md`) |
| Revenue below break-even | About 96 paid sessions of full teams (about 128 with an equal mix of group sizes) are needed to cover the budget, before running costs and agent usage; demand is unproven | Pilot sessions early, price test, new content so teams book again |
| Similarity to Diablo | Too-close naming or art invites legal trouble | Original world, names and art; legal check before naming |
| Generated assets: rights | Commercial-use terms differ per tool, and copyright protection of purely generated art, sound and music is unverified | Owner checks the terms of each tool before launch; prefer tools with clear commercial terms; original designs |
| Generated assets: quality | No artist or sound designer reviews the result; the agent can view images but cannot hear audio | Style lock, cleanup scripts, technical checks in CI, a gallery page for the owner, human sessions at the gates |
| Store review | An admin app that is mostly web content and controls a game played elsewhere may be questioned | Clear app value: session control, notifications; the web page works without the app in any case |
| Agent on the owner's computer | The agent has a terminal on the owner's machine, not a disposable cloud runner; a mistake can touch files outside the repository | Run it in a dedicated clone, watch the first sessions, permission prompts for commands outside the allow list, keys outside the repository, `scripts/ship.sh` as the only way to `main` |
| Progress depends on the owner | Work happens only while the owner runs sessions | Short, frequent sessions; each one ships its work at the end |
| Autonomous agent drift | An unattended agent can build the wrong thing well | Locked decisions, milestone gates, small commits, test gate before every push |

## Open questions (owner decides)

Each has a default the agent uses until the owner answers. See `ops/QUESTIONS.md` for the live list.

| Question | Default until answered |
| --- | --- |
| Final name (answered 2026-12-24: Wickwardens, #88) | "Wickwardens" wherever people outside the project see it; internal names stay |
| Which browsers to support | Current Chrome, Edge and Safari on desktop; not Firefox (the owner, 2026-12-27) |
| Trial, session length and refunds | Trial as often as asked, each confirmed by the owner (answered 2026-12-24); a paid session is valid 4 hours from its start; a session lost through our fault returns the credit; cancelling a paid session: everything within 14 days, then 80% as money or a credit, from 48 hours before the start a credit, from 24 hours nothing (answered 2026-12-26, #115) |

## Sources

- [Phaser on GitHub](https://github.com/phaserjs/phaser)
- [PixelLab API reference](https://api.pixellab.ai/v2/llms.txt), [PixelLab API pricing](https://www.pixellab.ai/pixellab-api), [PixelLab MCP server](https://www.pixellab.ai/mcp)
- [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions)
