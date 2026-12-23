#!/usr/bin/env python3
"""What `crawl-agent` may not make for the account service and for GitHub's workflows. Run from an
admin session, only on the owner's instruction, after setup_owner.py, setup_mail.py and
setup_render.py. Safe to run again.

    python3 -I infra/aws/setup_cloud.py --profile <admin profile> --check    look only
    python3 -I infra/aws/setup_cloud.py --profile <admin profile>            create or update

It touches only things named crawl:
- crawl-pass-account, the role of the account function: its one table, its log, mail from the
  invitation address, one object of the deploy bucket, and the pictures of sessions
- crawl-account-timer, a rule that calls the function every 5 minutes
- a second policy on crawl-owner-deploy: the workflow may give the function a new program
- crawl-owner-render, the role of the workflow "Render on AWS"
No account id is stored in the repository.
"""

import argparse
import json
import subprocess
import sys

REGION = "eu-central-1"
SITE = "couchcrawl.derschweigert.de"
BUCKET = "crawl-deploy-couchcrawl"
PHOTO_BUCKET = "crawl-photos-couchcrawl"
FUNCTION = "crawl-account"
TIMER = "crawl-account-timer"
EVERY = "rate(5 minutes)"
ACCOUNT_ROLE = "crawl-pass-account"
DEPLOY_ROLE = "crawl-owner-deploy"
DEPLOY_POLICY = "crawl-owner-deploy-account"
RENDER_ROLE = "crawl-owner-render"
RENDER_SERVER_ROLE = "crawl-pass-render"
RENDER_TYPES = ["c7i.4xlarge", "c7i.8xlarge"]
# GitHub's name for a job of this repository (with its permanent ids) in the environment "aws",
# which lets only the main branch use it.
SUBJECT = "repo:UrsSchweigert@132881530/couch-crawl@1488365481:environment:aws"
GITHUB = "token.actions.githubusercontent.com"
TAGS = [{"Key": "Project", "Value": "crawl"}]


def document(*statements):
    return {"Version": "2012-10-17", "Statement": list(statements)}


def allow(actions, resources="*", condition=None):
    statement = {"Effect": "Allow", "Action": actions, "Resource": resources}
    if condition:
        statement["Condition"] = condition
    return statement


