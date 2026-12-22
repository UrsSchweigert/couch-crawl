#!/usr/bin/env python3
"""What `crawl-agent` creates for PLAN-M1.md, after setup_owner.py: the security group, the
create key, the log groups, the start function, the uploads and the server. Safe to run again.

    python3 -I infra/aws/create.py --check                 look only, change nothing
    python3 -I infra/aws/create.py --zone-id <zone id>     create or update
    python3 -I infra/aws/create.py --replace               also replace the server machine

It always uses the profile `crawl-agent`. That profile has no access to Route 53, so the id of
the zone derschweigert.de has to be given once; it is then kept in SSM under /crawl/.
The create key is made here (or taken from CREATE_KEY), never printed and kept in SSM. No account
id, resource id or key is written to the repository.

The server runs from the first moment and stops itself after 30 idle minutes, or after 6 hours.
"""

import argparse
import hashlib
import json
import os
import secrets
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

PROFILE = "crawl-agent"
REGION = "eu-central-1"
SITE = "couchcrawl.derschweigert.de"
DEPLOY_BUCKET = "crawl-deploy-couchcrawl"
INSTANCE = "crawl-game"
FUNCTION = "crawl-start"
KEY_PARAMETER = "/crawl/create-key"
ZONE_PARAMETER = "/crawl/zone-id"
LOG_GROUPS = ("/crawl/game", "/crawl/start")
IMAGE = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
ALIVE = "pending,running,stopping,stopped"
HERE = Path(__file__).resolve().parent


def aws(*args, ok=(), allow_missing=False):
    """Runs one CLI command. An error whose text has one of `ok` returns None."""
    run = subprocess.run(
        ["aws", *args, "--profile", PROFILE, "--region", REGION, "--output", "json"],
        capture_output=True, text=True,
    )
    if run.returncode:
        if allow_missing or any(word in run.stderr for word in ok):
            return None
        sys.exit(f"aws {' '.join(args[:2])} failed: {run.stderr.strip()}")
    return json.loads(run.stdout) if run.stdout.strip() else {}


def tags(name):
    return [{"Key": "Project", "Value": "crawl"}, {"Key": "Name", "Value": name}]


def ec2_find(command, key, name):
    found = aws("ec2", command, "--filters", f"Name=tag:Name,Values={name}",
                "Name=tag:Project,Values=crawl")[key]
    return found[0] if found else None


def parameter(name):
    found = aws("ssm", "get-parameter", "--name", name, "--with-decryption",
                ok=("ParameterNotFound",))
    return found["Parameter"]["Value"] if found else None


def private_file(folder, name, text):
    """For values that must not appear in a process list."""
    path = Path(folder) / name
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT, 0o600), "w") as out:
        out.write(text)
    return path


def server_instances():
    found = aws("ec2", "describe-instances", "--filters", f"Name=tag:Name,Values={INSTANCE}",
                "Name=tag:Project,Values=crawl", f"Name=instance-state-name,Values={ALIVE}")
    return [i for r in found["Reservations"] for i in r["Instances"]]


def distribution():
    listed = aws("cloudfront", "list-distributions").get("DistributionList", {}).get("Items", [])
    return next((d for d in listed if SITE in d.get("Aliases", {}).get("Items", [])), None)


def function_url():
    found = aws("lambda", "get-function-url-config", "--function-name", FUNCTION,
                ok=("ResourceNotFoundException",))
    return found["FunctionUrl"] if found else None


def preflight():
    arn = aws("sts", "get-caller-identity")["Arn"]
    if not arn.endswith(f":user/{PROFILE}"):
        sys.exit(f"the profile {PROFILE} is not the user {PROFILE}")
    vpc = ec2_find("describe-vpcs", "Vpcs", "crawl-vpc")
    subnet = ec2_find("describe-subnets", "Subnets", "crawl-public")
    site = distribution()
    bucket = aws("s3api", "head-bucket", "--bucket", DEPLOY_BUCKET, allow_missing=True)
    if not (vpc and subnet and site and bucket is not None):
        sys.exit("setup_owner.py has not run completely: network, distribution or bucket missing")
    return arn.split(":")[4], vpc["VpcId"], subnet["SubnetId"], site["Id"]


def create_key(folder):
    stored = parameter(KEY_PARAMETER)
    key = os.environ.get("CREATE_KEY") or stored or secrets.token_urlsafe(18)
    # It travels in an HTTP header and an environment file.
    if not key.isascii() or not key.replace("-", "").replace("_", "").isalnum() or len(key) < 16:
        sys.exit("CREATE_KEY must be at least 16 letters, digits, - or _")
    if key != stored:
        request = private_file(folder, "key.json", json.dumps(
            {"Name": KEY_PARAMETER, "Value": key, "Type": "SecureString", "Overwrite": True}))
        aws("ssm", "put-parameter", "--cli-input-json", f"file://{request}")
    env = private_file(folder, "server.env", f"CREATE_KEY={key}\n")
    aws("s3api", "put-object", "--bucket", DEPLOY_BUCKET, "--key", "secrets/server.env",
        "--body", str(env))
    print("create key in place")
    return key


