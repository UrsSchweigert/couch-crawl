#!/usr/bin/env python3
"""Creates the IAM user `crawl-agent` and its policies. Run by the owner, or with the
owner's go-ahead, from an admin session:  python3 -I infra/aws/crawl_user.py

Safe to run again: policies get a new version. The access key is created only if the
`crawl-agent` profile does not exist yet, and is written to ~/.aws/credentials without
being printed. No account id or resource id is stored in the repository.

The limits:
- named resources must start with `crawl`; others must carry the tag Project=crawl
- resources that exist in the account and belong to something else are denied by id
- it cannot create or tag CloudFront distributions or certificates (tagging would let it claim
  another project's); an admin creates them with the tag, then the agent can update them
- EC2 only in a VPC and subnets tagged Project=crawl, which an admin creates
- roles named `crawl-owner-*` are the owner's and out of its reach; `crawl-pass-*` it can only hand on
- roles it creates are capped by the permissions boundary `crawl-boundary`
- it cannot change its own user or these policies
- only eu-central-1, apart from the global services
"""

import json
import os
import subprocess
import sys

USER = PROFILE = "crawl-agent"
REGION = "eu-central-1"
TAG = {"Project": "crawl"}


def aws(*args, check=True):
    run = subprocess.run(["aws", *args, "--output", "json"], capture_output=True, text=True)
    if run.returncode:
        if check:
            sys.exit(f"aws {' '.join(args[:2])} failed: {run.stderr.strip()}")
        return None
    return json.loads(run.stdout) if run.stdout.strip() else {}


def allow(actions, resources="*", condition=None):
    statement = {"Effect": "Allow", "Action": actions, "Resource": resources}
    if condition:
        statement["Condition"] = condition
    return statement


def deny(actions, resources="*", condition=None):
    return {**allow(actions, resources, condition), "Effect": "Deny"}


def tagged(kind):
    """kind: RequestTag (being created) or ResourceTag (exists already)."""
    return {"StringEquals": {f"aws:{kind}/{k}": v for k, v in TAG.items()}}


