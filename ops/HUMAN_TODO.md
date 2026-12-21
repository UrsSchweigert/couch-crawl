# Things only the owner can do

The agent keeps this list current. Nothing here blocks M0 except the first group.

## Needed now (about 10 minutes, all in the browser)

- [ ] Install the [Claude GitHub App](https://github.com/apps/claude) on this repository
- [x] Add one model credential as a repository secret (owner reported `CLAUDE_CODE_OAUTH_TOKEN` added on 2026-12-21) (Settings, Secrets and variables, Actions):
  - `ANTHROPIC_API_KEY` from the Claude Console, or
  - `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token` (uses a Claude subscription)
- [ ] Enable GitHub Pages: Settings, Pages, Source: GitHub Actions
- [ ] Recommended, needed for task M0-08 (issue #4): add a secret `AGENT_PUSH_TOKEN`, a fine-grained personal access token for this repository only with Contents and Workflows set to read and write. Without it the agent cannot change files in `.github/workflows/`, and its pushes do not trigger the CI workflow (the drive workflow still runs the same checks itself).
- [ ] Start the first run: Actions, "Drive (autonomous agent)", Run workflow

## Needed for generated assets (before task M1-16, issue #20)

- [ ] Subscribe to the smallest paid PixelLab plan and check that it includes API access (question Q20)
- [x] Add repository secrets `PIXELLAB_API_KEY` and `FAL_KEY` (owner reported both added on 2026-12-21)
- [ ] Confirm or raise the monthly caps in `ops/SPEND.md`. They now have to cover sound, music and speech as well as art; at 30 and 20 EUR per month the full content takes many months
- [ ] Look at and listen to the asset gallery on the playtest site from time to time; the agent cannot judge audio by ear
- [ ] Check the commercial-use terms of PixelLab and of each fal.ai model used (image, sound, music, speech) for a paid product

## Needed for online play between computers (before the M1 gate)

- [ ] AWS account and a role for GitHub Actions (OIDC), plus an AWS spend cap in `ops/SPEND.md`; sessions between real computers (M1 gate) and voice chat (M2) cannot be tested without it. The agent will open an issue with exact steps when it gets there.
- [ ] Optional: a domain name

## Needed for human gates

- [ ] M1: one 4-player and one 10-player online session with the playtest URL, players in different households; report in the gate issue

## Needed in Beta

- [ ] Web payment: a legal entity that can issue invoices, an account with a payment provider, VAT set-up; keys as secrets
- [ ] Read the App Store and Google Play rules on selling session credits that are also sold on the web
- [ ] App Store Connect: app record, API key, signing certificate as secrets
- [ ] Google Play Console: developer account, app record, service account key and upload key as secrets
- [ ] Trademark and name check, privacy policy, store texts review

## Controls

- Pause the agent: Settings, Secrets and variables, Actions, Variables: set `AGENT_PAUSED` to `true`
- Steer the agent: comment on or edit a `task` issue, open an issue labelled `direction`, or comment `@claude ...` on any issue for an immediate one-off run
- See the backlog: the Issues tab, filtered by the label `task` and a milestone
- Change cadence: edit the `cron` line in `.github/workflows/drive.yml`
