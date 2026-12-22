# Deployment plan for the M1 playtests (M1-18, issue #23)

Status: **proposed, not approved.** Nothing here exists yet. `ops/SPEND.md` has AWS at 0 EUR.

Goal: players in different households open one link and play on a server in `eu-central-1`.

## Recommendation: one small EC2 server behind CloudFront

```
browser --HTTPS/WSS--> CloudFront (*.cloudfront.net) --+--> S3 bucket crawl-web   (game, admin page, assets)
                                                       +--> EC2 crawl-game (t4g.small)   (/sessions, /s/*)
```

No domain is needed: the CloudFront address has HTTPS. The server only accepts connections from CloudFront. The leg from CloudFront to the server is plain HTTP, so session and admin keys are not encrypted on it; encrypting it needs a domain. Acceptable for playtests, not for paid sessions.

| Item | Always on, USD/month | Started only for tests (40 h/month) |
| --- | --- | --- |
| EC2 t4g.small, about 0.019 USD/h | 14 | 0.80 |
| Public IPv4 address, 0.005 USD/h, charged also while stopped | 3.65 | 3.65 |
| 20 GB disk | 2 | 2 |
| S3, logs | under 1 | under 1 |
| CloudFront traffic (pay-as-you-go, 1 TB/month free) | 0 | 0 |
| **Total, before tax** | **about 20** | **about 7** |

A 10-player hour with 100 enemies sends about 0.8 GB (`npm run soak`), far inside the free traffic.

**Cap to set: 25 EUR per month**, with an AWS budget alert at 15 EUR. One-off costs: none.

## The alternative: what `docs/03-system-design.md` names

Fargate (0.5 vCPU, 1 GB, ARM) behind a load balancer and CloudFront: load balancer about 20, three public IPv4 addresses 11, Fargate about 17, rest about 2, so **about 50 USD per month** always on. It restarts a crashed server by itself and deploys without a gap. Worth it once sessions are paid for, not for playtests. Moving over later changes the infrastructure, not the game code.

## Steps

Once, from a root session, only on the owner's instruction (the agent cannot do these as `crawl-agent`):

1. A VPC and a subnet tagged `Project=crawl`.
2. The CloudFront distribution, tagged `Project=crawl`.
3. A GitHub deploy role (`crawl-owner-deploy`) with OIDC, and shell access to the server through SSM.
4. The budget alert (needs the owner's email address).

Then as `crawl-agent`: bucket, security group, server, deploy workflow.

Code first, free, before anything is public:

- The game takes the server address from the page it came from (`wss`, same origin) instead of port 8787.
- **A key for creating sessions.** Today anyone who finds the server can create one, and the 10-player test needs team sessions. Without the key a caller gets a trial or nothing.
- A health check, and the server restarting itself after a crash (systemd).

## Not in this plan

Voice chat (M2) needs a media server and its own estimate. A domain (optional, roughly 10 to 15 USD per year).

## Prices

Looked up on 2026-12-22 from search results, mostly third-party pages; AWS's own regional tables did not come through. Check them in the AWS pricing calculator before approving. The load balancer rate (0.027 USD/h) and the Fargate ARM rates are the least certain.
