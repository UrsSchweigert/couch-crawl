# AWS

Everything this project creates on AWS is named `crawl-*` and, where AWS has no names (CloudFront, Cognito, EC2, certificates), tagged `Project=crawl`. Region: `eu-central-1` (`us-east-1` only for CloudFront certificates). The account is shared with other projects, which must stay untouched.

## Who does what

- **Day to day the agent uses the profile `crawl-agent`** (`--profile crawl-agent`, or `AWS_PROFILE`, which `scripts/agent-start.sh` sets). It can manage this project's resources and nothing else; `crawl_user.py` lists the limits.
- **Root or admin is used only on the owner's explicit instruction**, for policies and permissions. Without that instruction the agent does not use the default profile, even if it is logged in. It never creates billable resources with it.

To change permissions, edit `crawl_user.py` and, on the owner's instruction, run it from an admin session:

```
python3 -I infra/aws/crawl_user.py
```

Run it again after another project in the account creates a CloudFront distribution or user pool, so the new one is denied too.

## What an admin sets up for the agent (M1-18), on the owner's instruction

- A VPC and subnets tagged `Project=crawl`, the CloudFront distribution and its certificate, the GitHub deploy role.
- Permissions not granted yet, to add when first needed: shell access to the media server (SSM), changing CloudFront origin access controls and policies, CloudWatch alarms (the one there is comes from `setup_watch.py`, as admin), autoscaling.

Known limit: an ECS service or load balancer can be told to use another project's subnet or security group; IAM cannot fully prevent that.

## Running it (PLAN-M1)

| File | What it is |
| --- | --- |
| `setup_owner.py` | Once, from an admin session: network, buckets, certificate, CloudFront, DNS, roles |
| `setup_mail.py` | Once, from an admin session: SES, its DNS records and permissions for the invitation mails |
| `setup_domain.py` | From an admin session, after a release that knows the address: `wickwardens.com` ("The address", below) |
| `redirect.js` | The CloudFront function that sends the old address on; `setup_domain.py` publishes it |
| `setup_replies.py` | From an admin session, after a release that knows about them: answers to our mails arrive ("Answers to mails", below) |
| `setup_voice.py` | From an admin session, after a release that knows about it: voice chat ("Voice chat", below) |
| `setup_stripe.py` | From an admin session, after a release that knows about it: payments through Stripe, test mode ("Payments", below) |
| `setup_watch.py` | From an admin session, after a release that knows about it: backup of the account table and the independent check ("Trouble and backup", below) |
| `create.py` | As `crawl-agent`: security group, create key, log groups, start function, uploads, server |
| `publish.sh` | Builds and uploads the site and the server program |
| `start/index.mjs` | The start function |
| `server/` | The server's first boot (`user-data.sh`) and its setup at every boot |
| `.github/workflows/deploy-aws.yml` | `publish.sh` for a release, as `crawl-owner-deploy` |
| `release.mjs` | Holds a release while a session is running or due, and compares pages, account service and server after it |
| `stopped.mjs` | Tells the owner, as an issue, that a published release did not go live |
| `ci-gate.mjs` | Waits for the CI of a commit and refuses one that has not passed |

```
python3 -I infra/aws/create.py --check               # look only
python3 -I infra/aws/create.py --zone-id <zone id>   # the id is needed once: crawl-agent cannot read Route 53
python3 -I infra/aws/create.py --replace             # after a change to server/user-data.sh
```

