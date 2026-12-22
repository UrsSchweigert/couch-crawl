#!/usr/bin/env python3
"""Lets `crawl-agent` rent a render server: a spot instance that renders the art and ends
itself. Run from an admin session, only on the owner's instruction:

    python3 -I infra/aws/setup_render.py --profile <admin profile>

Creates one policy for crawl-agent and the server's role, both named crawl, and may be run
again. No account id is stored in the repository.

What it allows, and nothing more:
- spot instances only, of two 16 and 32 core types, tagged Project=crawl (the network,
  disk and image limits are those of crawl_user.py)
- the server may read and write only s3://crawl-deploy-couchcrawl/render/
"""

import argparse
import json
import subprocess
import sys

REGION = "eu-central-1"
USER = "crawl-agent"
POLICY = "crawl-operator-render"
ROLE = "crawl-pass-render"
BUCKET = "crawl-deploy-couchcrawl"
TYPES = ["c7i.4xlarge", "c7i.8xlarge"]
TAGS = [{"Key": "Project", "Value": "crawl"}]


def document(*statements):
    return json.dumps({"Version": "2012-10-17", "Statement": list(statements)}, separators=(",", ":"))


def allow(actions, resources="*", condition=None):
    statement = {"Effect": "Allow", "Action": actions, "Resource": resources}
    if condition:
        statement["Condition"] = condition
    return statement


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", required=True)
    profile = parser.parse_args().profile

    def aws(*args, check=True):
        run = subprocess.run(
            ["aws", *args, "--profile", profile, "--region", REGION, "--output", "json"],
            capture_output=True,
            text=True,
        )
        if run.returncode:
            if check:
                sys.exit(f"aws {' '.join(args[:2])} failed: {run.stderr.strip()}")
            return None
        return json.loads(run.stdout) if run.stdout.strip() else {}

    account = aws("sts", "get-caller-identity")["Account"]

    def arn(kind):
        return f"arn:aws:ec2:{REGION}:{account}:{kind}/*"

    policy = document(
        allow(
            "ec2:RunInstances",
            arn("instance"),
            {
                "StringEquals": {
                    "aws:RequestTag/Project": "crawl",
                    "ec2:InstanceMarketType": "spot",
                    "ec2:InstanceType": TYPES,
                }
            },
        ),
        allow("ec2:RunInstances", arn("spot-instances-request")),
        allow("ec2:GetConsoleOutput", arn("instance"), {"StringEquals": {"aws:ResourceTag/Project": "crawl"}}),
        allow("servicequotas:GetServiceQuota"),
    )
    policy_arn = f"arn:aws:iam::{account}:policy/{POLICY}"
    if aws("iam", "get-policy", "--policy-arn", policy_arn, check=False) is None:
        aws("iam", "create-policy", "--policy-name", POLICY, "--policy-document", policy,
            "--tags", "Key=Project,Value=crawl")
    else:
        versions = aws("iam", "list-policy-versions", "--policy-arn", policy_arn)["Versions"]
        old = [v for v in versions if not v["IsDefaultVersion"]]
        if len(versions) >= 5:
            aws("iam", "delete-policy-version", "--policy-arn", policy_arn, "--version-id", old[-1]["VersionId"])
        aws("iam", "create-policy-version", "--policy-arn", policy_arn, "--policy-document", policy,
            "--set-as-default")
    aws("iam", "attach-user-policy", "--user-name", USER, "--policy-arn", policy_arn)
    print(f"policy {POLICY} attached to {USER}")

    trust = document(
        {"Effect": "Allow", "Principal": {"Service": "ec2.amazonaws.com"}, "Action": "sts:AssumeRole"}
    )
    found = aws("iam", "get-role", "--role-name", ROLE, check=False)
    if found is None:
        aws("iam", "create-role", "--role-name", ROLE, "--assume-role-policy-document", trust,
            "--tags", json.dumps(TAGS))
    elif TAGS[0] not in found["Role"].get("Tags", []):
        sys.exit(f"role {ROLE} exists without the project tag")
    aws("iam", "put-role-policy", "--role-name", ROLE, "--policy-name", ROLE, "--policy-document",
        document(
            allow(["s3:GetObject", "s3:PutObject"], f"arn:aws:s3:::{BUCKET}/render/*"),
            allow("s3:ListBucket", f"arn:aws:s3:::{BUCKET}", {"StringLike": {"s3:prefix": "render/*"}}),
        ))
    holder = aws("iam", "get-instance-profile", "--instance-profile-name", ROLE, check=False)
    if holder is None:
        aws("iam", "create-instance-profile", "--instance-profile-name", ROLE, "--tags", json.dumps(TAGS))
        holder = {"InstanceProfile": {"Roles": []}}
    held = [r["RoleName"] for r in holder["InstanceProfile"]["Roles"]]
    if not held:
        aws("iam", "add-role-to-instance-profile", "--instance-profile-name", ROLE, "--role-name", ROLE)
    elif held != [ROLE]:
        sys.exit(f"instance profile {ROLE} holds another role: {held}")
    print(f"role {ROLE} ready")

    # A subnet in each of the other zones, beside the game's: spare spot capacity differs by zone.
    def first(command, key, name):
        found = aws("ec2", command, "--filters", f"Name=tag:Name,Values={name}",
                    "Name=tag:Project,Values=crawl")[key]
        return found[0] if found else None

    vpc = first("describe-vpcs", "Vpcs", "crawl-vpc")["VpcId"]
    routes = first("describe-route-tables", "RouteTables", "crawl-routes")
    for number, zone in ((1, "b"), (2, "c")):
        name = f"crawl-render-{zone}"
        subnet = first("describe-subnets", "Subnets", name)
        if not subnet:
            subnet = aws("ec2", "create-subnet", "--vpc-id", vpc, "--availability-zone", REGION + zone,
                         "--cidr-block", f"10.42.{number}.0/24", "--tag-specifications",
                         "ResourceType=subnet,Tags=[{Key=Project,Value=crawl},"
                         f"{{Key=Name,Value={name}}}]")["Subnet"]
        aws("ec2", "modify-subnet-attribute", "--subnet-id", subnet["SubnetId"],
            "--map-public-ip-on-launch", '{"Value":true}')
        if not any(a.get("SubnetId") == subnet["SubnetId"] for a in routes.get("Associations", [])):
            aws("ec2", "associate-route-table", "--route-table-id", routes["RouteTableId"],
                "--subnet-id", subnet["SubnetId"])
    print("subnets ready")

    # Spot needs AWS's own role once per account; "already exists" is fine.
    aws("iam", "create-service-linked-role", "--aws-service-name", "spot.amazonaws.com", check=False)
    print("spot ready")


if __name__ == "__main__":
    main()
