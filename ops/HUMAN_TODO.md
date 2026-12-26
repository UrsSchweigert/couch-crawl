# Things only the owner can do

Owner, 2026-12-26: the legal texts (terms, cancellation, privacy, imprint) are accepted as they are for now. The lawyer's check below stays open for later.

The agent keeps this list current. Nothing here blocks M0 except the first group.

## Needed now: running the agent on your computer

- [ ] Install Node 22, the GitHub CLI (log in with `gh auth login`), Claude Code (`claude`, logged in with your Claude account) and Blender
- [ ] Clone the repository into its own folder, used only by the agent
- [ ] Create `~/.config/couch-crawl/env` with `PIXELLAB_API_KEY`, `FAL_KEY` and, if `blender` is not on the path, `BLENDER_PATH` (see `README.md`)
- [ ] Enable GitHub Pages: Settings, Pages, Source: GitHub Actions (the deploy has failed since 2026-12-08 without it)
- [ ] Start the first session: `scripts/agent-start.sh` in that folder, or open the folder in the Claude Desktop app and type `/drive`. Watch the first sessions until you trust what the agent does with your terminal
- [x] GitHub secrets `CLAUDE_CODE_OAUTH_TOKEN`, `PIXELLAB_API_KEY`, `FAL_KEY` (owner reported them added on 2026-12-21). Only the cloud fallback (`drive.yml`, by hand) uses them now

## Needed for generated assets (before task M1-16, issue #20)

- [ ] Subscribe to the smallest paid PixelLab plan and check that it includes API access (question Q20)
- [ ] Confirm or raise the monthly caps in `ops/SPEND.md`. They now have to cover sound, music and speech as well as art; at 30 and 20 EUR per month the full content takes many months
- [ ] Look at and listen to the asset gallery on the playtest site from time to time; the agent cannot judge audio by ear
- [ ] Check the commercial-use terms of PixelLab and of each fal.ai model used (image, sound, music, speech) for a paid product
- [ ] Before the game is sold: confirm that the account that generated the combat sound clips (ElevenLabs through fal.ai, 2026-11-11, `apps/game/public/assets/sfx/README.md`) was on a paid plan that allows commercial use
- [ ] Before the game is sold: confirm that the fal.ai account and the terms of ElevenLabs allow commercial use of the fiend sounds generated on 2026-12-22 (README in `apps/game/public/assets/sfx/`). The ability icons from Ideogram are no longer in the game

## Needed for online play between computers (before the M1 gate)

