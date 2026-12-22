#!/usr/bin/env python3
"""The one-time setup of PLAN-M1.md that `crawl-agent` may not do. Run from an admin session,
only on the owner's instruction:  python3 -I infra/aws/setup_owner.py

It touches only things named or tagged crawl, and may be run again to finish a partial run.
Its settings on those are rewritten each time. DNS records are only ever added, never changed.
`--alert-email <address>` adds the budget alert. No account id is stored in the repository.
"""

import argparse
import json
import subprocess
import sys
import time

REGION = "eu-central-1"
ZONE = "derschweigert.de."
SITE = "couchcrawl.derschweigert.de"
GAME = f"game.{SITE}"
WEB_BUCKET = "crawl-web-couchcrawl"
DEPLOY_BUCKET = "crawl-deploy-couchcrawl"
# GitHub's name for a deploy job of this repository (with its permanent ids), environment "aws".
# The environment keeps the other workflows with a token on main from using the role.
SUBJECT = "repo:UrsSchweigert@132881530/couch-crawl@1488365481:environment:aws"
TAGS = [{"Key": "Project", "Value": "crawl"}]


def aws(*args, region=REGION, check=True):
    run = subprocess.run(
        ["aws", *args, "--region", region, "--output", "json"], capture_output=True, text=True
    )
    if run.returncode:
        if check:
            sys.exit(f"aws {' '.join(args[:2])} failed: {run.stderr.strip()}")
        return None
    return json.loads(run.stdout) if run.stdout.strip() else {}


def js(value):
    return json.dumps(value, separators=(",", ":"))


def allow(actions, resources="*", condition=None):
    statement = {"Effect": "Allow", "Action": actions, "Resource": resources}
    if condition:
        statement["Condition"] = condition
    return statement


def name_tags(name):
    return [*TAGS, {"Key": "Name", "Value": name}]


def ec2_tags(kind, name):
    return js([{"ResourceType": kind, "Tags": name_tags(name)}])


def ec2_find(command, key, name):
    found = aws("ec2", command, "--filters", f"Name=tag:Name,Values={name}",
                "Name=tag:Project,Values=crawl")[key]
    return found[0] if found else None


def network():
    vpc = ec2_find("describe-vpcs", "Vpcs", "crawl-vpc")
    if not vpc:
        vpc = aws("ec2", "create-vpc", "--cidr-block", "10.42.0.0/16",
                  "--tag-specifications", ec2_tags("vpc", "crawl-vpc"))["Vpc"]
    vpc_id = vpc["VpcId"]
    aws("ec2", "modify-vpc-attribute", "--vpc-id", vpc_id, "--enable-dns-hostnames", '{"Value":true}')
    subnet = ec2_find("describe-subnets", "Subnets", "crawl-public")
    if not subnet:
        subnet = aws("ec2", "create-subnet", "--vpc-id", vpc_id, "--cidr-block", "10.42.0.0/24",
                     "--tag-specifications", ec2_tags("subnet", "crawl-public"))["Subnet"]
    subnet_id = subnet["SubnetId"]
    aws("ec2", "modify-subnet-attribute", "--subnet-id", subnet_id,
        "--map-public-ip-on-launch", '{"Value":true}')
    gateway = ec2_find("describe-internet-gateways", "InternetGateways", "crawl-igw")
    if not gateway:
        gateway = aws("ec2", "create-internet-gateway", "--tag-specifications",
                      ec2_tags("internet-gateway", "crawl-igw"))["InternetGateway"]
    gateway_id = gateway["InternetGatewayId"]
    if not gateway.get("Attachments"):
        aws("ec2", "attach-internet-gateway", "--internet-gateway-id", gateway_id, "--vpc-id", vpc_id)
    table = ec2_find("describe-route-tables", "RouteTables", "crawl-routes")
    if not table:
        table = aws("ec2", "create-route-table", "--vpc-id", vpc_id, "--tag-specifications",
                    ec2_tags("route-table", "crawl-routes"))["RouteTable"]
    table_id = table["RouteTableId"]
    if not any(r.get("DestinationCidrBlock") == "0.0.0.0/0" for r in table.get("Routes", [])):
        aws("ec2", "create-route", "--route-table-id", table_id,
            "--destination-cidr-block", "0.0.0.0/0", "--gateway-id", gateway_id)
    if not any(a.get("SubnetId") == subnet_id for a in table.get("Associations", [])):
        aws("ec2", "associate-route-table", "--route-table-id", table_id, "--subnet-id", subnet_id)
    print("network ready")


