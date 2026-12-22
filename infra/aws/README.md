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
- Permissions not granted yet, to add when first needed: shell access to the media server (SSM), changing CloudFront origin access controls and policies, CloudWatch alarms, autoscaling.

Known limit: an ECS service or load balancer can be told to use another project's subnet or security group; IAM cannot fully prevent that.

## Running it (PLAN-M1)

| File | What it is |
| --- | --- |
| `setup_owner.py` | Once, from an admin session: network, buckets, certificate, CloudFront, DNS, roles |
| `setup_mail.py` | Once, from an admin session: SES, its DNS records and permissions for the invitation mails |
| `create.py` | As `crawl-agent`: security group, create key, log groups, start function, uploads, server |
| `publish.sh` | Builds and uploads the site and the server program |
| `start/index.mjs` | The start function |
| `server/` | The server's first boot (`user-data.sh`) and its setup at every boot |
| `.github/workflows/deploy-aws.yml` | `publish.sh`, started by hand, as `crawl-owner-deploy` |

```
python3 -I infra/aws/create.py --check               # look only
python3 -I infra/aws/create.py --zone-id <zone id>   # the id is needed once: crawl-agent cannot read Route 53
python3 -I infra/aws/create.py --replace             # after a change to server/user-data.sh
```

- The site is `https://couchcrawl.derschweigert.de/`, the controls `.../admin/` (with the slash).
- The create key is in the SSM parameter `/crawl/create-key`. To change it, run `create.py` with `CREATE_KEY` set, then stop and start the server (or wait for it to stop).
- The server stops after 30 idle minutes and in any case 6 hours after its start, and then points its name at `192.0.2.1`.
- A new server program or setup is taken at the server's next start, not while it runs.
- Logs are in CloudWatch, `/crawl/game` and `/crawl/start`, kept 14 days. There is no shell access.
- At every boot the server tries two forbidden DNS changes and logs `dns guard: ... is refused`. A line with `DNS GUARD FAILED` means its permission is too wide. The batches cannot change anything either way.
- `/admin/` is an S3 object with that name, because `crawl-agent` may not create a CloudFront function for index pages; `/admin` without the slash does not work.

What `crawl-agent` cannot do, so it is not automated: anything in Route 53; sending mail or changing SES; the server's console output; SSM commands or sessions; CloudFront functions; reading or changing the `crawl-pass-*` role policies and the deploy role.

## Invitation mails (#52)

```
python3 -I infra/aws/setup_mail.py --check     # look only; crawl-agent sees the SES part of it
python3 -I infra/aws/setup_mail.py             # once, as admin, on the owner's instruction
```

- `crawl-mail.service` sends, as a user of its own; the game server reaches it at `/run/crawl-mail/socket`. That way the game server still gets no AWS credentials. The mail program writes the words, the link and the sender itself and keeps the daily limit in `/var/lib/crawl-mail/count.json`.
- `crawl-pass-game` gets a second inline policy, `crawl-mail`: `ses:SendEmail` as `invite@couchcrawl.derschweigert.de` only. Running `setup_owner.py` again leaves it alone. `crawl-agent` gets `crawl-operator-mail`, which only reads.
- Until the setup has run, the page shows each mail as not sent. Until AWS has ended the SES test mode, only confirmed addresses and `success@simulator.amazonses.com` can receive mail. The test mode, its end and the sending quota count for the whole account in this region, other projects included.
- The configuration set `crawl-invitations` switches the suppression list off, so that no address is kept (D17), and counts bounces and complaints. The sender has no mailbox: bounce notices and replies go nowhere.
- The log group `/crawl/game` has lines starting with `mail:` with the kind of error, never with an address.

## Spend

The cap is in `ops/SPEND.md`: 10 EUR a month, budget alert at 5 EUR.
