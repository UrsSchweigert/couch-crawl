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

## Spend

The cap is in `ops/SPEND.md`. Until the owner sets an AWS cap it is 0 EUR: nothing that costs money is created.