def bucket(name):
    if aws("s3api", "head-bucket", "--bucket", name, check=False) is None:
        aws("s3api", "create-bucket", "--bucket", name,
            "--create-bucket-configuration", f"LocationConstraint={REGION}")
    else:
        # It answered, so it is in this account. Untagged: a run stopped half way.
        tags = aws("s3api", "get-bucket-tagging", "--bucket", name, check=False)
        if tags and TAGS[0] not in tags["TagSet"]:
            sys.exit(f"bucket {name} belongs to something else")
    aws("s3api", "put-bucket-tagging", "--bucket", name, "--tagging", js({"TagSet": TAGS}))
    aws("s3api", "put-public-access-block", "--bucket", name, "--public-access-block-configuration",
        "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true")


def zone_id():
    zones = aws("route53", "list-hosted-zones-by-name", "--dns-name", ZONE)["HostedZones"]
    for zone in zones:
        if zone["Name"] == ZONE and not zone["Config"]["PrivateZone"]:
            return zone["Id"].split("/")[-1]
    sys.exit(f"no public zone {ZONE}")


def record(zone, name, kind):
    found = aws("route53", "list-resource-record-sets", "--hosted-zone-id", zone,
                "--start-record-name", name, "--start-record-type", kind, "--max-items", "1")
    sets = found["ResourceRecordSets"]
    wanted = name.rstrip(".") + "."
    return sets[0] if sets and sets[0]["Name"] == wanted and sets[0]["Type"] == kind else None


def same_record(found, wanted):
    if "AliasTarget" in wanted:
        target = found.get("AliasTarget", {}).get("DNSName", "").rstrip(".")
        return target == wanted["AliasTarget"]["DNSName"].rstrip(".")
    return found.get("ResourceRecords") == wanted["ResourceRecords"]


def create_record(zone, values):
    found = record(zone, values["Name"], values["Type"])
    if found:
        if not same_record(found, values):
            sys.exit(f"{values['Name']} {values['Type']} exists and says something else")
        return
    aws("route53", "change-resource-record-sets", "--hosted-zone-id", zone,
        "--change-batch", js({"Changes": [{"Action": "CREATE", "ResourceRecordSet": values}]}))


def certificate(zone):
    listed = aws("acm", "list-certificates", region="us-east-1")["CertificateSummaryList"]
    arn = None
    for found in listed:
        if found["DomainName"] != SITE or found.get("Status") not in ("ISSUED", "PENDING_VALIDATION"):
            continue
        tags = aws("acm", "list-tags-for-certificate", "--certificate-arn",
                   found["CertificateArn"], region="us-east-1")["Tags"]
        if TAGS[0] in tags:
            arn = found["CertificateArn"]
    if not arn:
        arn = aws("acm", "request-certificate", "--domain-name", SITE, "--validation-method", "DNS",
                  "--tags", js(TAGS), region="us-east-1")["CertificateArn"]
    for _ in range(60):
        cert = aws("acm", "describe-certificate", "--certificate-arn", arn, region="us-east-1")["Certificate"]
        check = (cert.get("DomainValidationOptions") or [{}])[0].get("ResourceRecord")
        if check:
            create_record(zone, {"Name": check["Name"], "Type": check["Type"], "TTL": 300,
                                 "ResourceRecords": [{"Value": check["Value"]}]})
        if cert["Status"] == "ISSUED":
            print("certificate issued")
            return arn
        time.sleep(10)
    sys.exit("the certificate is not issued yet; run again later")