- The website is `https://wickwardens.com/` (until the owner has switched, `https://couchcrawl.derschweigert.de/`), the game `.../play/`, the controls `.../admin/` (both with the slash). A root address with a game query goes on to the game.
- The create key is in the SSM parameter `/crawl/create-key`. To change it, run `create.py` with `CREATE_KEY` set, then stop and start the server (or wait for it to stop).
- The server stops after 30 minutes without connected players or without an answer from the game server, and then points its names at `192.0.2.1`. While players are connected it stays up; the game server counts nobody for longer than a session lasts. 24 hours after its start it stops in any case, so a count that is stuck costs at most about 0.60 USD. The rule is `server/crawl-idle`, which `setup.sh` installs at every start; the first version in `server/user-data.sh` (6 hours) only holds until then on a new machine.
- A server that was started for a connection test only (#124) counts itself idle 10 minutes longer once the account service has told it so, and stops about 20 minutes after its start. From 25 minutes before a booked session until its end the account service tells the server every 5 minutes to stay, so that one started for a test does not stop as the session begins. The game server and the account service sign for each other with the key they share already; nothing new is needed on AWS.
- A new server program or setup is taken at the server's next start. A server that is up and empty starts its programs again by itself within about a minute (`server/crawl-idle`): no session is open and no connection test runs, or the game has not answered for 5 minutes. It tries each program once. While a session is open it stays as it is: `setup.sh` asks again right before it restarts anything (`server/crawl-stay`).
- The game and the mail program run on Node.js 24 (#156). A machine that does not have it yet gets it from `setup.sh`, once: beside a running, empty game before that is restarted (2 minutes at most); at a real boot only after the game has started on Node.js 22, so that nobody waits, and then it counts from the next start. If it cannot be installed, both programs run on 22 (`NODE.JS 24 IS MISSING` in the log `<instance>/boot`); if the game does not answer within 30 seconds on 24, both are switched to 22 once (`THE GAME DOES NOT ANSWER ON NODE.JS 24`). The next start tries 24 again. What they really run on stands in `<instance>/game` at every start: `game server listening on port 8787, Node.js 24...` and `mail: ready, Node.js 24...`. Node.js 22 stays on the machine for this and for going back to an older release, whose service files name it; for the same reason `publish.sh` still builds for `node22`.
- What team leads have decided about players of booked sessions is in `/var/lib/crawl-game/decisions.json` on the server's disk until the booked time is over (`docs/03-system-design.md`, "What outlives a restart"). The run of each booked session is beside it, `runs/<code>.json`, for as long. Both outlive a stop; `--replace` loses them.
- Logs are in CloudWatch, `/crawl/game` and `/crawl/start`, kept 14 days. The copy of the game's log on the server's disk is emptied at every start, once the CloudWatch agent has sent it (it is waited for 10 seconds at most). There is no shell access.
- At every boot the server tries two forbidden DNS changes and logs `dns guard: ... is refused`. A line with `DNS GUARD FAILED` means its permission is too wide. The batches cannot change anything either way.
- `/play/`, `/playphone/` (the solo game on a phone, `docs/specs/phone.md`), `/admin/` and `/de/` (the German website) are S3 objects with those names, because `crawl-agent` may not create a CloudFront function for index pages; `/admin` without the slash does not work, nor does `/de`.

What `crawl-agent` cannot do, so it is not automated: anything in Route 53; sending mail or changing SES; the server's console output; SSM commands or sessions; CloudFront functions; reading or changing the `crawl-pass-*` role policies and the deploy role.

## The address (#87)

`wickwardens.com` is the address; `couchcrawl.derschweigert.de` stays and leads to it, with path, query and fragment. The owner reserved the domain with Route 53, which made its zone. The switch is one script. A release changes nothing about the address by itself, before or after it.

In this order:

1. Publish the release that contains #87 and wait until "Deploy to AWS" is green. The old address works as before.
2. Choose a time without a session within the next two hours. From an up-to-date `main`, with the owner's admin session in the profile `default`:

```
python3 -I infra/aws/setup_domain.py --check     # look only
python3 -I infra/aws/setup_domain.py             # 15 to 40 minutes, mostly waiting
python3 -I infra/aws/setup_domain.py --check     # "switched: yes"
```

3. Open an old link such as `https://couchcrawl.derschweigert.de/play/?online`: it ends at the new address. Sign in on the new account page: the code comes from `invite@wickwardens.com`.
4. Optional: `gh variable set SITE_URL --body https://wickwardens.com/`, the link GitHub shows beside a deploy.

- **Nothing breaks half way.** The script adds first, tries the site and the game server at the new address, and switches last. It says why when it stops; run it again. It does not switch while players are connected, or while the server runs with settings from before (it then has to stop once: 30 idle minutes). Run before the release, it prepares everything and does not switch.
- **Back:** `setup_domain.py --back`. The old address then stands for itself again; the new one keeps working, so links that were sent stay good. Browsers forget the redirect after five minutes. Only visits to a page are sent on: a page that was open before still gets its pictures and sounds at the old address.
- **An earlier release** from before #87 can go live after the switch: its pages use the server's first name, which it still has. The invitations of the game server then carry the old address again, which leads to the new one.
- **Which address is where:** `/crawl/site` in SSM (read by `create.py`, for links and sender of the account service), `secrets/domain.env` in the deploy bucket (read by the game server at every start: second name, certificate, invitation mails), the published `redirect.js`. The pages use `game.` of the address they are opened at.
- **What browsers lose:** they keep things per address, so whoever was signed in signs in once more (the account page says so there), the owner enters the create key again, and names, sound and size settings start anew. Links carry all they need. A running session's controls and a hero cannot be carried over, which is why the script waits until nobody plays.
- **Invitations** of the game server come from the new address only after the switch (`MAIL_SITE` in `domain.env`), and from the old one again after `--back`, each from the server's next start.
- **Name of the sender:** the account service writes as "Couch Crawl" until the switch, or until `create.py --account` runs; the game server's invitations say "Wickwardens" from its first start after the release.
- **Mail:** DKIM; `mail.wickwardens.com` as the envelope's domain, so SPF matches too; DMARC `quarantine`. `wickwardens.com` itself receives mail for `info@` only, once the owner has switched that on, and nothing before; answers have a name of their own, `reply.wickwardens.com` (both: "Answers to mails", below). The old sender stays set up.
- **Keep** the zone of the old address, its records and the SES identity: links, `game.couchcrawl...` and `--back` need them.

## Answers to mails (#85)

What it does and why: `docs/specs/accounts-booking.md`, "Mails kept". A release works without it. After the release, in an admin session (profile `default`):

```
python3 -I infra/aws/setup_replies.py --check     # look only
python3 -I infra/aws/setup_replies.py             # 5 to 20 minutes, mostly waiting
python3 -I infra/aws/setup_replies.py --check     # "switched on: yes"
```

- It does not matter whether `setup_domain.py` has run. It needs only the zone `wickwardens.com`.
- It sends itself a mail and switches on only once that has arrived. Whatever stops it, run it again.
- **Another project's receipt rules:** an account has one active set. If one is active that is not ours, the script stops before any change; `--shared-rule-set` adds our one rule to it.
- **Off:** `--off`. New mails then ask for answers at the operator's own address again; answers to earlier ones still arrive.
- **What is there afterwards:** bucket `crawl-mail-couchcrawl` (`inbox/` 14 days, `kept/` 90 days), SES identity and MX record `reply.wickwardens.com`, receipt rule and inline policy `crawl-replies`, `/crawl/reply-domain` in SSM (read by `create.py`), `MAIL_BUCKET` and `REPLY_DOMAIN` on `crawl-account`.
- **Cost:** SES takes about 0.10 USD for 1,000 received mails, storage is next to nothing.
- A mail that was not picked up stays in `inbox/`; `--check` counts them, the log group `/crawl/account` says why.

### info@wickwardens.com

Mails to the public address take the same way: SES checks them for spam and viruses, the bucket, the account service within five minutes, then "Replies to mails go to" in the panel. The target stands nowhere else.

**Order:** one release brings the account service that knows the address, the app's pages that name it and the privacy sentence about it. As soon as "Deploy to AWS" is green, run the script: from then until it is done, mails to the address do not arrive. It needs the steps above to have run. In an admin session; in AWS CloudShell the one file is enough:

```
curl -fsSO https://raw.githubusercontent.com/UrsSchweigert/couch-crawl/main/infra/aws/setup_replies.py
python3 -I setup_replies.py --check               # "switched on: yes", "live release knows info@wickwardens.com: yes"
python3 -I setup_replies.py --contact             # 2 to 15 minutes; ends with "Done."
python3 -I setup_replies.py --check               # "mail to info@wickwardens.com: arrives"
```

Then write to it from another mailbox than the one the mails go to.

- **What it adds:** the receipt rule `crawl-contact` with a folder of its own, `contact/` (14 days), and the MX record of `wickwardens.com`, only if there is none. The service empties `inbox/` first, so that however much comes to `info@`, answers to our mails do not wait. No setting of the service, nothing in `create.py`.
- **It stops before any change** if the live release does not know the address, if there is another MX record, if the set of rules is not ours (`--shared-rule-set` allows it), or if another rule names no recipients: that one would take our mails too.
- **Nothing else at wickwardens.com** has a mailbox: SES refuses it at once, also an answer to `invite@`.
- **Off:** `--contact --off`, also after somebody has changed the rules by hand: it takes only `info@` out of our two rules. If another rule still lets such mails in, it says which and does not claim to be done. Mails are refused and their senders told. The MX record stays; the script never deletes one.
- **Held back** in `held/`, 14 days, for a look by hand in the S3 console: `held/spam/` (what SES takes for spam), `held/sender/` (no usable address), and directly in `held/` what is over the day's limit, for strangers 40 at `info@` and 20 at the address for answers. Of a mail over 6 MB only the first 6 MB are kept there, so its last files are cut off or missing. `--check` counts them. The operator is told only of the last kind, once a day.
- **Deleted at once:** mails from our own addresses and automatic answers, but for a notice that one of our answers came back. The log says which, and no address.
- **Cost:** 0.10 USD for 1,000 mails in and the same for 1,000 on; below 0.05 USD a month. Nothing limits what SES takes in: 1,000 mails of 30 MB in a flood would be about 11 USD (0.09 USD for 1,000 pieces of 256 KB) and some storage for 14 days. The budget alert says so; `--contact --off` ends it, since refused mails cost nothing. Prices looked up on 2027-01-01.

### Answering as info@wickwardens.com (#173)

The operator panel shows mails to the address under "Mails" from the release on. To answer them there the account service needs the right to send as that address. Once "Deploy to AWS" is green, in an admin session; in AWS CloudShell the one file is enough:

```
curl -fsSO https://raw.githubusercontent.com/UrsSchweigert/couch-crawl/main/infra/aws/setup_replies.py
python3 -I setup_replies.py --check               # "live release can answer them: yes"
python3 -I setup_replies.py --answer              # a minute; ends with "Done."
python3 -I setup_replies.py --check               # "the panel may answer as info@wickwardens.com: yes"
```

- **What it changes:** the inline policy `crawl-answers` on `crawl-pass-account` (send as `info@wickwardens.com`, nothing else), `ANSWER_FROM` in the settings of the account service, the parameter `/crawl/answer-from`, from which `create.py` knows it, and the bucket's rule that deletes `talks/` after 90 days. No receipt rule and no DNS record, so it needs no `--shared-rule-set`. It sends no mail.
- **Before it has run** the panel shows the mails and says what is missing. Answer the copy in your own mailbox until then.
- **An answer that comes back:** SES sends the notice to the sender, so to `info@`. The service takes it only from `amazonses.com` or below it, with a passing check for that domain. It finds the answer by its Message-ID or, if the notice or the answer has none, by the address it went to within 7 days, marks it as "came back", lets the conversation wait again and mails the operator. Other delivery reports are deleted as automatic answers, and the log says "a delivery report that is not from the mail service" or "with nothing to do". Not tried on AWS: to try it, answer a mail whose sender's address does not exist. If the panel does not say "Came back", look for the first of these lines in the log.
- **Off:** `--answer --off`. Mails still arrive and are still shown.
- **Going back to an older release** leaves `talks/` alone; the service deletes what is too old once a newer one is live again, the bucket after 90 days in any case.
- **Cost:** 0.10 USD for 1,000 answers.

## Payments (#90)

What it does and why: `docs/specs/stripe.md`. A release works without it and changes nothing until this has run. In Stripe's **test mode**, after the release, in an admin session (profile `default`):

```
python3 -I infra/aws/setup_stripe.py --check      # "knows of Stripe, switched off"
python3 -I infra/aws/setup_stripe.py              # 2 minutes; asks for two test keys and a confirmation
python3 -I infra/aws/setup_stripe.py --check      # "listens to Stripe", "switched on: test"
```

**Real money** is the same with `--live`, two live keys and the words `take real money`. Read `docs/go-live.md` first:

```
python3 -I infra/aws/setup_stripe.py --live
```

- **Keys:** a secret key `sk_test_...`, used once to make the webhook endpoint and not kept, and a restricted key `rk_test_...` that is kept (write: Customers, Invoices; read: Payment Intents, Charges, Disputes, Balance). A run without `--live` refuses live keys, one with it refuses test keys, and it takes only a restricted key to keep.
- **The function's role** `crawl-pass-account` needs `ssm:GetParameters` on the parameters. The script grants it (inline policy `crawl-stripe`); `create.py` and a release do not, and do not need to. Without it only payments stop.
- **What is there afterwards:** SecureStrings `/crawl-stripe/test-key` and `/crawl-stripe/test-webhook`, in the live mode also `live-key` and `live-webhook` (outside `/crawl/`, so that `crawl-agent` cannot read them), the policy, `/crawl/stripe-mode` (read by `create.py`), `STRIPE_MODE` on `crawl-account`, and a webhook endpoint at Stripe.
- **Another key, or a new endpoint:** run it again. The old webhook secret stays valid until the next run.
- **What it makes at Stripe to try the keys**, in either mode: one customer and one empty draft of an invoice, both deleted at once. Nothing is charged and no mail goes out.
- **If the live mode is not understood** it goes back to the test mode by itself, also after Ctrl-C. If even that fails it says "PAYMENTS ARE LIVE NOW" and what to run; no `create.py` before that.
- **Off:** `--off`, from either mode. First void the open invoices in Stripe's dashboard: they could still be paid, and nobody would hear of it.
- **Cost:** nothing on AWS.

## Trouble and backup (#128)

Which mail means what and what to do first: `docs/operator-alerts.md`. The account service mails its operators from the release on, without any setup. The backup and the independent check need one run, after the release, in an admin session (profile `default`):

```
python3 -I infra/aws/setup_watch.py --check      # look only
python3 -I infra/aws/setup_watch.py              # 20 to 60 minutes, mostly waiting
python3 -I infra/aws/setup_watch.py --sample     # after "Confirm subscription" in Amazon's mail
```

- **What the service sees by itself** (`services/account/src/watch.ts`): its timer asks the game server's `/health` every 5 minutes from 20 minutes before a booked session until its end; it reads what calls and mails have failed, and the size of the store.
- **The independent check:** after each look at which the timer could do its work and tell what it had to tell, it writes one line into `/crawl/account`. A filter counts the lines (`Crawl/AccountBeat`), and the alarm `crawl-account-silent` mails through the SNS topic `crawl-alarms` if there is none for 8 minutes, and again when they are back. SNS and not SES, so that it also works when our mails are refused.
- **It grants nothing:** no role, user or policy is changed. The function needs no new right either.
- **A release from before #128** put live again writes no such line: the alarm goes off. `--off` takes it away, the script without an option puts it back.
- **Other addresses:** after a change of `OPERATOR_EMAILS` run it again. An address that is no longer wanted unsubscribes with the link in Amazon's mails.
- **Cost a month,** from Amazon's price list for Frankfurt (read 2026-12-26): count 0.30 USD, alarm 0.10 USD, backup 0.2448 USD per GB, which is under 0.01; the mails are within the free 1,000. A restore costs 0.1836 USD per GB.
- **The owner's first run on AWS (2026-12-26):** backup on, topic and alarm made, restore done and the copy found good. Then it stopped before deleting the copy: `describe-table` names the source of a restored table (`RestoreSummary`) only while the restore runs, and tells nothing once the table is `ACTIVE`. So the script now keeps the copy's `TableId` in `/crawl/backup-rehearsal-table` as soon as the restore has begun, and deletes only a table with that id, or one that AWS still says comes from `crawl-account`. Any other table of that name it leaves alone, and prints what to check and the command to delete it by hand; so also the copy of that first run, which has no note.

### Backup of the account table

Point-in-time recovery: the table as it was at any second since it was switched on, at most 35 days back. A restore never touches the table; it makes a second one. The script rehearses that once (`--rehearse`: again): it restores into `crawl-account-rehearsal`, reads the bookings in it, compares the invoice documents and deletes it. What was deleted, also a whole account, stays in the backup for up to 35 days.

After a wrong write, with an admin login or as `crawl-agent` (`--profile`, and `--region eu-central-1` everywhere):

1. **Note the time** of the last moment at which all was right. Change nothing in the panel.
2. **Restore into a second table** (10 to 40 minutes):

```
aws dynamodb restore-table-to-point-in-time --source-table-name crawl-account \
  --target-table-name crawl-account-before --restore-date-time 2027-01-05T10:00:00+01:00
aws dynamodb wait table-exists --table-name crawl-account-before
```

3. **Compare.** Bookings, accounts and settings are the item `state`: `data` is gzipped JSON. It holds names and addresses, so keep it out of chats and the repository.

```
aws dynamodb get-item --table-name crawl-account-before --key '{"pk":{"S":"state"}}' \
  --query Item.data.B --output text | base64 --decode | gunzip > before.json
```

4. **Bring back only what is wrong** if anything right has happened since, by a small script of the agent's. Bring back all of `state` only if nothing has: no request, payment or **invoice**. An old `state` would give a number that is used already to the next invoice, which then cannot be written. To bring back all of it: stop the service, write the old item with a version above the present one, start the service. The game server cannot open booked links meanwhile, and the alarm goes off.

```
aws lambda put-function-concurrency --function-name crawl-account --reserved-concurrent-executions 0
aws dynamodb get-item --table-name crawl-account --key '{"pk":{"S":"state"}}' --query Item.version.N --output text
aws dynamodb get-item --table-name crawl-account-before --key '{"pk":{"S":"state"}}' --query Item > state.json
#   in state.json set "version" to the number above plus 1
aws dynamodb put-item --table-name crawl-account --item file://state.json
aws lambda put-function-concurrency --function-name crawl-account --reserved-concurrent-executions 2
```

5. **Look** at the panel, then clear up: `aws dynamodb delete-table --table-name crawl-account-before`, and delete `before.json` and `state.json`.

## Voice chat (#97)

How it works in the game: `docs/03-system-design.md`, "Voice chat". A release works without it. After `setup_domain.py` and after the release, in an admin session (profile `default`), at a time without a session:

```
python3 -I infra/aws/setup_voice.py --check       # look only
python3 -I infra/aws/setup_voice.py               # 3 to 15 minutes
python3 -I infra/aws/setup_voice.py --check       # "voice now: answers", "switched on: yes"
```

- **One machine, one address.** LiveKit runs beside the game server and starts and stops with it. No new fixed cost, only outgoing traffic.
- **A server that is running is left alone**, and the script says so; voice comes with its next start. `--restart` starts it again now, unless somebody plays or something was done on it in the last 5 minutes (joining, leaving, opening a session). It does end an open session with nobody in it, and a lobby in which people have waited for hours. No server is ever replaced: `server/user-data.sh` has not changed.
- **The first start with voice** fetches the programs, which can take minutes. The game starts without voice first, and once more with voice when they are there, but only if nobody has joined or opened a session meanwhile; otherwise voice comes with the next start. Later starts fetch nothing.
- **No customer session between switching voice on and the release of the public texts:** until then the website says that there is no voice chat and that the microphone is never asked for.
- **Ways for the sound:** 7882/udp, else 7881/tcp, else TLS on port 443 to `voice.wickwardens.com`, the relay for company networks. The way in (`/rtc`) is at `game.wickwardens.com`, for pages at the old address too.
- **Only our own servers.** `rtc.stun_servers` names our own server; without it LiveKit sends every browser to Google and Twilio. The browser test checks it. The relay may send to the machine's own address only (`turn.deny_peer_cidrs`); otherwise anybody with a voice token could send UDP to the whole internet through it.
- **Port 443** belongs to HAProxy while voice is on. It reads the name the browser asks for, opens no TLS, needs no certificate and hands the connection on: game names to Caddy (8443), `voice.` to LiveKit (5349). Caddy still gets all certificates, over port 80, the relay's too; `crawl-voice-cert` hands that one to LiveKit at every start.
- **Trouble with voice does not stop the game.** If anything cannot be installed or does not pass its own check, or if port 443 cannot be shared, the server starts as it does without voice; lines with `VOICE` in `/crawl/game` (stream `boot` or `caddy`) say why. Without a certificate for the relay, voice starts without the relay.
- **`voice.wickwardens.com`** is an alias of `game.wickwardens.com`, so the server needs no right to change another name, and the name is given up with the game's.
- **Keys** of the media server are made on the machine at every start (`/etc/crawl/voice-*.env`, readable by root only). They are stored nowhere else.
- **Downloads:** LiveKit is pinned by its checksum; keep its version that of `ci.yml`. HAProxy comes from Amazon's signed repository, in the version that belongs to the machine's image, like Node.
- **Do not set `room.enabled_codecs`.** With audio codecs only, the browser refuses the offer of LiveKit 1.14.1 and nobody hears anything.
- **Off:** `--off` removes the setting, whatever it says, from the server's next start. Run it again while the server is off to close the two ports.
- **Tried (2026-12-24)** with the real `setup.sh`, HAProxy, Caddy and LiveKit on Linux (x86, HAProxy 2.8), a test certificate authority and two browsers behind a firewall: directly, by TCP, and with only port 443 open. **Only AWS can show:** the ARM programs and HAProxy 3 under systemd, the real certificates, and that the relay reaches the media server by the machine's own public address.

## Invitation mails (#52)

```
python3 -I infra/aws/setup_mail.py --check     # look only; crawl-agent sees the SES part of it
python3 -I infra/aws/setup_mail.py             # once, as admin, on the owner's instruction
```

- `crawl-mail.service` sends, as a user of its own; the game server reaches it at `/run/crawl-mail/socket`. That way the game server still gets no AWS credentials. The mail program writes the words, the link and the sender itself and keeps the daily limit in `/var/lib/crawl-mail/count.json`.
- `crawl-pass-game` gets a second inline policy, `crawl-mail`: `ses:SendEmail` as `invite@couchcrawl.derschweigert.de` only; `setup_domain.py` adds `crawl-domain` for the new sender. Running `setup_owner.py` again leaves it alone. `crawl-agent` gets `crawl-operator-mail`, which only reads.
- Until the setup has run, the page shows each mail as not sent. Until AWS has ended the SES test mode, only confirmed addresses and `success@simulator.amazonses.com` can receive mail. The test mode, its end and the sending quota count for the whole account in this region, other projects included.
- The configuration set `crawl-invitations` switches the suppression list off, so that no address is kept (D17), and counts bounces and complaints. `invite@` has no mailbox: notices of mails that came back and replies to it go nowhere. Those about answers from `info@` do arrive ("Answering as info@wickwardens.com").
- The log group `/crawl/game` has lines starting with `mail:` with the kind of error, never with an address.

## Spend

The caps are in `ops/SPEND.md`; budget alert at 5 EUR.

## Account service (M1-25)

The account page and the operator panel are `.../admin/account.html` and `.../admin/operator.html`. Behind them is one Lambda with a function URL, `crawl-account` (`services/account/src/lambda.ts`), with its state in the DynamoDB table `crawl-account` and mail through SES.

In this order, from a checkout of `main`, after `npm ci`:

```
# 1. Once, from a root or admin session, on the owner's instruction: roles and timer.
python3 -I infra/aws/setup_cloud.py --profile <admin profile> --check
python3 -I infra/aws/setup_cloud.py --profile <admin profile>
# 2. As crawl-agent: table, secrets, function, URL, pages, the game server's settings.
OPERATOR_EMAILS=<address>[,<address>] python3 -I infra/aws/create.py --account
python3 -I infra/aws/create.py --check
```

- **Operator addresses, keys:** SSM SecureStrings `/crawl/operator-emails`, `/crawl/account-key` (shown by the game server) and `/crawl/account-secret` (hashes of sign-in codes, keys of the sessions' controls; never change it). `OPERATOR_EMAILS` is needed at the first run and whenever the addresses change.
- **Game server:** `secrets/server.env` in the deploy bucket gets `ACCOUNT_URL` and `ACCOUNT_KEY`. The server reads it, and takes a new program, at every start: after a deploy it has them once it has stopped (30 idle minutes) and started again. `--replace` is not needed.
- **Timer:** `crawl-account-timer` calls the function every 5 minutes. It lets unpaid requests lapse and, from 25 minutes before a confirmed and paid session until its end, calls the start function; it does so at once for one that is confirmed, paid or moved later than that. Players can join 10 minutes before the start (#157). A test session of the operator (#106) calls it when it is made, and the timer for 15 minutes after that; it uses the same `START_URL` and `CREATE_KEY`, so nothing has to be set up.
- **The store** is one item (`pk = state`), gzipped, at most 390 KB; beyond that nothing is written and the log says `THE STORE IS FULL` (a warning from 300 KB). Old sessions, sign-ins and empty accounts are pruned. Each invoice is an item of its own and is never removed. The table has deletion protection and a bound on its throughput; its backup is switched on by `setup_watch.py` ("Trouble and backup", below). What the service knows of trouble is a small item of its own, `pk = watch`.
- **Pictures of sessions** (`docs/specs/pictures.md`): the bucket `crawl-photos-couchcrawl`, private, everything in it deleted after 30 days. Only the account function may read it. Without the function's setting `PHOTO_BUCKET` no pictures are taken. On a service that ran before pictures existed, both steps above have to run once more, in that order: step 1 gives the function the right to the bucket, step 2 makes the bucket and the setting. A deploy does neither. Then `setup_cloud.py --check` says "all as it should be" and `create.py --check` "picture bucket: found". To stop all pictures at once: take `PHOTO_BUCKET` out of the function's settings, and then empty the bucket, because without the setting the service deletes nothing: `aws s3 rm s3://crawl-photos-couchcrawl --recursive --profile crawl-agent`.
- **Invitation words** changed in the panel are written to `templates/invitation.json` in the deploy bucket; the server reads it at its next start.
- **Payment:** the operator marks bookings as paid, until `setup_stripe.py` has run ("Payments", above).
- **Logs:** `/crawl/account`, 14 days.

## The app and the account function (#89)

The pages of the team lead's app (`apps/mobile`) come from `https://localhost` on Android and `capacitor://localhost` on iPhones. AWS takes no `capacitor://` address among those a function URL lets in (seen 2026-12-30), so the app's requests are sent by the phone itself (`CapacitorHttp` in `apps/mobile/capacitor.config.ts`), where no such list applies. Nothing has to be set up on AWS. The game server lets every origin in.

The files that let links open the app come from `apps/mobile/links.json` with every release (`publish.sh`).

## Deploy and render from GitHub

| Workflow | Does | Role |
| --- | --- | --- |
| `deploy-aws.yml` | site, server program, account pages and the account function's program | `crawl-owner-deploy` |
| `render-aws.yml` | `render.py` on a spot server; the frames are the run's artifact; `only` limits it to the frames whose names match | `crawl-owner-render` |
| `capacity-aws.yml` | `capacity.py`: bots against a machine of its own, which is there for the test only | `crawl-owner-capacity` |

**Releasing is how things are deployed.** After `scripts/ship.sh`:

```
npm run release -- --dry-run     # version and notes, changes nothing
npm run release                  # publishes the next v0.MINOR.PATCH from origin/main
npm run release -- --minor       # the next MINOR instead
```

- `release.yml` starts `deploy-aws.yml` with the tag. That waits while CI runs for the tagged commit and refuses if CI failed, was cancelled or never ran, or if the tag is not on `main`. There is no staging: this is the only check before the live site.
- The notes come from the commit subjects (`feat`, `fix`, `balance`, `style`). A trailer `Release-Note: <plain words>` replaces a subject, `Release-Note: none` leaves the commit out. The repository is public, so notes say nothing about security.
- Releases need a person's or the session's GitHub login. GitHub starts no workflow for a release that a workflow's own token has made.
- **A session is never disturbed (#130):** the deploy waits up to 4 hours 45 minutes while a session is running or due within two hours. That is not always enough: a paid session holds it for up to 6 hours, two in a row for longer. Then it stops, red, and nothing is deployed: run it again with the same tag once the session is over. It asks once more after its preparations, and waits up to 12 minutes there; building and uploading still take a few minutes after that, in which a test session or a trial could begin. It asks the account service (`GET /release`: booked, requested and test sessions, yes or no) and the game server (`/health`: whether somebody is there). A test session counts for its four hours; end it in the operator panel. A request that is not confirmed or paid counts until its start; decline it there if it should not. If the account service does not answer for 6 minutes, it stops as well: nobody can say then whether a team is playing. A service from before #130 does not know the question: then only the game server is asked, with a warning.
- **A release that does not go live is told (#130):** GitHub starts the deploy of a published release itself and mails nobody when it fails, so `stopped.mjs` opens an issue with the label `needs-human`, assigned to the owner: why it stopped, the run, and how to start it again. Not if a newer release is there, whose own run tells, and not for a run that was started by hand, for which GitHub mails whoever started it. A job that reaches its time limit is told too; a run that somebody cancels is not.
- **After the upload** it compares what pages (`/release.json`), account service and game server say of themselves. Red here means that the release is live but something does not fit; the message says what. A server that is off is fine, but then nobody has tried its new program yet. A server that is up and does not answer for 6 minutes is red: its new program may be broken, so go back.
- **Going back:** `gh workflow run deploy-aws.yml --ref main -f tag=v0.3.1` puts an earlier release live again; on GitHub: Actions, "Deploy to AWS", "Run workflow", the tag. If another deploy is still waiting, cancel that run first, or it goes live afterwards. It waits for sessions like any deploy; if a session is running or due and cannot be played, or the account service does not answer, tick `during_session` (`-f during_session=true`). The pages and the account function change at once, the game server as soon as it is empty: until then players get "There is a newer version of the game" if the two speak different protocols. Going back to a release from before #130, nothing is compared, and from there the server takes the next program only at a real start. **Once `info@wickwardens.com` is switched on**, a release from before it does not look into `contact/`: mails to the address wait there and are deleted after 14 days. So first run `setup_replies.py --contact --off`, or have a newer release live again within 14 days; what waits is then handed on. It does not touch the account data (accounts, bookings, invoices stay as they are now), the function's settings, the roles or `server/user-data.sh`. If a release changed how data is stored, the older program has to be able to read it.
- **Emergency:** `-f skip_ci_check=true` deploys a release without asking whether CI has succeeded, `-f during_session=true` without asking about sessions. The run carries a warning.

Rendering is started by hand. Both run only from `main` (the GitHub environment `aws`, which both roles trust). `setup_cloud.py` prints the commands that set the secrets `AWS_DEPLOY_ROLE` and `AWS_RENDER_ROLE` and the variables `AWS_DISTRIBUTION_ID`, `START_URL` and `ACCOUNT_URL`. The workflows cannot change the function's settings, the table or any role; that stays with `create.py` and the setup scripts.

## Capacity test

`capacity.py` rents a second t4g.small, as the game server is one (here in credit mode "standard" unless told otherwise, below), plays one session of ten bots against it for two hours, then two and three sessions for five minutes each (`--more`), prints the figures and ends it. The live server is not touched. About 0.25 USD for all of it: note each run in `ops/SPEND.md`.

Once, from an admin session: `python3 -I infra/aws/setup_capacity.py --profile <admin profile>`, then the `gh secret set` line it prints. `--remove` takes both away again. Then `gh workflow run capacity-aws.yml` (from `main`). Without the script it also runs on the owner's computer, with the profile `crawl-agent`: `python3 infra/aws/capacity.py --more`; the computer has to stay awake and online for two and a half hours.

- **Ends itself:** the first line of its start script sets the time (15 minutes for the start, plus the runs), and a shutdown deletes it with its disk. The workflow also ends it, whatever happened before; `capacity.py --clean` does so by hand.
- **Closed:** its security group lets in one address, the tester's, on port 443, and nobody after the run. The machine has no AWS role, no key of ours and no shell access. Its certificate is made for the run and trusted by the load script only.
- **Like the game server:** machine type, disk type, credit mode with `--unlimited`, image, node, Caddy, both service files, TLS. **Unlike it:** no accounts, mail, voice, HAProxy or CloudWatch agent; a disk of 8 GB; about 100 enemies put near the party.
- **Credits:** a new t4g starts with none saved up, so the two hours begin at the hardest point. For good it may use 40% of one processor (20% of each of its two); the figures say how much was used and how much was refused. The workflow's `unlimited` box (`--unlimited`) runs it without that brake, for a few cents more, and is what the live server has since 2026-12-27.
- **The live server's credit mode** is "unlimited" (`create.py`, for a new or replaced server; the running one was switched by the owner on 2026-12-27). It is never slowed down for want of credits; AWS bills what it uses above its share, about a cent or two for a session of ten by list price. `create.py` does not change a server that is there: `aws ec2 modify-instance-credit-specification` does, without a restart.
- **Voice** is not part of it. LiveKit runs on the same machine as the game (`server/voice.sh`), so it does cost the game something; to measure that takes a media server on the test machine, two more open ports and a program that sends the sound of ten people.
