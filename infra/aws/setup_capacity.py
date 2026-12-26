#!/usr/bin/env python3
"""Lets the workflow "Capacity test on AWS" rent its machine (capacity.py). Run once from an admin
session, only on the owner's instruction, after setup_owner.py. Safe to run again.

    python3 -I infra/aws/setup_capacity.py --profile <admin profile>
    python3 -I infra/aws/setup_capacity.py --profile <admin profile> --remove

It makes a security group and a role, both called crawl, and changes nothing that is there:
- crawl-capacity, a security group that lets nobody in
- crawl-owner-capacity, a role for GitHub jobs of this repository's `main` in the environment "aws"

What the role may do, and nothing more:
- start machines of the type t4g.small, called crawl-capacity, from Amazon's own images, with a gp3
  disk of 8 GB at most, in the project's subnet and in that one security group, and without any role
- end machines of that name, and read what they write to their console
- open and shut ports of that one security group. AWS cannot limit which ports or for whom;
  capacity.py opens 443 for the tester's address alone
- keep files under capacity/ in the deploy bucket
- look at lists of machines, subnets and security groups

What the role does not limit: how many such machines there are, how long they run, and their credit
mode ("unlimited" would cost extra). capacity.py starts one, in the mode "standard", which ends itself.

It can neither start, stop nor change the game server, nor reach its data. No account id is stored in
the repository.
"""

import argparse
import json
import subprocess
import sys

REGION = "eu-central-1"
BUCKET = "crawl-deploy-couchcrawl"
NAME = "crawl-capacity"
ROLE = "crawl-owner-capacity"
TYPE = "t4g.small"
# As in setup_cloud.py: a job of this repository in the environment "aws", which only main may use.
SUBJECT = "repo:UrsSchweigert@132881530/couch-crawl@1488365481:environment:aws"
GITHUB = "token.actions.githubusercontent.com"
# As long as the longest test.
SECONDS = 4 * 3600
TAGS = [{"Key": "Project", "Value": "crawl"}]


def document(*statements):
    return {"Version": "2012-10-17", "Statement": list(statements)}


def allow(actions, resources="*", condition=None):
    statement = {"Effect": "Allow", "Action": actions, "Resource": resources}
    if condition:
        statement["Condition"] = condition
    return statement


def policy(account):
    def arn(kind):
        return f"arn:aws:ec2:{REGION}:{account}:{kind}/*"

    new = {"aws:RequestTag/Project": "crawl", "aws:RequestTag/Name": NAME}
    ours = {"StringEquals": {"aws:ResourceTag/Project": "crawl", "aws:ResourceTag/Name": NAME}}
    return document(
        allow("ec2:RunInstances", arn("instance"), {"StringEquals": {**new, "ec2:InstanceType": TYPE}}),
        allow("ec2:RunInstances", arn("volume"),
              {"StringEquals": {**new, "ec2:VolumeType": "gp3"},
               "NumericLessThanEquals": {"ec2:VolumeSize": "8"}}),
        allow("ec2:RunInstances", arn("network-interface"), {"StringEquals": new}),
        allow("ec2:RunInstances", arn("subnet"), {"StringEquals": {"aws:ResourceTag/Project": "crawl"}}),
        allow("ec2:RunInstances", arn("security-group"), ours),
        allow("ec2:RunInstances",
              [f"arn:aws:ec2:{REGION}::image/*", f"arn:aws:ec2:{REGION}::snapshot/*"],
              {"StringEquals": {"ec2:Owner": "amazon"}}),
        allow("ec2:CreateTags", f"arn:aws:ec2:{REGION}:{account}:*/*",
              {"StringEquals": {"ec2:CreateAction": "RunInstances"}}),
        allow(["ec2:TerminateInstances", "ec2:GetConsoleOutput"], arn("instance"), ours),
        allow(["ec2:AuthorizeSecurityGroupIngress", "ec2:RevokeSecurityGroupIngress"],
              arn("security-group"), ours),
        allow(["ec2:DescribeInstances", "ec2:DescribeSubnets", "ec2:DescribeSecurityGroups"]),
        allow("ssm:GetParameters",
              f"arn:aws:ssm:{REGION}::parameter/aws/service/ami-amazon-linux-latest/*"),
        allow(["s3:PutObject", "s3:GetObject", "s3:DeleteObject"], f"arn:aws:s3:::{BUCKET}/capacity/*"),
    )


def trust(account):
    return document({
        "Effect": "Allow",
        "Principal": {"Federated": f"arn:aws:iam::{account}:oidc-provider/{GITHUB}"},
        "Action": "sts:AssumeRoleWithWebIdentity",
        "Condition": {"StringEquals": {f"{GITHUB}:aud": "sts.amazonaws.com", f"{GITHUB}:sub": SUBJECT}},
    })


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", required=True)
    parser.add_argument("--remove", action="store_true")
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
    role = aws("iam", "get-role", "--role-name", ROLE, missing=("NoSuchEntity",))
    if role and TAGS[0] not in role["Role"].get("Tags", []):
        sys.exit(f"role {ROLE} exists without the project tag")
    groups = aws("ec2", "describe-security-groups", "--filters", f"Name=group-name,Values={NAME}",
                 "Name=tag:Project,Values=crawl")["SecurityGroups"]

    if args.remove:
        if role:
            aws("iam", "delete-role-policy", "--role-name", ROLE, "--policy-name", ROLE,
                missing=("NoSuchEntity",))
            aws("iam", "delete-role", "--role-name", ROLE)
        for group in groups:
            aws("ec2", "delete-security-group", "--group-id", group["GroupId"])
        print("role and security group removed; delete the repository secret AWS_CAPACITY_ROLE too")
        return

    if role is None:
        aws("iam", "create-role", "--role-name", ROLE, "--assume-role-policy-document",
            json.dumps(trust(account)), "--tags", json.dumps(TAGS),
            "--max-session-duration", str(SECONDS))
    else:
        aws("iam", "update-assume-role-policy", "--role-name", ROLE, "--policy-document",
            json.dumps(trust(account)))
        aws("iam", "update-role", "--role-name", ROLE, "--max-session-duration", str(SECONDS))
    aws("iam", "put-role-policy", "--role-name", ROLE, "--policy-name", ROLE,
        "--policy-document", json.dumps(policy(account)))
    if not groups:
        vpcs = aws("ec2", "describe-vpcs", "--filters", "Name=tag:Name,Values=crawl-vpc",
                   "Name=tag:Project,Values=crawl")["Vpcs"]
        if not vpcs:
            sys.exit("no network crawl-vpc: run setup_owner.py first")
        aws("ec2", "create-security-group", "--group-name", NAME, "--vpc-id", vpcs[0]["VpcId"],
            "--description", "capacity test, open to the tester only", "--tag-specifications",
            f"ResourceType=security-group,Tags=[{{Key=Project,Value=crawl}},{{Key=Name,Value={NAME}}}]")
    print(f"""role and security group ready

For the workflow, one repository secret (it holds the account id):
  gh secret set AWS_CAPACITY_ROLE --body "arn:aws:iam::$(aws sts get-caller-identity --profile {args.profile} --query Account --output text):role/{ROLE}\"""")


if __name__ == "__main__":
    main()