def distribution(cert):
    listed = aws("cloudfront", "list-distributions").get("DistributionList", {}).get("Items", [])
    for found in listed:
        if SITE in found.get("Aliases", {}).get("Items", []):
            tags = aws("cloudfront", "list-tags-for-resource", "--resource", found["ARN"])["Tags"]["Items"]
            if TAGS[0] not in tags:
                sys.exit(f"a distribution without the project tag already serves {SITE}")
            return found
    controls = aws("cloudfront", "list-origin-access-controls")["OriginAccessControlList"].get("Items", [])
    control = next((c["Id"] for c in controls if c["Name"] == "crawl-web"), None)
    if not control:
        control = aws("cloudfront", "create-origin-access-control", "--origin-access-control-config", js(
            {"Name": "crawl-web", "SigningProtocol": "sigv4", "SigningBehavior": "always",
             "OriginAccessControlOriginType": "s3"}))["OriginAccessControl"]["Id"]
    config = {
        "CallerReference": "crawl-web",
        "Comment": "crawl",
        "Enabled": True,
        "Aliases": {"Quantity": 1, "Items": [SITE]},
        "DefaultRootObject": "index.html",
        "PriceClass": "PriceClass_100",
        "HttpVersion": "http2and3",
        "IsIPV6Enabled": True,
        "Origins": {"Quantity": 1, "Items": [{
            "Id": "web",
            "DomainName": f"{WEB_BUCKET}.s3.{REGION}.amazonaws.com",
            "S3OriginConfig": {"OriginAccessIdentity": ""},
            "OriginAccessControlId": control,
        }]},
        "DefaultCacheBehavior": {
            "TargetOriginId": "web",
            "ViewerProtocolPolicy": "redirect-to-https",
            "Compress": True,
            # AWS's managed policy CachingOptimized.
            "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6",
        },
        "ViewerCertificate": {"ACMCertificateArn": cert, "SSLSupportMethod": "sni-only",
                              "MinimumProtocolVersion": "TLSv1.2_2021"},
    }
    made = aws("cloudfront", "create-distribution-with-tags", "--distribution-config-with-tags",
               js({"DistributionConfig": config, "Tags": {"Items": TAGS}}))["Distribution"]
    return made


def role(name, trust, statements, profile=False):
    document = js({"Version": "2012-10-17", "Statement": [trust]})
    found = aws("iam", "get-role", "--role-name", name, check=False)
    if found is None:
        aws("iam", "create-role", "--role-name", name, "--tags", js(TAGS),
            "--assume-role-policy-document", document)
    else:
        if TAGS[0] not in found["Role"].get("Tags", []):
            sys.exit(f"role {name} exists without the project tag")
        aws("iam", "update-assume-role-policy", "--role-name", name, "--policy-document", document)
    aws("iam", "put-role-policy", "--role-name", name, "--policy-name", name,
        "--policy-document", js({"Version": "2012-10-17", "Statement": statements}))
    if not profile:
        return
    holder = aws("iam", "get-instance-profile", "--instance-profile-name", name, check=False)
    if holder is None:
        aws("iam", "create-instance-profile", "--instance-profile-name", name, "--tags", js(TAGS))
        held = []
    else:
        held = [r["RoleName"] for r in holder["InstanceProfile"]["Roles"]]
    if not held:
        aws("iam", "add-role-to-instance-profile", "--instance-profile-name", name, "--role-name", name)
    elif held != [name]:
        sys.exit(f"instance profile {name} holds another role: {held}")


def service(name):
    return {"Effect": "Allow", "Principal": {"Service": name}, "Action": "sts:AssumeRole"}