def log_groups():
    for name in LOG_GROUPS:
        aws("logs", "create-log-group", "--log-group-name", name, "--tags", "Project=crawl",
            ok=("ResourceAlreadyExistsException",))
        aws("logs", "put-retention-policy", "--log-group-name", name, "--retention-in-days", "14")


def limit_concurrency():
    """At most 2 copies of the start function at once, so calls to its public URL stay cheap."""
    settings = aws("lambda", "get-account-settings", allow_missing=True)
    limits = (settings or {}).get("AccountLimit", {})
    free = limits.get("UnreservedConcurrentExecutions")
    # AWS keeps 100 executions unreserved. The profile may not be allowed to read the figure.
    if free is None or free >= 102:
        run = aws("lambda", "put-function-concurrency", "--function-name", FUNCTION,
                  "--reserved-concurrent-executions", "2", allow_missing=True)
        if run is not None:
            print("start function limited to 2 at once")
            return
    print("WARNING: could not reserve a concurrency of 2 for the start function; the account's "
          "Lambda limit is probably too low (it must leave 100 unreserved). It stays unlimited "
          "up to the account limit.")


def start_function(account, key, folder):
    package = Path(folder) / "start.zip"
    with zipfile.ZipFile(package, "w") as out:
        out.write(HERE / "start" / "index.mjs", "index.mjs")
    environment = private_file(folder, "env.json", json.dumps({"Variables": {"CREATE_KEY": key}}))
    settings = [
        "--function-name", FUNCTION, "--runtime", "nodejs22.x", "--handler", "index.handler",
        "--role", f"arn:aws:iam::{account}:role/crawl-pass-start", "--timeout", "20",
        "--memory-size", "256", "--environment", f"file://{environment}",
        # Its role may write only under /crawl/.
        "--logging-config", "LogFormat=Text,LogGroup=/crawl/start",
    ]
    if aws("lambda", "get-function", "--function-name", FUNCTION,
           ok=("ResourceNotFoundException",)) is None:
        aws("lambda", "create-function", *settings, "--zip-file", f"fileb://{package}",
            "--architectures", "arm64", "--tags", "Project=crawl")
        aws("lambda", "wait", "function-active-v2", "--function-name", FUNCTION)
    else:
        aws("lambda", "update-function-configuration", *settings)
        aws("lambda", "wait", "function-updated-v2", "--function-name", FUNCTION)
        aws("lambda", "update-function-code", "--function-name", FUNCTION,
            "--zip-file", f"fileb://{package}")
        aws("lambda", "wait", "function-updated-v2", "--function-name", FUNCTION)

    cors = json.dumps({"AllowOrigins": [f"https://{SITE}"], "AllowMethods": ["POST"],
                       "AllowHeaders": ["x-create-key"]})
    verb = "update" if function_url() else "create"
    aws("lambda", f"{verb}-function-url-config", "--function-name", FUNCTION,
        "--auth-type", "NONE", "--cors", cors)
    # A public URL needs both permissions; the function itself checks the key.
    public = ["--function-name", FUNCTION, "--principal", "*"]
    aws("lambda", "add-permission", *public, "--statement-id", "url",
        "--action", "lambda:InvokeFunctionUrl", "--function-url-auth-type", "NONE",
        ok=("ResourceConflictException",))
    aws("lambda", "add-permission", *public, "--statement-id", "url-invoke",
        "--action", "lambda:InvokeFunction", "--invoked-via-function-url",
        ok=("ResourceConflictException",))
    limit_concurrency()
    print("start function ready")
    return function_url()


def security_group(vpc):
    found = aws("ec2", "describe-security-groups", "--filters", f"Name=vpc-id,Values={vpc}",
                f"Name=group-name,Values={INSTANCE}")["SecurityGroups"]
    if found:
        group = found[0]["GroupId"]
    else:
        group = aws("ec2", "create-security-group", "--group-name", INSTANCE, "--vpc-id", vpc,
                    "--description", "crawl game server: HTTP and HTTPS, no shell access",
                    "--tag-specifications",
                    json.dumps([{"ResourceType": "security-group", "Tags": tags(INSTANCE)}]))["GroupId"]
    # 80 for the certificate and the redirect, 443 for the game (TCP only).
    for port in (80, 443):
        aws("ec2", "authorize-security-group-ingress", "--group-id", group, "--protocol", "tcp",
            "--port", str(port), "--cidr", "0.0.0.0/0", ok=("InvalidPermission.Duplicate",))
    print("security group ready")
    return group


