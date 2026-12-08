# Decision log

Decisions made by the agent (or during setup). Newest first. One or two lines each: what, why, how to undo. Owner decisions live in `docs/decisions.md`.

| Date | Decision | Why | Undo cost |
| --- | --- | --- | --- |
| 2026-12-08 | npm workspaces, packages consumed as TypeScript source (no build step for libraries) | Fewest moving parts; Vite and Vitest compile on the fly | Low |
| 2026-12-08 | Input packet is 16 bytes: version, buttons u16, seq u32, stick as two f32 | Matches the system design; room for 16 buttons | Low |
| 2026-12-08 | mulberry32 as the seeded RNG | Tiny, fast, good enough for gameplay; state fits a u32 for save and hash | Low |
| 2026-12-08 | The agent commits locally; the workflow re-runs the check and pushes | A failing run can never break `main` | Low |
| 2026-12-08 | Playtest builds go to GitHub Pages until AWS is connected | Free HTTPS with no account setup | Low |
| 2026-12-08 | Development transport is `BroadcastChannel`, then WebRTC | Lets the prototype be played and tested before any server exists | Low |
