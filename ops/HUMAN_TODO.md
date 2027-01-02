# Things only the owner can do

Owner, 2026-12-26: the legal texts (terms, cancellation, privacy, imprint) are accepted as they are for now. The lawyer's check below stays open for later.

The agent keeps this list current. Nothing here blocks M0 except the first group.

## Needed now: running the agent on your computer

- [ ] Install Node.js 24, the GitHub CLI (log in with `gh auth login`), Claude Code (`claude`, logged in with your Claude account) and Blender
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
- [ ] Before the website with the painted heroes is released: check that fal.ai and the terms of the two models allow commercial use of the pictures: `fal-ai/nano-banana-pro/edit` and `fal-ai/bytedance/seedream/v4.5/edit` (`docs/art/keyart/README.md`). The agent could not open fal.ai's pages
- [x] Before the game is sold: confirm that the account that generated the combat sound clips (ElevenLabs through fal.ai, 2026-11-11, `apps/game/public/assets/sfx/README.md`) was on a paid plan that allows commercial use. Done 2026-12-29, the owner: "sound and music is mine to use"
- [x] Before the game is sold: confirm that the fal.ai account and the terms of ElevenLabs allow commercial use of the fiend sounds generated on 2026-12-22 (README in `apps/game/public/assets/sfx/`). The ability icons from Ideogram are no longer in the game. Done 2026-12-29, the owner: "sound and music is mine to use"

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
- [x] Crash-free stays (#127): definition (Q27) and the new words in the website's privacy text, agreed 2026-12-27
- [ ] Crash-free stays (#127): have the new words in the privacy text checked with the others, with Q28
- [ ] Have the paragraphs about voice chat in both privacy texts checked (website and account page); they are live by your word of 2026-12-24, unchecked
- [ ] Personal invitation links (#95): have the new sentences on invitations in both privacy texts checked (website and account page). If you have changed the words of the invitation in the operator panel, "enter a name" there may become "check your name"
- [ ] Mails with team leads (#85): confirm 90 days or name another period, and have the new paragraph in both privacy texts checked

- [ ] How-to guides (#112): read the four PDFs in `services/account/guides` **before** the next release; from then on two of them go with live mails. After it, request a trial with an address of your own and look at the mail
- [ ] Automatic confirmation: ask the lawyer about it, with the other texts: the contract then comes about at once and without a person, and an unpaid session is released after 5 days, or 24 hours before its start. Neither the website nor the page before the request says so yet; the mail, the account page after the request and the app do. Also whether the privacy texts have to name it, and that we count for 30 days how many automatically confirmed sessions of an account ended unpaid
- [ ] Automatic confirmation is on from the next deploy, as you said. Stripe is in test mode, where made-up cards pay: until it is live anyone can get a session for free. To stop that, untick it (operator panel, wheel, "Automatic confirmation"). Check there that opening times and capacity are as you want them, since nobody looks at these requests any more. If you have changed the mail "Confirmed, payment details", take out "before the start time"
- [ ] The website in German (#132), `apps/site/de/`: read it before it is published, above all "Wenn Sie stornieren", "Datenschutz", "Was Ihre IT fragen wird" with the warning of flashing lights, and the sentence "Ihr Vertrag besteht mit uns". Then have the German terms, cancellation and privacy texts checked by the lawyer with the English ones
- [ ] Open, for you and the lawyer: which language counts if the German and the English terms differ. Neither page says so, and the agent has not written a clause. The booking itself (account page, mails) shows the English terms only
- [ ] For each booking with a host: send the host link and the host's guide yourself (operator panel, "Host link"; wheel, "How-to guides")

## Ten minutes with a Mac and an iPad (#123)

After the release that contains it. Write down for each step whether it worked, and what you saw if not.

**Mac, Safari (5 minutes).** A session of your own, so that nobody waits for you:

- [ ] Operator panel, "New test session"; open its link in Safari, type a name, tick "Talk with my microphone", allow the microphone, "Join"
- [ ] Open the same link in Chrome on another computer (or in Chrome on the Mac, with headphones) and join under another name, microphone on
- [ ] Voice: speak on each side and listen on the other. The one who speaks is marked in the party. Press V in Safari and speak: silence. Press V again: you are heard. Mute the Safari player in the lead's controls: the button says "Muted by the team lead"
- [ ] Switch the Mac's Wi-Fi off for ten seconds: "Connection lost", then the same hero again by itself, and voice as before
- [ ] Floors 1, 7 and 9: `https://wickwardens.com/play/?floor=1`, then `7`, then `9`. Walk and fight a minute on each: is anything black, missing or wrongly coloured?

**iPad, Safari (5 minutes).**

- [ ] Open the link of the test session. First comes "Open this on your computer". Try "Send the link", then "Play on this tablet anyway", and join; allow the microphone and say something once
- [ ] The same three floor addresses, a minute each. The question is the memory: does the page reload by itself, go black, or say "The picture is gone"? On which floor?
- [ ] `https://wickwardens.com/admin/account.html` and the operator panel, held upright and sideways: is everything there and can it be tapped?

Then tell the agent the iPad's model and the version of iPadOS, macOS and Safari. Only then may the website name them.

## Needed to hear of trouble, and for the backup (#128)

You said yes to both on 2026-12-26. About 0.40 USD a month (`infra/aws/README.md`, "Trouble and backup").

- [x] Yes to the sentence on the backup in both privacy texts (2026-12-26), word for word: "A backup of our database, which nobody uses except to repair a fault, still holds deleted data for up to 35 days." It has to be live before the backup is switched on; the release that contains the script contains it too
- [x] 2026-12-26: you ran `infra/aws/setup_watch.py`: backup on, alarm made, the restored copy found good. You deleted the copy by hand (the script's check of its own copy was wrong on real AWS, fixed the same day) and the second run finished
- [x] 2026-12-26: subscription confirmed, the sample alarm arrived
- [x] 2026-12-26: the panel's sample mail tried. Still worth a read: `docs/operator-alerts.md`

## Needed for info@wickwardens.com (your word of 2027-01-01)

In this order. Service, the app's pages and the privacy sentence go live with **one** release; the script comes right after it, and all of it before the app is submitted to Apple.

- [x] Before the release: the privacy sentences about mails to the address, your yes of 2027-01-01, word for word as in `ops/log/2027-01-01.md`. They are on the website (both languages), on the account page, in the app and on its web page, and go live with this release
- [ ] Have the lawyer look at them with the others
- [ ] Publish that release, at a time when you have half an hour for the next steps, and wait until "Deploy to AWS" is green. From then on the app's help page names the address; until the script is done, mails to it do not arrive
- [ ] Operator panel, wheel, "Invoice details": "Replies to mails go to" is the mailbox you want the mails in
- [ ] AWS CloudShell, as admin: the four lines in `infra/aws/README.md`, "info@wickwardens.com". The last one says "arrives". Below 0.05 USD a month
- [ ] Write to the address from **another** mailbox than that one, wait five minutes, look in the junk folder too, and answer the mail: the answer goes to who wrote

### Answering from the operator panel (#173)

- [x] The changed privacy sentences and the panel: your yes of 2027-01-01, word for word as in `ops/log/2027-01-01.md`, "Answering mails to info@". They are on the website (both languages), on the account page, in the app and on its web page, and go live with the same release
- [ ] Publish that release and wait until "Deploy to AWS" is green. From then on the panel shows the mails under "Mails"
- [ ] AWS CloudShell, as admin: the four lines in `infra/aws/README.md`, "Answering as info@wickwardens.com". The last one says "yes". About 0.10 USD for 1,000 answers
- [ ] Try it: write to the address from a mailbox of your own that is not the operator's, answer in the panel, look at what arrives, and answer that once more
- [ ] Have the lawyer look at the changed sentences with the others

Good to know:

- Answers from the panel show `info@wickwardens.com`. An answer to the copy in your own mailbox shows the address of that mailbox
- Spam that gets through: **delete it, never report it as junk.** It comes from our own address, so a report counts against Wickwardens, and then sign-in codes and invitations may end up in junk folders, or Amazon stops our mails
- Somebody says you never answered: their mail may be among those held back (`infra/aws/README.md`, same place), for 14 days

## Needed for Stripe (#90, test mode first: no real money)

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
- [ ] Going live with real money, whenever you decide it: `docs/go-live.md` is the checklist, `python3 -I infra/aws/setup_stripe.py --live` the one command. Until you run that, everything stays in test mode
- [ ] Read "Texts that need your word" at the end of `docs/go-live.md`: nine points about website, terms and privacy for you and the lawyer. Nothing was rewritten

## Needed for invoices

- [x] Yes to backups of the account table (2026-12-26). Switched on by the script under "Needed to hear of trouble", below

- [ ] Have the privacy note checked (account page, "Privacy"; and the site's privacy text) and the imprint link

- [ ] Have the text about pictures checked too (#66; same two places), and whether the thank-you mail with its question for feedback may be sent without consent: German law (§ 7 UWG) may treat it as advertising
- [x] The thank-you discount after a testimonial: the owner reports that a lawyer with them finds the design (discount not announced) acceptable (2026-12-28)
- [x] New privacy sentences about feedback, testimonials and a discount address (account page; website, English and German): approved by the owner 2026-12-28 ("push both"). The lawyer may want plainer words for "your choice on that page", and a look at Art. 14 GDPR for an address somebody else named
- [x] Whether a mail about the discount may go to an address that a team lead names (§ 7 UWG): owner: we do not mail that address (2026-12-28)
- [ ] Whenever you publish a testimonial: save a copy of its entry in the operator panel as proof of the permission, keep it as long as it is published, and say beside the testimonial that its author got a discount
- [ ] Switch pictures on for AWS (#66), after the release that contains them, from an up-to-date `main` after `npm ci`. Until then none are taken. First `python3 -I infra/aws/setup_cloud.py --profile <admin profile>`, then `python3 -I infra/aws/create.py --account`; the second also puts the pages and the function of that checkout live. Check with `--check` on both
- [ ] Enter "Replies to mails go to" under "Invoice details" in the operator panel: without it the thank-you mail cannot be sent

- [ ] Before the first real invoice: have a tax adviser check a sample (operator panel, preview), the § 19 wording, the number scheme and how long invoices and billing data are kept
- [ ] Fill in "Invoice details" in the operator panel
- [ ] Say yes or no to downloading the free e-invoice validator (Mustang-CLI 2.27.0, about 60 MB, from Maven Central) so that `tools/invoice/validate.sh` can be run; until then the e-invoices are not checked against the official EN 16931 and PDF/A-3 rules

- [ ] Before the first paid session: have a lawyer look at the cancellation rule (#115: the four steps in `docs/specs/accounts-booking.md`; that there is no statutory right of withdrawal, § 312g (2) no. 9 BGB; the flat-rate fee and the sentence that a lower loss may be shown, § 309 no. 5 BGB; never call our 14 days "Widerruf"; the words on the account page, in the mails and on the website) and say what written terms of sale are needed. There are none, and the agent has written none

## Needed for invitation mails (#52)

- [ ] Read the text for AWS in `infra/aws/setup_mail.py` (`USE_CASE`), which speaks for you, and give the go-ahead to run that script once as admin
- [ ] Answer AWS if they ask back about leaving the SES test mode; they write to the account's own address

## Needed once: frame rate on a company laptop (#121)

- [ ] After the release that contains it: on one or two ordinary company laptops (no graphics card of their own) open https://wickwardens.com/play/?measure in a large window and leave it in front for about three minutes. It runs by itself. Press "Copy the result" and paste it into an issue labelled `answer`, with the laptop's model. Once plugged in, once on battery: reload the page for the second time
- Done on the owner's MacBook Pro (M1 Pro) in Safari and Chrome, 2026-12-26: `docs/specs/limits.md`, "Measured on real computers". Ordinary laptops are still open
- [ ] After the next release, on the MacBook Pro in Safari and then in Chrome, plugged in: open https://wickwardens.com/play/?measure=why, leave it in front for about four minutes, press "Copy the result" and paste it into the chat or an issue labelled `answer`. It says what makes the game slow (#122)
- [ ] In the ten-player session for the gate of M3: whoever has such a laptop adds `&figures` to the address of their link (before the `#`, if there is one), plays, and presses "Copy" in the lower right corner before the end

## Needed once: the connection test from a company network (#124)

- [ ] After the release that contains it: sign in at https://wickwardens.com/admin/account.html with an address that has a request or a session (ask for a free trial if there is none), best on a company laptop in the company's network, and once more with its VPN. Choose "Connection test" and "Start the test". It takes three to six minutes. Paste the text for the IT department into an issue labelled `answer`; leave out the name of the company, the repository is public
- [ ] The day after: look in the AWS console whether the game server was up for less than half an hour for the test (EC2, the server's CPU graph)

## Needed once: going back to an earlier release (#130)

No new permission and no setup script. The rest of #130 is live since v0.1.36. At a time without a session within the next three hours (the two deploys take about 20 minutes, and each waits if a session is due within two hours):

- [ ] GitHub, Actions, "Deploy to AWS", "Run workflow", the tag before the newest, no boxes ticked. Wait until it is green, open the game and your account page. Then run it again with the newest tag and wait until it is green. Write in #130 that it worked; it can be closed then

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

- [x] Agree to the bundle id `com.wickwardens.lead` before the first upload; afterwards it can never change. Registered (your word, 2026-12-30)
- [ ] Google Play: upload key by script, first bundle by hand, fingerprint, service account
- [ ] Apple: Xcode Cloud, set up once on your Mac (`apps/mobile/README.md`, "Apple: Xcode Cloud")
- [ ] Try the app on an iPhone and an Android phone: sign in, share a link, control a session, open a link from a mail
- [ ] Before a release to the public: say whether the imprint page (named as text in the app) leads to any prices, or let the imprint's text be put into the app
- [ ] Before a release: a mailbox for Apple's and Google's reviewers, since sign-in is by mailed code, with a session that is open during the review
- [ ] Before a release to the public, for the agent to build and you to agree to: on iPhones the sign-in lies in the app's web storage and can end up in a backup of the phone; keep it in the keychain of the device instead, or accept it
- [ ] Google: if the account is a personal one made after 13 November 2023, 12 testers for 14 days before the public release
- [ ] Have the store texts and privacy answers in `apps/mobile/store/README.md` checked

## The app for gamers (S1)

What it is: `docs/specs/solo-app.md`. Only you can do these; nothing here is needed before the first build for your own iPhone but the signing.

- [x] **Sound and music rights.** Confirm that the accounts that made them may be used for a paid product (`apps/game/public/assets/sfx/README.md`, `apps/game/public/assets/music/README.md`). This also concerns the team product, which is on sale now; the app must not go to Apple before it is settled. Done 2026-12-29, the owner: "sound and music is mine to use"
- [ ] If the team lead's app is already registered in App Store Connect or in the Play Console: rename it to "Wickwardens Lead" there, so that "Wickwardens" is free for the game
- [x] Agree to the bundle id `com.wickwardens.game` before the first upload; afterwards it can never change. Registered (your word, 2026-12-30)
- [ ] Xcode Cloud for the game, set up once on your Mac (`apps/solo/README.md`)
- [ ] Join Apple's Small Business Program before the first sale (15% instead of 26% in the EU)
- [ ] App Store Connect, Business: sign the Paid Apps Agreement; bank and tax data. Without it the purchase does not load, also not in TestFlight
- [x] Say how many floors are free: 2 (2026-12-30)
- [ ] App Store Connect: create the purchase `com.wickwardens.game.full` (non-consumable, 4.99 EUR) and test it in TestFlight: buy, cancel, flight mode, restore. Step by step in `apps/solo/README.md`, "The purchase"
- [ ] EU trader details in App Store Connect: name, address or P.O. box, phone and email, which the store shows to everybody
- [ ] Ask the tax adviser how Apple's payouts fit with § 19 UStG
- [ ] Confirm the limits after 90 days on sale (`docs/04-monetization.md`, "The app for gamers") and whether later campaigns belong to the 6.99 EUR
- [ ] **Before you publish the next release of the website:** read the four pages of the app, `apps/site/app-support.html` and `app-privacy.html`, both in `de/` too. That release makes them public; no page links to them and search engines are told to leave them out, but anybody with the address can read them
- [ ] Before the app is submitted: read its screen "Privacy and contact" (the same text as the privacy page) and the store texts (`apps/solo/store`)
- [ ] Have a lawyer check the app's privacy text (`apps/site/app-privacy.html`, `de/`): above all what Apple shows us, how long mails to us are kept, which must be what you really do, whether the text has to name the mail provider behind `info@wickwardens.com`, and the line about refunds on the help page
- [x] Say which address stands on the app's help page: `info@wickwardens.com` (2027-01-01)
- [ ] **Right after the website release with the app's pages, and before the app is submitted to Apple:** `info@wickwardens.com` must receive mail and forward it to you: "Needed for info@wickwardens.com", above, in that order. It cannot come before that release, which has the service for it. Until it is done whoever writes to us is not heard, and Apple may try the address
- [ ] App Store Connect: paste the texts, "Data Not Collected", the age rating and the note for the reviewers from `apps/solo/store/README.md`; give your own phone and email for the review there, never in the repository. Only after a release of the website has the two pages
- [ ] Have two or three gamers play it before the release, then press "Submit"

## Sessions that failed through our fault (#129)

- [x] The rule (30 minutes), the two mails and the new paragraph in the privacy text: agreed 2026-12-27
- [x] Decided 2026-12-27: it stays as built. A team that lost the first 45 minutes, then played for hours and did not win still gets everything back by itself
- [ ] Have the new paragraph in both privacy texts checked

## Controls

- Start the agent: `scripts/agent-start.sh`, or `/drive` in the Claude Desktop app or a `claude remote-control` session in the clone
- Stop the agent: Esc interrupts it; closing the session ends it. Unshipped commits stay on local `main` and are shipped by the next session or by `scripts/ship.sh`
- Steer the agent: comment on or edit a `task` issue, open an issue labelled `direction`, or start a session with a focus (`scripts/agent-start.sh "focus text"`)
- See the backlog: the Issues tab, filtered by the label `task` and a milestone
- Cloud fallback without Blender: Actions, "Drive (autonomous agent)", Run workflow. Never while a local session runs

## Capacity test (#120)

- [ ] Have the new part of the terms, "If our game server fails" (website, account page), checked by the lawyer together with the cancellation rule
- [x] 2026-12-27: the running game server is switched to credit mode "unlimited" (you did it)
- [ ] After the first sessions: look in the AWS bill what the processor time above the share costs (expected: a cent or two for a session of ten)
- [x] 2026-12-26: the capacity test's role, security group and GitHub secret are set up (you ran it)

## Licences inside the game engine (S1-08)

- [ ] Before the app is sold: Phaser names eight small pieces without terms that could be used (`docs/specs/solo-app.md`, "Licences", with what is to be decided). Four sit on sites the agent's network does not reach; open them in a browser, or allow the hosts
- [ ] The copy of rvfc-polyfill (GPL 3.0) is out of the builds from 2026-12-30 on; the website as released before still carries it until the next release. Say so to the lawyer

## Node.js 24 for the functions (before spring 2027)

- [x] Done 2026-12-30 (your word: both commands run, a test session runs). In CloudShell (eu-central-1), one line each; `nodejs22.x` puts it back:
  `aws lambda update-function-configuration --region eu-central-1 --function-name crawl-start --runtime nodejs24.x`
  `aws lambda update-function-configuration --region eu-central-1 --function-name crawl-account --runtime nodejs24.x`