- [x] AWS account; the agent has the restricted user `crawl-agent` (`infra/aws/`)
- [ ] AWS housekeeping: keep no long-lived root keys, and run `aws logout` when a root session is no longer needed
- [ ] An AWS spend cap in `ops/SPEND.md` (and ideally an AWS budget alert). Sessions between real computers (M1 gate) and voice chat (M2) cannot be tested without it
- [x] A domain name: wickwardens.com, reserved with Route 53 and confirmed
- [ ] After that release: in the operator panel, look through the texts you have changed for "Couch Crawl"; a release does not overwrite them. Also what you entered under "Invoice details"
- [ ] Mail texts (#143): compare old and new before the release. After it, reset the mail texts you have changed in the operator panel if you want the new ones; a release does not overwrite them
- [ ] Switch to wickwardens.com (#87), after the release that contains it is live and at a time without a session: `python3 -I infra/aws/setup_domain.py --check`, then without `--check`, in an admin session (profile `default`). Steps and the way back: `infra/aws/README.md`, "The address"
- [ ] Operator panel (#85): look at the pictures of it before the release. After the release that contains it: `python3 -I infra/aws/setup_replies.py --check`, then without `--check`, then `--check` again, in an admin session; then answer a mail of a booking of your own and look for it in the panel and in your mailbox. Below 0.10 USD a month. Steps and the way back: `infra/aws/README.md`, "Answers to mails"
- [x] Voice chat on AWS (#97): switched on 2026-12-24. The way back: `bash ~/Downloads/wickwardens-voice.sh off`, and then the public texts have to go back too
- [ ] Voice chat (#97), after that: two people with real microphones; once with speakers instead of headsets (echo); once from an office network, best one that blocks calls. If the button says "Voice unavailable" there, note the company's network or proxy
- [ ] Have the paragraphs about voice chat in both privacy texts checked (website and account page); they are live by your word of 2026-12-24, unchecked
- [ ] Personal invitation links (#95): have the new sentences on invitations in both privacy texts checked (website and account page). If you have changed the words of the invitation in the operator panel, "enter a name" there may become "check your name"
- [ ] Mails with team leads (#85): confirm 90 days or name another period, and have the new paragraph in both privacy texts checked

- [ ] How-to guides (#112): read the four PDFs in `services/account/guides` **before** the next release; from then on two of them go with live mails. After it, request a trial with an address of your own and look at the mail
- [ ] For each booking with a host: send the host link and the host's guide yourself (operator panel, "Host link"; wheel, "How-to guides")

## Needed to hear of trouble, and for the backup (#128)

You said yes to both on 2026-12-26. About 0.40 USD a month (`infra/aws/README.md`, "Trouble and backup").

- [x] Yes to the sentence on the backup in both privacy texts (2026-12-26), word for word: "A backup of our database, which nobody uses except to repair a fault, still holds deleted data for up to 35 days." It has to be live before the backup is switched on; the release that contains the script contains it too
- [ ] After the release that contains it, on your Mac, from an up-to-date `main`, in an admin session (profile `default`): `python3 -I infra/aws/setup_watch.py --check`, then without `--check` (20 to 60 minutes, mostly waiting). It switches the backup on, makes the alarm, restores the table once into a second one, compares and deletes that. It grants nobody any right
- [ ] Once more after the fix of 2026-12-26: your first run left the table `crawl-account-rehearsal`, with customer data, because the script did not know its own copy again. From an up-to-date `main`, run it without an option: it says when that table was made and prints the command that deletes it. If that is the time of your first run, use the command, wait a minute and run the script again; it rehearses the backup once more (10 to 40 minutes) and clears up by itself
- [ ] While it runs: press "Confirm subscription" in the mail "AWS Notification - Subscription Confirmation". Then `python3 -I infra/aws/setup_watch.py --sample`
- [ ] Operator panel, Settings, "When something breaks": "Send me a sample". Read `docs/operator-alerts.md` once

## Needed for Stripe (#90, test mode only: no real money)

In this order. Switch it on only while no real customer has to pay: they would get test invoices.

- [ ] Release service and pages together. Nothing changes by that alone
- [ ] Send your own invoices for sessions that are already paid: afterwards the panel makes no new ones
- [ ] Operator panel, wheel, "Invoice details": name, address and tax number. Without them no paid session can be confirmed
- [ ] Stripe's dashboard, in test mode (sandbox): your business details; invoice numbers one after another for the whole account, not for each customer; cards switched on. Leave bank transfer and direct debit off: every invoice offers cards only, because a transfer that arrives late would get lost (`docs/specs/stripe.md`, "Cards only", says what is missing)
- [ ] There, under Developers, API keys: a restricted key with "Write" for Customers and Invoices and "Read" for Payment Intents, Charges, Disputes and Balance. Keep keys out of chats, mails and the repository
- [ ] In an admin session: `python3 -I infra/aws/setup_stripe.py --check`, then without `--check`, then `--check` again (`infra/aws/README.md`, "Payments")
- [ ] Try it: request a paid session with an address of your own, confirm it, pay with the test card 4242 4242 4242 4242, look at the line in the panel and at the invoice; refund it in Stripe and look again. This is the first time the code meets the real Stripe
- [ ] Have the paragraphs about Stripe in both privacy texts (website, account page) and the sentence in the terms checked. They are public from the release on, worded as "if we send you to Stripe to pay"
- [ ] Ask your tax adviser, with a sample of Stripe's invoice: is it complete with the § 19 note; may you go without e-invoices (Stripe writes none); what is needed when a paid session moves to another day, when money goes back, and when a credit pays; how long to keep what
- [ ] Look up Stripe's prices for your account (cards, invoices): `docs/specs/stripe.md` has them second-hand
- [ ] Going live is a decision of its own and needs a change of the code

## Needed for invoices

- [x] Yes to backups of the account table (2026-12-26). Switched on by the script under "Needed to hear of trouble", below

- [ ] Have the privacy note checked (account page, "Privacy"; and the site's privacy text) and the imprint link

- [ ] Have the text about pictures checked too (#66; same two places), and whether the thank-you mail with its question for feedback may be sent without consent: German law (§ 7 UWG) may treat it as advertising
- [ ] Switch pictures on for AWS (#66), after the release that contains them, from an up-to-date `main` after `npm ci`. Until then none are taken. First `python3 -I infra/aws/setup_cloud.py --profile <admin profile>`, then `python3 -I infra/aws/create.py --account`; the second also puts the pages and the function of that checkout live. Check with `--check` on both
- [ ] Enter "Replies to mails go to" under "Invoice details" in the operator panel: without it the thank-you mail cannot be sent

- [ ] Before the first real invoice: have a tax adviser check a sample (operator panel, preview), the § 19 wording, the number scheme and how long invoices and billing data are kept
- [ ] Fill in "Invoice details" in the operator panel
- [ ] Say yes or no to downloading the free e-invoice validator (Mustang-CLI 2.27.0, about 60 MB, from Maven Central) so that `tools/invoice/validate.sh` can be run; until then the e-invoices are not checked against the official EN 16931 and PDF/A-3 rules

- [ ] Before the first paid session: have a lawyer look at the cancellation rule (#115: the four steps in `docs/specs/accounts-booking.md`; that there is no statutory right of withdrawal, § 312g (2) no. 9 BGB; the flat-rate fee and the sentence that a lower loss may be shown, § 309 no. 5 BGB; never call our 14 days "Widerruf"; the words on the account page, in the mails and on the website) and say what written terms of sale are needed. There are none, and the agent has written none

## Needed for invitation mails (#52)

- [ ] Read the text for AWS in `infra/aws/setup_mail.py` (`USE_CASE`), which speaks for you, and give the go-ahead to run that script once as admin
- [ ] Answer AWS if they ask back about leaving the SES test mode; they write to the account's own address

## Needed once: frame rate on a weak laptop (M1-10a)

- [ ] On a laptop with integrated graphics, such as a typical company laptop, open https://ursschweigert.github.io/couch-crawl/?stress in a full-screen window, wait 20 seconds and note the line "lighting ... frame ... ms". Press L and note it again. Write both lines and the laptop model in an issue labelled `answer`

## Needed for human gates

- [ ] M1: one 4-player and one 10-player online session with the playtest URL, players in different households; report in the gate issue

## Needed in Beta

- [ ] Reports (#96): ask the tax adviser for the limits of § 19 UStG (the page uses 25,000 EUR for the year before and 100,000 EUR for the running year, not verified), and whether money kept after a late cancellation counts
- [ ] Reports (#96): have the paragraphs on counts of a session and by month in the privacy texts (website, account page) read together with the rest; also whether a computer may tell its loading time and frame rate without asking the player (§ 25 TDDDG)
- [ ] Runs that survive a restart (#119): have the new paragraph on what the server stores of a run ("A run has to survive a restart of our server ...") read together with the rest and its final wording settled, in both privacy texts (website, account page), and the entry "Progress in the game" in the website's list; also the changed sentences on the number in a personal link and on what the team lead sees live
- [ ] How far the team got (#125): have the new paragraph ("Once the booked time is over ..."), the changed sentences on the counts of a session and on what is stored with a run, in both privacy texts (website, account page), and the entry "Result of a session" in the website's list read together with the rest
- [ ] Backup of the account table (#128): have the sentence on it ("A backup of our database ...") in both privacy texts (website, account page) read together with the rest; also whether the 90 days named for mails, results and counts need the same addition
- [ ] Mutes and removals (#107): have the paragraph on what the server stores about them in the privacy texts (website, account page) read together with the rest
- [ ] Web payment: a legal entity that can issue invoices, Stripe's live mode after the test mode has been tried ("Needed for Stripe", above), no VAT (§ 19 UStG)
- [ ] Read the App Store and Google Play rules on an app that controls sessions paid for on the web, and sells nothing itself (D16)
- [ ] App Store Connect: app record, API key, signing certificate as secrets
- [ ] Google Play Console: developer account, app record, service account key and upload key as secrets

- [ ] Web payment: a legal entity that can issue invoices, an account with a payment provider, no VAT (§ 19 UStG); keys as secrets
- [x] Read the App Store and Google Play rules on an app that controls sessions paid for on the web, and sells nothing itself (D16)
- [ ] Trademark and name check, privacy policy, store texts review

## App stores (#89)

Exact steps: `apps/mobile/README.md`, "The owner's steps". You are registered with both (2026-12-25).

- [ ] Agree to the bundle id `com.wickwardens.lead` before the first upload; afterwards it can never change
- [ ] `python3 -I infra/aws/create.py --account` once, or the app cannot reach the account service
- [ ] Google Play: upload key by script, first bundle by hand, fingerprint, service account
- [ ] Apple: Xcode Cloud, set up once on your Mac (`apps/mobile/README.md`, "Apple: Xcode Cloud")
- [ ] Try the app on an iPhone and an Android phone: sign in, share a link, control a session, open a link from a mail
- [ ] Before a release to the public: say whether the imprint page (named as text in the app) leads to any prices, or let the imprint's text be put into the app
- [ ] Before a release: a mailbox for Apple's and Google's reviewers, since sign-in is by mailed code, with a session that is open during the review
- [ ] Before a release to the public, for the agent to build and you to agree to: on iPhones the sign-in lies in the app's web storage and can end up in a backup of the phone; keep it in the keychain of the device instead, or accept it
- [ ] Google: if the account is a personal one made after 13 November 2023, 12 testers for 14 days before the public release
- [ ] Have the store texts and privacy answers in `apps/mobile/store/README.md` checked

## Controls

- Start the agent: `scripts/agent-start.sh`, or `/drive` in the Claude Desktop app or a `claude remote-control` session in the clone
- Stop the agent: Esc interrupts it; closing the session ends it. Unshipped commits stay on local `main` and are shipped by the next session or by `scripts/ship.sh`
- Steer the agent: comment on or edit a `task` issue, open an issue labelled `direction`, or start a session with a focus (`scripts/agent-start.sh "focus text"`)
- See the backlog: the Issues tab, filtered by the label `task` and a milestone
- Cloud fallback without Blender: Actions, "Drive (autonomous agent)", Run workflow. Never while a local session runs

## Capacity test (#120)

- [ ] Once, in an admin session: `python3 -I infra/aws/setup_capacity.py --profile <admin profile>`, then the `gh secret set AWS_CAPACITY_ROLE ...` line it prints. It makes one role for GitHub (machines of the type t4g.small called crawl-capacity, and the ports of one security group) and that security group. After the test `--remove` takes both away