def roles(account, zone, distribution_arn):
    logs = f"arn:aws:logs:{REGION}:{account}:log-group:/crawl/*"
    writing = allow(["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"], logs)
    # The server: fetch its program, write its log, and point one name at itself.
    role("crawl-pass-game", service("ec2.amazonaws.com"), [
        allow("s3:GetObject", f"arn:aws:s3:::{DEPLOY_BUCKET}/*"),
        writing,
        allow("route53:ChangeResourceRecordSets", f"arn:aws:route53:::hostedzone/{zone}", {
            "ForAllValues:StringEquals": {
                "route53:ChangeResourceRecordSetsNormalizedRecordNames": [GAME],
                "route53:ChangeResourceRecordSetsRecordTypes": ["A"],
                "route53:ChangeResourceRecordSetsActions": ["CREATE", "UPSERT"],
            },
            # Without this a request lacking those keys would pass "for all values".
            "Null": {"route53:ChangeResourceRecordSetsNormalizedRecordNames": "false"},
        }),
    ], profile=True)
    role("crawl-pass-start", service("lambda.amazonaws.com"), [
        allow("ec2:DescribeInstances"),
        allow("ec2:StartInstances", f"arn:aws:ec2:{REGION}:{account}:instance/*",
              {"StringEquals": {"aws:ResourceTag/Project": "crawl"}}),
        writing,
    ])
    github = "token.actions.githubusercontent.com"
    role("crawl-owner-deploy", {
        "Effect": "Allow",
        "Principal": {"Federated": f"arn:aws:iam::{account}:oidc-provider/{github}"},
        "Action": "sts:AssumeRoleWithWebIdentity",
        "Condition": {"StringEquals": {f"{github}:aud": "sts.amazonaws.com",
                                       f"{github}:sub": SUBJECT}},
    }, [
        allow(["s3:PutObject", "s3:DeleteObject", "s3:ListBucket"],
              [f"arn:aws:s3:::{b}{suffix}" for b in (WEB_BUCKET, DEPLOY_BUCKET) for suffix in ("", "/*")]),
        allow("cloudfront:CreateInvalidation", distribution_arn),
    ])
    print("roles ready")


def budget(account, email):
    """For the project's share of the bill. Budgets count in USD, so it warns a little early."""
    # Counting by tag starts once billing has seen the tag, about a day after the first resource.
    aws("ce", "update-cost-allocation-tags-status", "--cost-allocation-tags-status",
        "TagKey=Project,Status=Active", region="us-east-1", check=False)
    name = "crawl-monthly"
    if aws("budgets", "describe-budget", "--account-id", account, "--budget-name", name,
           region="us-east-1", check=False) is None:
        aws("budgets", "create-budget", "--account-id", account, "--budget", js({
            "BudgetName": name, "BudgetType": "COST", "TimeUnit": "MONTHLY",
            "BudgetLimit": {"Amount": "10", "Unit": "USD"},
            "CostFilters": {"TagKeyValue": ["user:Project$crawl"]},
        }), "--notifications-with-subscribers", js([{
            "Notification": {"NotificationType": "ACTUAL", "ComparisonOperator": "GREATER_THAN",
                             "Threshold": 5, "ThresholdType": "ABSOLUTE_VALUE"},
            "Subscribers": [{"SubscriptionType": "EMAIL", "Address": email}],
        }]), region="us-east-1")
    print("budget alert set")


def main():
    options = argparse.ArgumentParser()
    options.add_argument("--alert-email")
    email = options.parse_args().alert_email
    account = aws("sts", "get-caller-identity")["Account"]
    zone = zone_id()
    providers = aws("iam", "list-open-id-connect-providers")["OpenIDConnectProviderList"]
    if not any(p["Arn"].endswith("token.actions.githubusercontent.com") for p in providers):
        sys.exit("the account has no GitHub sign-in provider")
    network()
    for name in (WEB_BUCKET, DEPLOY_BUCKET):
        bucket(name)
    cert = certificate(zone)
    site = distribution(cert)
    aws("s3api", "put-bucket-policy", "--bucket", WEB_BUCKET, "--policy", js({
        "Version": "2012-10-17",
        "Statement": [{**allow("s3:GetObject", f"arn:aws:s3:::{WEB_BUCKET}/*",
                               {"StringEquals": {"AWS:SourceArn": site["ARN"]}}),
                       "Principal": {"Service": "cloudfront.amazonaws.com"}}],
    }))
    for kind in ("A", "AAAA"):
        create_record(zone, {"Name": SITE, "Type": kind, "AliasTarget": {
            "HostedZoneId": "Z2FDTNDATAQYW2",  # CloudFront's, the same for every distribution
            "DNSName": site["DomainName"], "EvaluateTargetHealth": False}})
    print("site name points to CloudFront")
    roles(account, zone, site["ARN"])
    if email:
        budget(account, email)


if __name__ == "__main__":
    main()