def server(subnet, group, zone, replace, folder):
    user_data = (HERE / "server" / "user-data.sh").read_text()
    for name, value in (("BUCKET", DEPLOY_BUCKET), ("ZONE_ID", zone), ("SITE", SITE)):
        user_data = user_data.replace(f"@{name}@", value)
    version = hashlib.sha256(user_data.encode()).hexdigest()[:16]
    found = server_instances()
    if found and not replace:
        old = {t["Key"]: t["Value"] for t in found[0].get("Tags", [])}.get("UserData")
        print(f"server exists ({found[0]['State']['Name']}); a new program is taken at its next start")
        if old != version:
            print("NOTE: user-data.sh has changed since the server was made; --replace applies it")
        return
    for instance in found:
        print("replacing the server")
        aws("ec2", "terminate-instances", "--instance-ids", instance["InstanceId"])
        aws("ec2", "wait", "instance-terminated", "--instance-ids", instance["InstanceId"])
    image = aws("ssm", "get-parameter", "--name", IMAGE)["Parameter"]["Value"]
    script = private_file(folder, "user-data.sh", user_data)
    specifications = [
        {"ResourceType": kind, "Tags": tags(INSTANCE)
         + ([{"Key": "UserData", "Value": version}] if kind == "instance" else [])}
        for kind in ("instance", "volume", "network-interface")
    ]
    aws("ec2", "run-instances", "--image-id", image, "--instance-type", "t4g.small",
        "--count", "1", "--subnet-id", subnet, "--security-group-ids", group,
        "--iam-instance-profile", "Name=crawl-pass-game",
        "--instance-initiated-shutdown-behavior", "stop",
        # No charges for CPU beyond the machine's credits.
        "--credit-specification", "CpuCredits=standard",
        "--metadata-options", "HttpTokens=required,HttpPutResponseHopLimit=1",
        "--block-device-mappings", json.dumps([{"DeviceName": "/dev/xvda", "Ebs": {
            "VolumeSize": 20, "VolumeType": "gp3", "DeleteOnTermination": True}}]),
        "--user-data", f"file://{script}", "--tag-specifications", json.dumps(specifications))
    print("server created; its first start takes a few minutes")


def check():
    preflight()
    print("setup_owner.py's network, distribution and bucket: found")
    print(f"zone id stored: {'yes' if parameter(ZONE_PARAMETER) else 'no, give --zone-id'}")
    print(f"create key stored: {'yes' if parameter(KEY_PARAMETER) else 'no'}")
    print(f"start function: {function_url() or 'not there'}")
    states = [i["State"]["Name"] for i in server_instances()]
    print(f"server: {', '.join(states) or 'not there'}")


def main():
    options = argparse.ArgumentParser(description="See the top of this file.")
    options.add_argument("--zone-id")
    options.add_argument("--check", action="store_true")
    options.add_argument("--replace", action="store_true")
    args = options.parse_args()
    if args.check:
        return check()
    account, vpc, subnet, site_id = preflight()
    zone = args.zone_id or parameter(ZONE_PARAMETER)
    if not zone:
        sys.exit("give the id of the zone derschweigert.de once: --zone-id <id>")
    zone = zone.removeprefix("/hostedzone/")
    if not zone.isalnum():
        sys.exit("that is not a zone id")
    aws("ssm", "put-parameter", "--name", ZONE_PARAMETER, "--value", zone, "--type", "String",
        "--overwrite")
    with tempfile.TemporaryDirectory() as folder:
        key = create_key(folder)
        log_groups()
        url = start_function(account, key, folder)
        # Before the server: its first boot fetches the program.
        environment = {**os.environ, "AWS_PROFILE": PROFILE, "AWS_REGION": REGION,
                       "VITE_START_URL": url, "DISTRIBUTION_ID": site_id}
        subprocess.run(["bash", str(HERE / "publish.sh")], env=environment, check=True)
        server(subnet, security_group(vpc), zone, args.replace, folder)
    role = (f'"arn:aws:iam::$(aws sts get-caller-identity --profile {PROFILE} '
            '--query Account --output text):role/crawl-owner-deploy"')
    print(f"""
Done. For the workflow "Deploy to AWS", set one secret (it holds the account id) and two
repository variables:
  gh secret set AWS_DEPLOY_ROLE --body {role}
  gh variable set AWS_DISTRIBUTION_ID --body {site_id}
  gh variable set START_URL --body {url}
Let only the main branch deploy through the GitHub environment "aws":
  gh api -X PUT 'repos/{{owner}}/{{repo}}/environments/aws' \\
    -F 'deployment_branch_policy[protected_branches]=false' \\
    -F 'deployment_branch_policy[custom_branch_policies]=true'
  gh api -X POST 'repos/{{owner}}/{{repo}}/environments/aws/deployment-branch-policies' -f name=main
The create key, for the admin page (https://{SITE}/admin/):
  aws ssm get-parameter --profile {PROFILE} --name {KEY_PARAMETER} --with-decryption \\
    --query Parameter.Value --output text""")


if __name__ == "__main__":
    main()
