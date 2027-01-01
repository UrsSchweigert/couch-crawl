#!/usr/bin/env python3
"""What `crawl-agent` creates for PLAN-M1.md, after setup_owner.py: the security group, the
create key, the log groups, the start function, the uploads and the server. Safe to run again.

    python3 -I infra/aws/create.py --check                 look only, change nothing
    python3 -I infra/aws/create.py --zone-id <zone id>     create or update
    python3 -I infra/aws/create.py --replace               also replace the server machine
    OPERATOR_EMAILS=a@b,c@d python3 -I infra/aws/create.py --account
                                                           the account service, see README.md

It always uses the profile `crawl-agent`. That profile has no access to Route 53, so the id of
the zone derschweigert.de has to be given once; it is then kept in SSM under /crawl/.
The create key is made here (or taken from CREATE_KEY), never printed and kept in SSM. No account
id, resource id or key is written to the repository.

The server runs from the first moment and stops itself after 30 idle minutes, or after 24 hours.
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
# The second address; its parameter is there once the owner has switched to it (setup_domain.py).
NEW_SITE = "wickwardens.com"
SITE_PARAMETER = "/crawl/site"
# Where answers to mails arrive: only there once setup_replies.py has run, "off" after its --off.
REPLY_PARAMETER = "/crawl/reply-domain"
ANSWER_PARAMETER = "/crawl/answer-from"
STRIPE_PARAMETER = "/crawl/stripe-mode"
MAIL_BUCKET = "crawl-mail-couchcrawl"
# The pages call the functions from either.
ORIGINS = [f"https://{SITE}", f"https://{NEW_SITE}"]
# Who may call the account service from a browser page. The team lead's app (apps/mobile) is not
# one of them: its requests are sent by the phone itself (CapacitorHttp), where this does not apply.
ACCOUNT_CORS = {
    "AllowOrigins": ORIGINS,
    "AllowMethods": ["GET", "POST", "PUT", "DELETE"],
    "AllowHeaders": ["authorization", "content-type"],
    "MaxAge": 600,
}
DEPLOY_BUCKET = "crawl-deploy-couchcrawl"
# Only the account function may use it; the game server reads all of the deploy bucket.
PHOTO_BUCKET = "crawl-photos-couchcrawl"
PHOTO_DAYS = 30
INSTANCE = "crawl-game"
FUNCTION = "crawl-start"
KEY_PARAMETER = "/crawl/create-key"
ZONE_PARAMETER = "/crawl/zone-id"
LOG_GROUPS = ("/crawl/game", "/crawl/start", "/crawl/account")
ACCOUNT = "crawl-account"
ACCOUNT_ROLE = "crawl-pass-account"
ACCOUNT_KEY_PARAMETER = "/crawl/account-key"
SECRET_PARAMETER = "/crawl/account-secret"
OPERATORS_PARAMETER = "/crawl/operator-emails"
TIMER = "crawl-account-timer"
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


def function_url(name=FUNCTION):
    found = aws("lambda", "get-function-url-config", "--function-name", name,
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
    server_env(folder, key)
    print("create key in place")
    return key


def server_env(folder, create_key):
    """What the game server reads at every start."""
    lines = [f"CREATE_KEY={create_key}"]
    url, account_key = function_url(ACCOUNT), parameter(ACCOUNT_KEY_PARAMETER)
    if url and account_key:
        lines += [f"ACCOUNT_URL={url}", f"ACCOUNT_KEY={account_key}"]
    env = private_file(folder, "server.env", "".join(f"{line}\n" for line in lines))
    aws("s3api", "put-object", "--bucket", DEPLOY_BUCKET, "--key", "secrets/server.env",
        "--body", str(env))


def secret_parameter(folder, name, value):
    request = private_file(folder, "parameter.json", json.dumps(
        {"Name": name, "Value": value, "Type": "SecureString", "Overwrite": True}))
    aws("ssm", "put-parameter", "--cli-input-json", f"file://{request}")


def log_groups():
    for name in LOG_GROUPS:
        aws("logs", "create-log-group", "--log-group-name", name, "--tags", "Project=crawl",
            ok=("ResourceAlreadyExistsException",))
        aws("logs", "put-retention-policy", "--log-group-name", name, "--retention-in-days", "14")


def limit_concurrency(function=FUNCTION):
    """At most 2 copies of a function at once, so calls to its public URL stay cheap."""
    settings = aws("lambda", "get-account-settings", allow_missing=True)
    limits = (settings or {}).get("AccountLimit", {})
    free = limits.get("UnreservedConcurrentExecutions")
    # AWS keeps 100 executions unreserved. The profile may not be allowed to read the figure.
    if free is None or free >= 102:
        run = aws("lambda", "put-function-concurrency", "--function-name", function,
                  "--reserved-concurrent-executions", "2", allow_missing=True)
        if run is not None:
            print(f"{function} limited to 2 at once")
            return
    print(f"WARNING: could not reserve a concurrency of 2 for {function}; the account's "
          "Lambda limit is probably too low (it must leave 100 unreserved). It stays unlimited "
          "up to the account limit.")


def start_function(account, key, folder):
    package = Path(folder) / "start.zip"
    with zipfile.ZipFile(package, "w") as out:
        out.write(HERE / "start" / "index.mjs", "index.mjs")
    environment = private_file(folder, "env.json", json.dumps({"Variables": {"CREATE_KEY": key}}))
    settings = [
        "--function-name", FUNCTION, "--runtime", "nodejs24.x", "--handler", "index.handler",
        "--role", f"arn:aws:iam::{account}:role/crawl-pass-start", "--timeout", "20",
        "--memory-size", "256", "--environment", f"file://{environment}",
        # Its role may write only under /crawl/.
        "--logging-config", "LogFormat=Text,LogGroup=/crawl/start",
    ]
    put_function(FUNCTION, settings, package)
    cors = {"AllowOrigins": ORIGINS, "AllowMethods": ["POST"],
            "AllowHeaders": ["x-create-key"]}
    public_url(FUNCTION, cors)
    limit_concurrency()
    print("start function ready")
    return function_url()


def put_function(name, settings, package):
    """Makes the function, or gives it these settings and this program."""
    if aws("lambda", "get-function", "--function-name", name,
           ok=("ResourceNotFoundException",)) is None:
        aws("lambda", "create-function", *settings, "--zip-file", f"fileb://{package}",
            "--architectures", "arm64", "--tags", "Project=crawl")
        aws("lambda", "wait", "function-active-v2", "--function-name", name)
    else:
        aws("lambda", "update-function-configuration", *settings)
        aws("lambda", "wait", "function-updated-v2", "--function-name", name)
        aws("lambda", "update-function-code", "--function-name", name,
            "--zip-file", f"fileb://{package}")
        aws("lambda", "wait", "function-updated-v2", "--function-name", name)


def public_url(name, cors):
    verb = "update" if function_url(name) else "create"
    aws("lambda", f"{verb}-function-url-config", "--function-name", name,
        "--auth-type", "NONE", "--cors", json.dumps(cors))
    # A public URL needs both permissions; the function itself checks who calls.
    public = ["--function-name", name, "--principal", "*"]
    aws("lambda", "add-permission", *public, "--statement-id", "url",
        "--action", "lambda:InvokeFunctionUrl", "--function-url-auth-type", "NONE",
        ok=("ResourceConflictException",))
    aws("lambda", "add-permission", *public, "--statement-id", "url-invoke",
        "--action", "lambda:InvokeFunction", "--invoked-via-function-url",
        ok=("ResourceConflictException",))


def account_table():
    if aws("dynamodb", "describe-table", "--table-name", ACCOUNT,
           ok=("ResourceNotFoundException",)) is None:
        aws("dynamodb", "create-table", "--table-name", ACCOUNT,
            "--attribute-definitions", "AttributeName=pk,AttributeType=S",
            "--key-schema", "AttributeName=pk,KeyType=HASH",
            "--billing-mode", "PAY_PER_REQUEST",
            # A bound on what a flood can cost; one write of a full store takes 800 units.
            "--on-demand-throughput", "MaxReadRequestUnits=1000,MaxWriteRequestUnits=2000",
            "--deletion-protection-enabled", "--tags", "Key=Project,Value=crawl")
        aws("dynamodb", "wait", "table-exists", "--table-name", ACCOUNT)
    print("table ready")


def photo_bucket():
    """Pictures of sessions (docs/specs/pictures.md): private, and gone after 30 days by itself."""
    if aws("s3api", "head-bucket", "--bucket", PHOTO_BUCKET, allow_missing=True) is None:
        aws("s3api", "create-bucket", "--bucket", PHOTO_BUCKET,
            "--create-bucket-configuration", f"LocationConstraint={REGION}")
    aws("s3api", "put-public-access-block", "--bucket", PHOTO_BUCKET,
        "--public-access-block-configuration",
        "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true")
    aws("s3api", "put-bucket-lifecycle-configuration", "--bucket", PHOTO_BUCKET,
        "--lifecycle-configuration", json.dumps({"Rules": [{
            "ID": "delete", "Status": "Enabled", "Filter": {"Prefix": ""},
            "Expiration": {"Days": PHOTO_DAYS},
        }]}))
    aws("s3api", "put-bucket-tagging", "--bucket", PHOTO_BUCKET,
        "--tagging", json.dumps({"TagSet": tags(PHOTO_BUCKET)}))
    print("picture bucket ready")


def operator_emails(folder):
    """From the environment at the first run, then from SSM. Never printed, never in the repository."""
    given = os.environ.get("OPERATOR_EMAILS")
    if not given:
        given = parameter(OPERATORS_PARAMETER)
        if not given:
            sys.exit("give the operator's addresses once: OPERATOR_EMAILS=a@b,c@d python3 -I ...")
        return given
    addresses = [a.strip() for a in given.split(",") if a.strip()]
    if not addresses or any(a.count("@") != 1 or " " in a for a in addresses):
        sys.exit("OPERATOR_EMAILS is a comma-separated list of addresses")
    given = ",".join(addresses)
    secret_parameter(folder, OPERATORS_PARAMETER, given)
    return given


def random_parameter(folder, name):
    """Made once and then kept."""
    value = parameter(name)
    if not value:
        value = secrets.token_urlsafe(32)
        secret_parameter(folder, name, value)
    return value


def reply_settings(domain):
    """As setup_replies.py leaves them. After its --off, answers to earlier mails still arrive."""
    if not domain:
        return {}
    return {"MAIL_BUCKET": MAIL_BUCKET, **({} if domain == "off" else {"REPLY_DOMAIN": domain})}


def answer_settings(address):
    """As setup_replies.py --answer leaves them."""
    return {"ANSWER_FROM": address} if address and address != "off" else {}


def stripe_settings(mode):
    """As setup_stripe.py leaves them: real money is on only if that has said so. Anything else is off."""
    return {"STRIPE_MODE": mode} if mode in ("test", "live") else {}


def account_service():
    """Table, picture bucket, secrets, function, URL and pages. The role and the timer are setup_cloud.py's."""
    account, _, _, site_id = preflight()
    if aws("iam", "get-role", "--role-name", ACCOUNT_ROLE, ok=("NoSuchEntity",)) is None:
        sys.exit(f"no role {ACCOUNT_ROLE}: run setup_cloud.py from an admin session first")
    start_url, create = function_url(), parameter(KEY_PARAMETER)
    if not (start_url and create):
        sys.exit("run create.py without --account first: no start function or create key")
    site = parameter(SITE_PARAMETER) or SITE
    account_table()
    photo_bucket()
    log_groups()
    with tempfile.TemporaryDirectory() as folder:
        operators = operator_emails(folder)
        key = random_parameter(folder, ACCOUNT_KEY_PARAMETER)
        # Never to be changed: the hashes of sign-in codes and the keys of sessions' controls hang on it.
        hmac_key = random_parameter(folder, SECRET_PARAMETER)
        package = Path(folder) / "account.zip"
        subprocess.run(["bash", str(HERE / "build_account.sh"), str(package)], check=True)
        environment = private_file(folder, "env.json", json.dumps({"Variables": {
            "TABLE_NAME": ACCOUNT,
            "ACCOUNT_SECRET": hmac_key,
            "SERVER_KEY": key,
            "OPERATOR_EMAILS": operators,
            "SITE_URL": f"https://{site}/play/",
            "ACCOUNT_PAGE": f"https://{site}/admin/account.html",
            "START_URL": start_url,
            "CREATE_KEY": create,
            "DEPLOY_BUCKET": DEPLOY_BUCKET,
            "PHOTO_BUCKET": PHOTO_BUCKET,
            "MAIL_FROM": f"Wickwardens <invite@{site}>",
            "MAIL_CONFIGURATION_SET": "crawl-invitations",
            **reply_settings(parameter(REPLY_PARAMETER)),
            **answer_settings(parameter(ANSWER_PARAMETER)),
            **stripe_settings(parameter(STRIPE_PARAMETER)),
        }}))
        put_function(ACCOUNT, [
            "--function-name", ACCOUNT, "--runtime", "nodejs24.x", "--handler", "index.handler",
            "--role", f"arn:aws:iam::{account}:role/{ACCOUNT_ROLE}", "--timeout", "30",
            "--memory-size", "512", "--environment", f"file://{environment}",
            "--logging-config", "LogFormat=Text,LogGroup=/crawl/account",
        ], package)
        public_url(ACCOUNT, ACCOUNT_CORS)
        aws("lambda", "add-permission", "--function-name", ACCOUNT, "--statement-id", "timer",
            "--principal", "events.amazonaws.com", "--action", "lambda:InvokeFunction",
            "--source-arn", f"arn:aws:events:{REGION}:{account}:rule/{TIMER}",
            ok=("ResourceConflictException",))
        limit_concurrency(ACCOUNT)
        url = function_url(ACCOUNT)
        server_env(folder, create)
    print("account function ready; the game server takes its settings at its next start")
    environment = {**os.environ, "AWS_PROFILE": PROFILE, "AWS_REGION": REGION,
                   "VITE_START_URL": start_url, "VITE_ACCOUNT_URL": url, "DISTRIBUTION_ID": site_id}
    subprocess.run(["bash", str(HERE / "publish.sh")], env=environment, check=True)
    print(f"""
Done. For the workflow "Deploy to AWS" set one more repository variable:
  gh variable set ACCOUNT_URL --body {url}""")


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
        # What it uses above its share is billed, a cent or two for a session of ten, instead of the
        # game being slowed down (#120; approved by the owner, ops/SPEND.md).
        "--credit-specification", "CpuCredits=unlimited",
        "--metadata-options", "HttpTokens=required,HttpPutResponseHopLimit=1",
        "--block-device-mappings", json.dumps([{"DeviceName": "/dev/xvda", "Ebs": {
            "VolumeSize": 20, "VolumeType": "gp3", "DeleteOnTermination": True}}]),
        "--user-data", f"file://{script}", "--tag-specifications", json.dumps(specifications))
    print("server created; its first start takes a few minutes")