def policies(account, distributions, pools):
    def arn(service, resource, region="*"):
        return f"arn:aws:{service}:{region}:{account}:{resource}"

    s3 = ["arn:aws:s3:::crawl-*", "arn:aws:s3:::crawl-*/*"]
    logs = [
        arn("logs", f"log-group:{name}*") for name in ("crawl-", "/crawl/", "/ecs/crawl-", "/aws/lambda/crawl-")
    ]
    roles = f"arn:aws:iam::{account}:role/crawl-*"
    boundary = f"arn:aws:iam::{account}:policy/crawl-boundary"
    params = [arn("ssm", "parameter/crawl/*"), arn("secretsmanager", "secret:crawl*")]

    app = [
        allow("s3:*", s3),
        allow(["s3:ListAllMyBuckets", "s3:GetBucketLocation"]),
        allow("cloudformation:*", arn("cloudformation", "stack/crawl-*/*")),
        allow(["cloudformation:ValidateTemplate", "cloudformation:ListStacks"]),
        allow("ecr:*", arn("ecr", "repository/crawl-*")),
        allow("ecr:GetAuthorizationToken"),
        allow(
            "ecs:*",
            [arn("ecs", r) for r in ("cluster/crawl-*", "service/crawl-*/*", "task/crawl-*/*", "task-definition/crawl-*:*")],
        ),
        allow("ecs:RegisterTaskDefinition", arn("ecs", "task-definition/crawl-*:*")),
        allow("ecs:List*"),
        allow(
            "elasticloadbalancing:*",
            [
                arn("elasticloadbalancing", f"{kind}/{shape}")
                for kind, shape in (
                    ("loadbalancer", "app/crawl-*"), ("loadbalancer", "net/crawl-*"),
                    ("listener", "app/crawl-*"), ("listener", "net/crawl-*"),
                    ("listener-rule", "app/crawl-*"), ("targetgroup", "crawl-*"),
                )
            ],
        ),
        allow("elasticloadbalancing:Describe*"),
        allow("logs:*", logs),
        allow("logs:DescribeLogGroups"),
        allow("dynamodb:*", arn("dynamodb", "table/crawl-*")),
        allow("lambda:*", arn("lambda", "function:crawl-*")),
        allow(["ssm:*Parameter*", "secretsmanager:*"], params),
        allow("ssm:GetParameter*", "arn:aws:ssm:*::parameter/aws/service/*"),
        allow(
            ["iam:CreateRole", "iam:PutRolePolicy", "iam:AttachRolePolicy", "iam:DetachRolePolicy",
             "iam:DeleteRolePolicy", "iam:PutRolePermissionsBoundary"],
            roles,
            {"ArnEquals": {"iam:PermissionsBoundary": boundary}},
        ),
        allow(
            ["iam:GetRole*", "iam:ListRole*", "iam:ListAttachedRolePolicies", "iam:DeleteRole",
             "iam:UpdateRole*", "iam:UpdateAssumeRolePolicy", "iam:TagRole", "iam:UntagRole"],
            roles,
        ),
        allow("iam:*InstanceProfile*", [f"arn:aws:iam::{account}:instance-profile/crawl-*", roles]),
        allow(
            ["iam:CreatePolicy*", "iam:DeletePolicy*", "iam:GetPolicy*", "iam:ListPolicyVersions"],
            f"arn:aws:iam::{account}:policy/crawl-*",
        ),
        allow(
            "iam:PassRole",
            roles,
            {"StringEquals": {"iam:PassedToService": ["ecs-tasks.amazonaws.com", "lambda.amazonaws.com", "ec2.amazonaws.com"]}},
        ),
        allow(
            "iam:CreateServiceLinkedRole",
            f"arn:aws:iam::{account}:role/aws-service-role/*",
            {"StringEquals": {"iam:AWSServiceName": ["ecs.amazonaws.com", "elasticloadbalancing.amazonaws.com"]}},
        ),
        allow("iam:GetOpenIDConnectProvider", f"arn:aws:iam::{account}:oidc-provider/token.actions.githubusercontent.com"),
    ]

    ec2 = lambda kind: arn("ec2", f"{kind}/*")
    edge = [
        allow(["ec2:Describe*", "cloudfront:List*", "acm:ListCertificates", "cognito-idp:ListUserPools",
               "cognito-idp:DescribeUserPoolDomain", "ce:GetCostAndUsage", "budgets:ViewBudget"]),
        allow(["cloudfront:GetCachePolicy*", "cloudfront:GetOriginAccessControl*",
               "cloudfront:GetOriginRequestPolicy*", "cloudfront:GetResponseHeadersPolicy*"]),
        allow("cloudfront:Get*", "*", tagged("ResourceTag")),
        # EC2 (the media server): small instances only, created with the tag.
        allow("ec2:RunInstances", ec2("instance"),
              {**tagged("RequestTag"), "StringLike": {"ec2:InstanceType": ["t3.*", "t4g.*"]}}),
        allow("ec2:RunInstances", ec2("volume"), tagged("RequestTag")),
        allow("ec2:RunInstances", ec2("network-interface"), tagged("RequestTag")),
        allow("ec2:RunInstances", [ec2(k) for k in ("subnet", "security-group", "network-interface")],
              tagged("ResourceTag")),
        allow("ec2:RunInstances", ec2("key-pair")),
        # Amazon's own images only: another snapshot could hold another project's data.
        allow("ec2:RunInstances", ["arn:aws:ec2:*::image/*", "arn:aws:ec2:*::snapshot/*"],
              {"StringEquals": {"ec2:Owner": "amazon"}}),
        allow("ec2:CreateSecurityGroup", ec2("security-group"), tagged("RequestTag")),
        allow("ec2:CreateSecurityGroup", ec2("vpc"), tagged("ResourceTag")),
        allow("ec2:AllocateAddress", ec2("elastic-ip"), tagged("RequestTag")),
        allow("ec2:CreateTags", ec2("*").replace("*/*", "*"),
              {"StringEquals": {"ec2:CreateAction": ["RunInstances", "CreateSecurityGroup", "AllocateAddress"]}}),
        allow(
            ["ec2:StartInstances", "ec2:StopInstances", "ec2:RebootInstances", "ec2:TerminateInstances",
             "ec2:DeleteSecurityGroup", "ec2:AuthorizeSecurityGroup*", "ec2:RevokeSecurityGroup*",
             "ec2:AssociateAddress", "ec2:DisassociateAddress", "ec2:ReleaseAddress"],
            "*",
            tagged("ResourceTag"),
        ),
        # CloudFront has ids, not names: the tag decides.
        allow(["cloudfront:UpdateDistribution", "cloudfront:DeleteDistribution", "cloudfront:CreateInvalidation"],
              "*", tagged("ResourceTag")),
        allow(["cloudfront:CreateOriginAccessControl", "cloudfront:CreateResponseHeadersPolicy"]),
        allow(["acm:DescribeCertificate", "acm:ListTagsForCertificate"], "*", tagged("ResourceTag")),
        allow("cognito-idp:CreateUserPool", "*", tagged("RequestTag")),
        allow("cognito-idp:*", arn("cognito-idp", "userpool/*"), tagged("ResourceTag")),
    ]

    others = [arn("cognito-idp", f"userpool/{pool}", region) for region, pool in pools]
    guard = [
        {"Effect": "Deny",
         "NotAction": ["iam:*", "sts:*", "cloudfront:*", "acm:*", "budgets:*", "ce:*"],
         "Resource": "*",
         "Condition": {"StringNotEquals": {"aws:RequestedRegion": REGION}}},
        deny(["ecs:RunTask", "ecs:StartTask"], "*",
             {"ArnNotLike": {"ecs:cluster": arn("ecs", "cluster/crawl-*")}}),
        deny("iam:*", f"arn:aws:iam::{account}:role/crawl-owner-*"),
        # `crawl-pass-*`: roles the owner wrote, which it may hand on and look at, nothing else.
        {"Effect": "Deny", "NotAction": ["iam:PassRole", "iam:GetRole"],
         "Resource": f"arn:aws:iam::{account}:role/crawl-pass-*"},
        deny(["iam:CreateInstanceProfile", "iam:DeleteInstanceProfile", "iam:AddRoleToInstanceProfile",
              "iam:RemoveRoleFromInstanceProfile", "iam:TagInstanceProfile", "iam:UntagInstanceProfile"],
             f"arn:aws:iam::{account}:instance-profile/crawl-pass-*"),
        deny("ec2:DescribeInstanceAttribute"),
        deny(
            ["iam:CreatePolicyVersion", "iam:DeletePolicy*", "iam:SetDefaultPolicyVersion"],
            [boundary, f"arn:aws:iam::{account}:policy/crawl-operator-*"],
        ),
        deny("iam:DeleteRolePermissionsBoundary"),
    ]
    if distributions:
        guard.append(deny(
            ["cloudfront:TagResource", "cloudfront:UntagResource", "cloudfront:Get*", "cloudfront:Update*",
             "cloudfront:Delete*", "cloudfront:CreateInvalidation"],
            distributions,
        ))
    if others:
        guard.append(deny("cognito-idp:*", others))

    # The most any role the agent creates can ever do.
    cap = [
        allow("s3:*", s3),
        allow("dynamodb:*", arn("dynamodb", "table/crawl-*")),
        allow("logs:*", logs),
        allow("ecr:*", arn("ecr", "repository/crawl-*")),
        allow("ecr:GetAuthorizationToken"),
        allow("ssm:GetParameter*", [params[0]]),
        allow("secretsmanager:GetSecretValue", [params[1]]),
        allow("lambda:*", arn("lambda", "function:crawl-*")),
        allow("cloudformation:*", arn("cloudformation", "stack/crawl-*/*")),
        allow(["ecs:UpdateService", "ecs:DescribeServices"], arn("ecs", "service/crawl-*/*")),
        allow("ecs:RegisterTaskDefinition", arn("ecs", "task-definition/crawl-*:*")),
        allow("iam:PassRole", roles, {"StringEquals": {"iam:PassedToService": "ecs-tasks.amazonaws.com"}}),
        allow("cloudfront:CreateInvalidation", "*", tagged("ResourceTag")),
        allow("cognito-idp:*", arn("cognito-idp", "userpool/*"), tagged("ResourceTag")),
    ]
    return {"crawl-boundary": cap, "crawl-operator-app": app,
            "crawl-operator-edge": edge, "crawl-operator-guard": guard}


