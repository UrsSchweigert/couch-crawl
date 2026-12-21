# Things only the owner can do

The agent keeps this list current. Nothing here blocks M0 except the first group.

## Needed now (about 10 minutes, all in the browser)

- [ ] Install the [Claude GitHub App](https://github.com/apps/claude) on this repository
- [ ] Add one model credential as a repository secret (Settings, Secrets and variables, Actions):
  - `ANTHROPIC_API_KEY` from the Claude Console, or
  - `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token` (uses a Claude subscription)
- [ ] Enable GitHub Pages: Settings, Pages, Source: GitHub Actions
- [ ] Recommended: add a secret `AGENT_PUSH_TOKEN`, a fine-grained personal access token for this repository only with Contents and Workflows set to read and write. Without it the agent cannot change files in `.github/workflows/`, and its pushes do not trigger the CI workflow (the drive workflow still runs the same checks itself).
- [ ] Start the first run: Actions, "Drive (autonomous agent)", Run workflow

## Needed for art (before task M1-13)

- [ ] Add repository secrets `PIXELLAB_API_KEY` and `FAL_KEY`
- [ ] Confirm the monthly art spend cap in `ops/SPEND.md`
- [ ] Check the commercial-use terms of PixelLab and fal.ai for a paid game

## Needed for online play between computers (before the M1 gate)

- [ ] AWS account and a role for GitHub Actions (OIDC), plus an AWS spend cap in `ops/SPEND.md`; sessions between real computers (M1 gate) and voice and video (M2) cannot be tested without it. The agent will open an issue with exact steps when it gets there.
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
- Steer the agent: open an issue (optionally labelled `direction`), or comment `@claude ...` on any issue for an immediate one-off run
- Change cadence: edit the `cron` line in `.github/workflows/drive.yml`