def check():
    preflight()
    print("setup_owner.py's network, distribution and bucket: found")
    print(f"address in links and mails: {parameter(SITE_PARAMETER) or SITE}")
    print(f"zone id stored: {'yes' if parameter(ZONE_PARAMETER) else 'no, give --zone-id'}")
    print(f"create key stored: {'yes' if parameter(KEY_PARAMETER) else 'no'}")
    print(f"start function: {function_url() or 'not there'}")
    states = [i["State"]["Name"] for i in server_instances()]
    print(f"server: {', '.join(states) or 'not there'}")
    role = aws("iam", "get-role", "--role-name", ACCOUNT_ROLE, ok=("NoSuchEntity",))
    print(f"account role (setup_cloud.py): {'found' if role else 'not there'}")
    table = aws("dynamodb", "describe-table", "--table-name", ACCOUNT,
                ok=("ResourceNotFoundException",))
    print(f"account table: {'found' if table else 'not there'}")
    photos = aws("s3api", "head-bucket", "--bucket", PHOTO_BUCKET, allow_missing=True)
    print(f"picture bucket: {'not there' if photos is None else 'found'}")
    print(f"account function: {function_url(ACCOUNT) or 'not there'}")
    for name in (ACCOUNT_KEY_PARAMETER, SECRET_PARAMETER, OPERATORS_PARAMETER):
        print(f"{name} stored: {'yes' if parameter(name) else 'no'}")


def main():
    options = argparse.ArgumentParser(description="See the top of this file.")
    options.add_argument("--zone-id")
    options.add_argument("--check", action="store_true")
    options.add_argument("--replace", action="store_true")
    options.add_argument("--account", action="store_true")
    args = options.parse_args()
    if args.check:
        return check()
    if args.account:
        return account_service()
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
        if function_url(ACCOUNT):
            environment["VITE_ACCOUNT_URL"] = function_url(ACCOUNT)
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