def put_policy(account, name, statements):
    document = json.dumps({"Version": "2012-10-17", "Statement": statements}, separators=(",", ":"))
    arn = f"arn:aws:iam::{account}:policy/{name}"
    if aws("iam", "get-policy", "--policy-arn", arn, check=False) is None:
        aws("iam", "create-policy", "--policy-name", name, "--policy-document", document,
            "--tags", "Key=Project,Value=crawl")
    else:
        versions = aws("iam", "list-policy-versions", "--policy-arn", arn)["Versions"]
        old = [v for v in versions if not v["IsDefaultVersion"]]
        if len(versions) >= 5:
            aws("iam", "delete-policy-version", "--policy-arn", arn, "--version-id", old[-1]["VersionId"])
        aws("iam", "create-policy-version", "--policy-arn", arn, "--policy-document", document,
            "--set-as-default")
    print(f"policy {name}: {len(document)} characters")
    return arn


def main():
    account = aws("sts", "get-caller-identity")["Account"]
    found = aws("cloudfront", "list-distributions").get("DistributionList", {}).get("Items", [])
    # Distributions tagged Project=crawl are ours and stay editable.
    distributions = [
        d["ARN"] for d in found
        if TAG.items() - {t["Key"]: t["Value"] for t in
                          aws("cloudfront", "list-tags-for-resource", "--resource", d["ARN"])["Tags"]["Items"]}.items()
    ]
    pools = [
        (region, pool["Id"])
        for region in (REGION, "eu-west-1", "us-east-1")
        for pool in aws("cognito-idp", "list-user-pools", "--max-results", "60", "--region", region)["UserPools"]
        if not pool["Name"].startswith("crawl")
    ]

    arns = {name: put_policy(account, name, statements)
            for name, statements in policies(account, distributions, pools).items()}

    if aws("iam", "get-user", "--user-name", USER, check=False) is None:
        aws("iam", "create-user", "--user-name", USER, "--tags", "Key=Project,Value=crawl")
    for name, arn in arns.items():
        if name != "crawl-boundary":
            aws("iam", "attach-user-policy", "--user-name", USER, "--policy-arn", arn)
    print(f"user {USER}: policies attached")

    profiles = subprocess.run(["aws", "configure", "list-profiles"], capture_output=True, text=True).stdout
    if PROFILE in profiles.split():
        print(f"profile {PROFILE} exists; no new access key")
        return
    key = aws("iam", "create-access-key", "--user-name", USER)["AccessKey"]
    path = os.path.expanduser("~/.aws/credentials")
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    with os.fdopen(fd, "a") as out:
        out.write(f"\n[{PROFILE}]\naws_access_key_id = {key['AccessKeyId']}\n"
                  f"aws_secret_access_key = {key['SecretAccessKey']}\n")
    subprocess.run(["aws", "configure", "set", "region", REGION, "--profile", PROFILE], check=True)
    print(f"access key written to profile {PROFILE}")


if __name__ == "__main__":
    main()