def account_policy(account):
    mail = f"arn:aws:ses:{REGION}:{account}"
    return document(
        # A transaction of several items is allowed by PutItem too.
        allow(["dynamodb:GetItem", "dynamodb:PutItem"],
              f"arn:aws:dynamodb:{REGION}:{account}:table/{FUNCTION}"),
        allow(["logs:CreateLogStream", "logs:PutLogEvents"],
              f"arn:aws:logs:{REGION}:{account}:log-group:/crawl/account:*"),
        # Raw: the invoices have a file attached.
        allow(["ses:SendEmail", "ses:SendRawEmail"],
              [f"{mail}:identity/{SITE}", f"{mail}:configuration-set/crawl-invitations"],
              {"StringEquals": {"ses:FromAddress": f"invite@{SITE}"}}),
        allow(["s3:PutObject", "s3:DeleteObject"],
              f"arn:aws:s3:::{BUCKET}/templates/invitation.json"),
        allow(["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], f"arn:aws:s3:::{PHOTO_BUCKET}/*"),
        # To delete all of a booking. Without it S3 also calls a picture that is gone "access denied".
        allow("s3:ListBucket", f"arn:aws:s3:::{PHOTO_BUCKET}"),
    )


def deploy_policy(account):
    return document(allow("lambda:UpdateFunctionCode",
                          f"arn:aws:lambda:{REGION}:{account}:function:{FUNCTION}"))


def render_policy(account):
    def arn(kind):
        return f"arn:aws:ec2:{REGION}:{account}:{kind}/*"

    ours = {"StringEquals": {"aws:ResourceTag/Project": "crawl"}}
    tagged = {"StringEquals": {"aws:RequestTag/Project": "crawl"}}
    return document(
        allow("ec2:RunInstances", arn("instance"), {"StringEquals": {
            "aws:RequestTag/Project": "crawl",
            "aws:RequestTag/Name": "crawl-render",
            "ec2:InstanceMarketType": "spot",
            "ec2:InstanceType": RENDER_TYPES,
        }}),
        allow("ec2:RunInstances", arn("volume"),
              {**tagged, "NumericLessThanEquals": {"ec2:VolumeSize": "30"}}),
        allow("ec2:RunInstances", arn("network-interface"), tagged),
        allow("ec2:RunInstances", [arn("subnet"), arn("security-group")], ours),
        allow("ec2:RunInstances", arn("spot-instances-request")),
        # Amazon's own images only.
        allow("ec2:RunInstances",
              [f"arn:aws:ec2:{REGION}::image/*", f"arn:aws:ec2:{REGION}::snapshot/*"],
              {"StringEquals": {"ec2:Owner": "amazon"}}),
        allow("ec2:CreateTags", f"arn:aws:ec2:{REGION}:{account}:*/*",
              {"StringEquals": {"ec2:CreateAction": "RunInstances"}}),
        # Render servers only: the game server has another name.
        allow("ec2:TerminateInstances", arn("instance"), {"StringEquals": {
            "aws:ResourceTag/Project": "crawl", "aws:ResourceTag/Name": "crawl-render"}}),
        allow(["ec2:DescribeInstances", "ec2:DescribeSubnets", "ec2:DescribeSecurityGroups",
               "ec2:DescribeVpcs"]),
        allow("ssm:GetParameters",
              f"arn:aws:ssm:{REGION}::parameter/aws/service/ami-amazon-linux-latest/*"),
        allow("iam:PassRole", f"arn:aws:iam::{account}:role/{RENDER_SERVER_ROLE}",
              {"StringEquals": {"iam:PassedToService": "ec2.amazonaws.com"}}),
        allow(["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], f"arn:aws:s3:::{BUCKET}/render/*"),
        allow("s3:ListBucket", f"arn:aws:s3:::{BUCKET}", {"StringLike": {"s3:prefix": "render/*"}}),
    )


def lambda_trust():
    return document({"Effect": "Allow", "Principal": {"Service": "lambda.amazonaws.com"},
                     "Action": "sts:AssumeRole"})


def github_trust(account):
    return document({
        "Effect": "Allow",
        "Principal": {"Federated": f"arn:aws:iam::{account}:oidc-provider/{GITHUB}"},
        "Action": "sts:AssumeRoleWithWebIdentity",
        "Condition": {"StringEquals": {f"{GITHUB}:aud": "sts.amazonaws.com", f"{GITHUB}:sub": SUBJECT}},
    })


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", required=True)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    def aws(*command, missing=()):
        run = subprocess.run(
            ["aws", *command, "--profile", args.profile, "--region", REGION, "--output", "json"],
            capture_output=True, text=True,
        )
        if run.returncode:
            if any(word in run.stderr for word in missing):
                return None
            sys.exit(f"aws {' '.join(command[:2])} failed: {run.stderr.strip()}")
        return json.loads(run.stdout) if run.stdout.strip() else {}

    account = aws("sts", "get-caller-identity")["Account"]
    wrong = []

    def role(name, trust, seconds=3600):
        found = aws("iam", "get-role", "--role-name", name, missing=("NoSuchEntity",))
        if found is None:
            if args.check:
                return wrong.append(f"role {name} is not there")
            aws("iam", "create-role", "--role-name", name, "--assume-role-policy-document",
                json.dumps(trust), "--tags", json.dumps(TAGS),
                "--max-session-duration", str(seconds))
            return
        if TAGS[0] not in found["Role"].get("Tags", []):
            sys.exit(f"role {name} exists without the project tag")
        if found["Role"]["AssumeRolePolicyDocument"] != trust:
            if args.check:
                return wrong.append(f"role {name} trusts something else")
            aws("iam", "update-assume-role-policy", "--role-name", name, "--policy-document",
                json.dumps(trust))
        if found["Role"].get("MaxSessionDuration") != seconds:
            if args.check:
                return wrong.append(f"role {name} has another longest session")
            aws("iam", "update-role", "--role-name", name, "--max-session-duration", str(seconds))

    def policy(role_name, name, wanted):
        found = aws("iam", "get-role-policy", "--role-name", role_name, "--policy-name", name,
                    missing=("NoSuchEntity",))
        if found and found["PolicyDocument"] == wanted:
            return
        if args.check:
            return wrong.append(f"policy {name} of {role_name} is {'different' if found else 'not there'}")
        aws("iam", "put-role-policy", "--role-name", role_name, "--policy-name", name,
            "--policy-document", json.dumps(wanted))

    for needed in (DEPLOY_ROLE, RENDER_SERVER_ROLE):
        if aws("iam", "get-role", "--role-name", needed, missing=("NoSuchEntity",)) is None:
            sys.exit(f"no role {needed}: run setup_owner.py and setup_render.py first")

    role(ACCOUNT_ROLE, lambda_trust())
    policy(ACCOUNT_ROLE, ACCOUNT_ROLE, account_policy(account))
    policy(DEPLOY_ROLE, DEPLOY_POLICY, deploy_policy(account))
    # As long as the longest render.
    role(RENDER_ROLE, github_trust(account), 4 * 3600)
    policy(RENDER_ROLE, RENDER_ROLE, render_policy(account))

    target = f"arn:aws:lambda:{REGION}:{account}:function:{FUNCTION}"
    rule = aws("events", "describe-rule", "--name", TIMER, missing=("ResourceNotFoundException",))
    targets = aws("events", "list-targets-by-rule", "--rule", TIMER)["Targets"] if rule else []
    if not (rule and rule.get("ScheduleExpression") == EVERY and rule.get("State") == "ENABLED"
            and [t["Arn"] for t in targets] == [target]):
        if args.check:
            wrong.append(f"timer {TIMER} is not as it should be")
        else:
            aws("events", "put-rule", "--name", TIMER, "--schedule-expression", EVERY,
                "--state", "ENABLED", "--tags", "Key=Project,Value=crawl")
            # The function may not be there yet; until it is, the calls go nowhere.
            aws("events", "put-targets", "--rule", TIMER, "--targets", f"Id=account,Arn={target}")

    # A rented render server needs this group; render.py on GitHub may not make it.
    group = aws("ec2", "describe-security-groups", "--filters", "Name=group-name,Values=crawl-render")
    if not group["SecurityGroups"]:
        print("note: no security group crawl-render yet; one local run of render.py makes it")

    for line in wrong:
        print(line)
    if args.check:
        print("all as it should be" if not wrong else f"{len(wrong)} to set up")
        return
    print("roles and timer ready")
    print(f"""
For the workflows, two repository secrets (they hold the account id) and three variables:
  gh secret set AWS_DEPLOY_ROLE --body "arn:aws:iam::$(aws sts get-caller-identity --profile {args.profile} --query Account --output text):role/{DEPLOY_ROLE}"
  gh secret set AWS_RENDER_ROLE --body "arn:aws:iam::$(aws sts get-caller-identity --profile {args.profile} --query Account --output text):role/{RENDER_ROLE}"
  gh variable set AWS_DISTRIBUTION_ID --body "$(aws cloudfront list-distributions --profile crawl-agent --query "DistributionList.Items[?contains(Aliases.Items, '{SITE}')].Id | [0]" --output text)"
  gh variable set START_URL --body "$(aws lambda get-function-url-config --function-name crawl-start --profile crawl-agent --region {REGION} --query FunctionUrl --output text)"
  gh variable set ACCOUNT_URL --body "$(aws lambda get-function-url-config --function-name {FUNCTION} --profile crawl-agent --region {REGION} --query FunctionUrl --output text)"   (after create.py --account)""")


if __name__ == "__main__":
    main()
