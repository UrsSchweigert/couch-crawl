# Deployment plan for the M1 playtests (M1-18, issue #23)

Status: **approved by the owner on 2026-12-22** ("plan it", "use the terminal to set it up"), with a cap of 10 EUR a month (`ops/SPEND.md`).

Goal: players in different households open one link and play on a server in `eu-central-1`. At most one session a day is expected.

Since #87 the address is `wickwardens.com`, beside the first one below (`README.md`, "The address").

## What gets built

```
couchcrawl.derschweigert.de       CloudFront -> S3 bucket crawl-web (game, admin page, assets), always online
                                  "Create session" -> start function (Lambda)
game.couchcrawl.derschweigert.de  EC2 crawl-game (t4g.small), HTTPS/WSS, stopped when unused
```

- **Start on demand.** The lead's "Create session" starts the server. It takes a new address, points `game.couchcrawl.derschweigert.de` at it and serves. Expected wait 1 to 2 minutes, not measured. For a session with a team waiting, start it 15 minutes ahead.
- **Self-stop** after 30 minutes without players. A stop ends no running session.
- **Encrypted all the way.** The server holds its own certificate (Caddy with Let's Encrypt) and players connect to it directly, without CloudFront in between.
- **The owner's existing DNS zone**, no separate one. The project may change only the record `game.couchcrawl.derschweigert.de`, enforced by the IAM condition on record names and types. Test before first use that changing any other record is refused.

The domain appears in this public repository and in every invite link. Code on a subdomain can set cookies that the main website receives, so a broken-into game server could interfere with it.

## Cost, USD before tax

Fixed, about 2 a month: 20 GB disk about 1.90; website files and logs under 0.50; DNS zone, domain and certificate nothing extra.

Variable, about 0.024 per server hour: t4g.small 0.019, public address 0.005 (released while stopped). A 10-player hour sends about 0.8 GB (`npm run soak`). AWS gives 100 GB a month free for the whole account; if other projects use it up, add about 0.07 per hour.

| Use in a month | Server hours | Total |
| --- | --- | --- |
| A few test sessions | 10 | about 2.25 |
| Regular testing | 40 | about 3 |
| One 4-hour session every day | 120 | about 5 |
| Fault: the server never stops | 730 | about 20 |

One-off: none. **Cap to set: 10 EUR a month, AWS budget alert at 5 EUR.**

## Code first, free

- The server address comes from configuration (`wss://game...`), not from port 8787 of the page's host.
- **A key for creating sessions.** Today anyone who finds the server can create one, and the 10-player test needs team sessions. It protects the start function too.
- The start function, the "server is starting" wait in the admin page, the self-stop, the DNS update at boot, a health check, restart after a crash.

## Once, from a root session, only on the owner's instruction

1. A VPC and a subnet tagged `Project=crawl`.
2. The certificate (in `us-east-1`) and the CloudFront distribution for `couchcrawl.derschweigert.de`, tagged `Project=crawl`.
3. In the existing zone: the record for CloudFront and the certificate's validation record.
4. The roles for the server (its one DNS record) and the start function (start that one server). The boundary `crawl-boundary` allows neither today, so `crawl_user.py` changes first.
5. A GitHub deploy role for the workflow environment `aws`, and the budget alert. No shell access to the server: it writes its log to CloudWatch.

Then as `crawl-agent`: bucket, security group, server, function, deploy workflow.

Not yet checked: that the zone is in the same AWS account as `crawl-agent`.

## Considered and left out

| Option | Why not now |
| --- | --- |
| Always on | About 20 a month for saving the lead a short wait |
| Fargate behind a load balancer (as in `docs/03-system-design.md`) | About 50 a month; worth it once sessions are paid for. Moving later changes infrastructure, not game code |
| Tests or development on the server | Too small, and it would disturb playtests. GitHub's runners are free for this repository |

## Not in this plan

Voice chat (M2) needs a media server and its own estimate.

## Prices

Looked up on 2026-12-22 from search results, mostly third-party pages; AWS's own regional tables did not come through. Check them in the AWS pricing calculator before approving.
