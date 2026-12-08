# Spend caps and ledger

The agent must stay inside these caps and record every paid batch. Caps are set by the owner; the agent may lower its own usage but never raise a cap.

| Service | Cap | Notes |
| --- | --- | --- |
| PixelLab | 30 EUR per calendar month | Estimate cost before a batch from the current price list |
| fal.ai | 20 EUR per calendar month | Key art and conversions only |
| AWS | 0 EUR until the owner connects an account and sets a cap | |
| Anything else paid | 0 EUR | Open a `needs-human` issue |

Model usage for the agent itself is limited by the workflow: schedule, `timeout-minutes` and `--max-turns` in `.github/workflows/drive.yml`.

## Ledger

| Date | Service | Calls | Estimated cost | Task |
| --- | --- | --- | --- | --- |
