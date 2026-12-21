# Spend caps and ledger

The agent must stay inside these caps and record every paid batch. Caps are set by the owner; the agent may lower its own usage but never raise a cap.

| Service | Cap | Notes |
| --- | --- | --- |
| PixelLab | The smallest paid subscription, and nothing beyond what it includes (owner, 2026-12-21) | No top-ups and no upgrade without the owner. The plan's price and included credits are not recorded yet: the agent could not reach pixellab.ai on 2026-12-21. Read the current plan and credit balance before the first batch, record them here, and estimate cost before every batch |
| fal.ai | 20 EUR per calendar month | Images, sound effects, music and speech (use widened on 2026-12-21 with D18; the amount is unchanged) |
| AWS | 0 EUR until the owner connects an account and sets a cap | |
| Anything else paid | 0 EUR | Open a `needs-human` issue |

Model usage for the agent itself is limited by the workflow: schedule, `timeout-minutes` and `--max-turns` in `.github/workflows/drive.yml`.

## Ledger

| Date | Service | Calls | Estimated cost | Task |
| --- | --- | --- | --- | --- |
