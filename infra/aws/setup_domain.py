#!/usr/bin/env python3
"""Makes wickwardens.com the address of the site (#87). Run from an admin session, only by the owner
or on the owner's instruction, after the release that knows the address is live:

    python3 -I infra/aws/setup_domain.py --check     look only, change nothing
    python3 -I infra/aws/setup_domain.py             set it up, try it, then switch to it
    python3 -I infra/aws/setup_domain.py --back      stop sending the old address on to the new one

It uses the profile `default`; `--profile <name>` takes another. It takes 15 to 40 minutes, mostly
waiting. Whatever stops it, run it again: it goes on where it was, and until its last step the old
address works as before.

First it adds, beside what is there:
- a certificate for the new address, www and the old address (us-east-1), tagged Project=crawl
- the SES identity wickwardens.com: DKIM, and mail.wickwardens.com as the envelope's domain (SPF)
- the CloudFront function `crawl-address`, and on the site's distribution: this function, the new
  names and the new certificate. The old name stays
- DNS, only added and never changed: in the zone wickwardens.com the site, www, the game server (at
  a reserved address until it starts), SPF, DKIM, DMARC, the envelope's domain and the certificate's
  check
- an inline policy `crawl-domain` on `crawl-pass-game` (one more DNS name, the new sender) and on
  `crawl-pass-account` (the new sender)
- the new address among those that may call the two functions, and `secrets/domain.env` in the
  deploy bucket, which the game server reads at its next start
Then it starts the game server if it is off (it stops by itself) and waits until site and game
answer at the new address.
Only then it switches: links and sender in the mails of the account service and (from the game
server's next start) in the invitations, the parameter /crawl/site, and the old address and www lead to the new one.

No account id, resource id or address of a person is stored in the repository.
"""

import argparse
import copy
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REGION = "eu-central-1"
CLOUDFRONT_REGION = "us-east-1"
OLD_ZONE = "derschweigert.de."
OLD = "couchcrawl.derschweigert.de"
NEW = "wickwardens.com"
NEW_ZONE = f"{NEW}."
WWW = f"www.{NEW}"
GAME = f"game.{NEW}"
ENVELOPE = f"mail.{NEW}"
SENDER = f"invite@{NEW}"
# Only for the settings that already exist and change with the switch.
SENDER_NAME = "Wickwardens"
WEB_BUCKET = "crawl-web-couchcrawl"
DEPLOY_BUCKET = "crawl-deploy-couchcrawl"
DOMAIN_FILE = "secrets/domain.env"
MARKER = "address.txt"
CONFIGURATION_SET = "crawl-invitations"
REDIRECT = "crawl-address"
POLICY = "crawl-domain"
GAME_ROLE, ACCOUNT_ROLE = "crawl-pass-game", "crawl-pass-account"
START, ACCOUNT = "crawl-start", "crawl-account"
INSTANCE = "crawl-game"
SITE_PARAMETER = "/crawl/site"
PARKED = "192.0.2.1"
TAG = {"Key": "Project", "Value": "crawl"}
# Seconds between two looks; the tests do not wait.
POLL = float(os.environ.get("CRAWL_POLL", "15"))

profile = "default"


class Failed(Exception):
    pass


def aws(*args, region=REGION, missing=None):
    """Runs one CLI command. With `missing`, an error with one of these words returns None."""
    run = subprocess.run(
        ["aws", *args, "--profile", profile, "--region", region, "--output", "json"],
        capture_output=True, text=True,
    )
    if run.returncode:
        if missing and any(word in run.stderr for word in missing):
            return None
        raise Failed(f"aws {' '.join(args[:2])} failed: {run.stderr.strip()}")
    return json.loads(run.stdout) if run.stdout.strip() else {}


def js(value):
    return json.dumps(value, separators=(",", ":"))


def curl(url, *options):
    run = subprocess.run(["curl", "-fsS", "-m", "10", *options, url], capture_output=True, text=True)
    return None if run.returncode else run.stdout


def allow(actions, resources, condition=None):
    statement = {"Effect": "Allow", "Action": actions, "Resource": resources}
    if condition:
        statement["Condition"] = condition
    return statement


class Files:
    """Values that must not appear in a process list, as files only this user can read."""

    def __init__(self, folder):
        self.folder = Path(folder)

    def write(self, name, text):
        path = self.folder / name
        path.unlink(missing_ok=True)
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT, 0o600), "w") as out:
            out.write(text)
        return path


# --- looking ---

def zone_id(name):
    zones = aws("route53", "list-hosted-zones-by-name", "--dns-name", name)["HostedZones"]
    found = [z["Id"].split("/")[-1] for z in zones
             if z["Name"] == name and not z["Config"]["PrivateZone"]]
    if len(found) != 1:
        raise Failed(f"{len(found)} public zones {name} in this account, one is needed")
    return found[0]


def plain(name):
    return name.rstrip(".").lower()


def is_there(zone, wanted):
    """Whether the record exists as wanted. One that says something else ends the run."""
    name, kind = wanted["Name"], wanted["Type"]
    sets = aws("route53", "list-resource-record-sets", "--hosted-zone-id", zone,
               "--start-record-name", name, "--start-record-type", kind,
               "--max-items", "1")["ResourceRecordSets"]
    if not sets or plain(sets[0]["Name"]) != plain(name) or sets[0]["Type"] != kind:
        return False
    if plain(name) == GAME:
        return True  # The game server changes it at every start and stop.
    if "AliasTarget" in wanted:
        same = plain(sets[0].get("AliasTarget", {}).get("DNSName", "")) == plain(
            wanted["AliasTarget"]["DNSName"])
    else:
        values = [plain(r["Value"]) for r in sets[0].get("ResourceRecords", [])]
        # Beside SPF other services may have left their proofs, and any DMARC policy is the owner's.
        same = (kind == "TXT" and plain(name) == NEW
                and plain(wanted["ResourceRecords"][0]["Value"]) in values)
        same = same or (plain(name) == f"_dmarc.{NEW}" and len(values) == 1
                        and values[0].strip('"').startswith("v=dmarc1"))
        same = same or values == [plain(r["Value"]) for r in wanted["ResourceRecords"]]
    if not same:
        raise Failed(f"{name} {kind} exists and says something else; nobody changed it")
    return True


def record(name, kind, value, ttl=300):
    return {"Name": f"{plain(name)}.", "Type": kind, "TTL": ttl, "ResourceRecords": [{"Value": value}]}


def mail_records(tokens):
    spf = '"v=spf1 include:amazonses.com -all"'
    return [
        record(NEW, "TXT", spf),
        record(f"_dmarc.{NEW}", "TXT", '"v=DMARC1; p=quarantine; adkim=s"'),
        record(ENVELOPE, "MX", f"10 feedback-smtp.{REGION}.amazonses.com"),
        record(ENVELOPE, "TXT", spf),
        *(record(f"{t}._domainkey.{NEW}", "CNAME", f"{t}.dkim.amazonses.com") for t in tokens),
    ]


def site_records(distribution):
    target = {"HostedZoneId": "Z2FDTNDATAQYW2",  # CloudFront's, the same for every distribution
              "DNSName": distribution["DomainName"], "EvaluateTargetHealth": False}
    return [
        *({"Name": f"{name}.", "Type": kind, "AliasTarget": target}
          for name in (NEW, WWW) for kind in ("A", "AAAA")),
        # There from the start: a name that is asked for too early is "unknown" for 15 minutes.
        record(GAME, "A", PARKED, 60),
    ]


def identity():
    return aws("sesv2", "get-email-identity", "--email-identity", NEW, missing=["NotFoundException"])


def distribution():
    listed = aws("cloudfront", "list-distributions").get("DistributionList", {}).get("Items", [])
    found = next((d for d in listed if OLD in d.get("Aliases", {}).get("Items", [])), None)
    if not found:
        raise Failed(f"no distribution serves {OLD}")
    tags = aws("cloudfront", "list-tags-for-resource", "--resource", found["ARN"])["Tags"]["Items"]
    if TAG not in tags:
        raise Failed(f"the distribution of {OLD} is without the project tag")
    return found


def certificate():
    """The newest usable one that holds all three names."""
    for found in aws("acm", "list-certificates", region=CLOUDFRONT_REGION)["CertificateSummaryList"]:
        if found["DomainName"] != NEW:
            continue
        arn = found["CertificateArn"]
        tags = aws("acm", "list-tags-for-certificate", "--certificate-arn", arn,
                   region=CLOUDFRONT_REGION)["Tags"]
        cert = aws("acm", "describe-certificate", "--certificate-arn", arn,
                   region=CLOUDFRONT_REGION)["Certificate"]
        names = set(cert.get("SubjectAlternativeNames", []))
        if (TAG in tags and {NEW, WWW, OLD} <= names
                and cert["Status"] in ("ISSUED", "PENDING_VALIDATION")):
            return cert
    return None


def redirect_code(switched):
    others = f"{WWW} {OLD}" if switched else WWW
    return (HERE / "redirect.js").read_text().replace("@SITE@", NEW).replace("@OTHERS@", others)


def redirect_comment(switched):
    code = redirect_code(switched)
    return f"crawl {'www and old address' if switched else 'www'} {hashlib.sha256(code.encode()).hexdigest()[:12]}"


def redirect(stage="LIVE"):
    return aws("cloudfront", "describe-function", "--name", REDIRECT, "--stage", stage,
               missing=["NoSuchFunctionExists"])


def wanted_config(config, cert_arn, function_arn):
    """The distribution's settings with ours added, everything else untouched."""
    wanted = copy.deepcopy(config)
    names = list(wanted.get("Aliases", {}).get("Items", []))
    names += [n for n in (NEW, WWW) if n not in names]
    wanted["Aliases"] = {"Quantity": len(names), "Items": names}
    if wanted.get("ViewerCertificate", {}).get("ACMCertificateArn") != cert_arn:
        wanted["ViewerCertificate"] = {
            "CloudFrontDefaultCertificate": False, "ACMCertificateArn": cert_arn,
            "SSLSupportMethod": "sni-only", "MinimumProtocolVersion": "TLSv1.2_2021"}
    behavior = wanted["DefaultCacheBehavior"]
    given = behavior.get("FunctionAssociations", {}).get("Items", [])
    if any(f["EventType"] == "viewer-request" and f["FunctionARN"] != function_arn for f in given):
        raise Failed("the distribution already runs another function for each request")
    if not given:
        behavior["FunctionAssociations"] = {"Quantity": 1, "Items": [
            {"FunctionARN": function_arn, "EventType": "viewer-request"}]}
    return wanted


def role_policies(account, zone):
    sending = f"arn:aws:ses:{REGION}:{account}"
    sender = [f"{sending}:identity/{NEW}", f"{sending}:configuration-set/{CONFIGURATION_SET}"]
    as_sender = {"StringEquals": {"ses:FromAddress": SENDER}}

    def policy(*statements):
        return {"Version": "2012-10-17", "Statement": list(statements)}

    return {
        GAME_ROLE: policy(
            allow("ses:SendEmail", sender, as_sender),
            # As for the first name in setup_owner.py.
            allow("route53:ChangeResourceRecordSets", f"arn:aws:route53:::hostedzone/{zone}", {
                "ForAllValues:StringEquals": {
                    "route53:ChangeResourceRecordSetsNormalizedRecordNames": [GAME],
                    "route53:ChangeResourceRecordSetsRecordTypes": ["A"],
                    "route53:ChangeResourceRecordSetsActions": ["CREATE", "UPSERT"],
                },
                "Null": {"route53:ChangeResourceRecordSetsNormalizedRecordNames": "false"},
            })),
        ACCOUNT_ROLE: policy(allow(["ses:SendEmail", "ses:SendRawEmail"], sender, as_sender)),
    }


def role_policy(role):
    found = aws("iam", "get-role-policy", "--role-name", role, "--policy-name", POLICY,
                missing=["NoSuchEntity"])
    return found and found["PolicyDocument"]


def cors(function):
    found = aws("lambda", "get-function-url-config", "--function-name", function,
                missing=["ResourceNotFoundException"])
    if not found:
        raise Failed(f"the function {function} has no address: run create.py (--account) first")
    return found.get("Cors", {})


def account_settings():
    """With secrets in it: never printed."""
    found = aws("lambda", "get-function-configuration", "--function-name", ACCOUNT)
    return found.get("Environment", {}).get("Variables", {})


def with_address(settings, site):
    return {**settings, "SITE_URL": f"https://{site}/play/",
            "ACCOUNT_PAGE": f"https://{site}/admin/account.html",
            "MAIL_FROM": f"{SENDER_NAME} <invite@{site}>"}


def domain_file(zone, mail):
    """What the game server reads at its start; `mail`: its invitations come from the new address."""
    return f"NEW_SITE={NEW}\nNEW_ZONE_ID={zone}\n" + (f"MAIL_SITE={NEW}\n" if mail else "")


def stored_domain_file(files):
    path = files.write("stored.env", "")
    found = aws("s3api", "get-object", "--bucket", DEPLOY_BUCKET, "--key", DOMAIN_FILE, str(path),
                missing=["NoSuchKey"])
    return None if found is None else path.read_text()


def release_knows():
    return aws("s3api", "head-object", "--bucket", WEB_BUCKET, "--key", MARKER,
               missing=["404", "Not Found"]) is not None


def is_switched():
    found = aws("ssm", "get-parameter", "--name", SITE_PARAMETER, missing=["ParameterNotFound"])
    return bool(found) and found["Parameter"]["Value"] == NEW


def server():
    found = aws("ec2", "describe-instances", "--filters", f"Name=tag:Name,Values={INSTANCE}",
                "Name=tag:Project,Values=crawl",
                "Name=instance-state-name,Values=pending,running,stopping,stopped")
    machines = [i for r in found["Reservations"] for i in r["Instances"]]
    if not machines:
        raise Failed("there is no game server: run create.py first")
    return machines[0]


def health():
    """What the game server says at its new name; None if nothing answers there."""
    try:
        said = json.loads(curl(f"https://{GAME}/health") or "")
        return said if isinstance(said.get("players"), int) else None
    except (ValueError, AttributeError):
        return None


def check(files):
    """Every line stands alone, and nothing is changed."""
    def dns():
        zone = zone_id(NEW_ZONE)
        tokens = (identity() or {}).get("DkimAttributes", {}).get("Tokens", [])
        wanted = mail_records(tokens) + site_records(distribution())
        missing = [f"{r['Name']} {r['Type']}" for r in wanted if not is_there(zone, r)]
        if not tokens:
            missing.append("three for DKIM")
        return f"missing: {', '.join(missing)}" if missing else "there"

    def cert():
        found = certificate()
        return found["Status"].lower() if found else "not there"

    def mail():
        found = identity()
        if not found:
            return "not there"
        envelope = found.get("MailFromAttributes", {}).get("MailFromDomainStatus")
        return (f"there, may send: {found.get('VerifiedForSendingStatus')}, "
                f"DKIM: {found.get('DkimAttributes', {}).get('Status')}, envelope: {envelope}")

    def names():
        found = distribution()["Aliases"]["Items"]
        return ", ".join(found)

    def rights():
        account, zone = aws("sts", "get-caller-identity")["Account"], zone_id(NEW_ZONE)
        return ", ".join(f"{role}: {'there' if role_policy(role) == wanted else 'missing'}"
                         for role, wanted in role_policies(account, zone).items())

    def callers():
        return ", ".join(
            f"{f}: {'yes' if f'https://{NEW}' in cors(f).get('AllowOrigins', []) else 'not yet'}"
            for f in (START, ACCOUNT))

    def server_file():
        stored, zone = stored_domain_file(files), zone_id(NEW_ZONE)
        if stored == domain_file(zone, True):
            return "there, invitations from the new address"
        return "there, invitations from the old address" if stored == domain_file(zone, False) else "not there"

    def leads():
        found = redirect()
        comment = found and found["FunctionSummary"]["FunctionConfig"]["Comment"]
        if comment == redirect_comment(True):
            return f"yes, to {NEW}"
        return "no" if comment in (None, redirect_comment(False)) else "an older version of redirect.js"

    def mails():
        return account_settings().get("MAIL_FROM", "unknown")

    for label, look in (
        ("zone", lambda: "found" if zone_id(NEW_ZONE) else ""),
        ("live release knows the address", lambda: "yes" if release_knows() else "NO, publish it first"),
        ("certificate", cert), ("SES identity", mail), ("names of the distribution", names),
        ("DNS", dns), ("permissions", rights), ("may call the functions", callers),
        ("game server's file", server_file),
        ("game server", lambda: server()["State"]["Name"]),
        ("game server at the new address", lambda: "answers" if health() else "no answer (normal while it is off)"),
        ("sender of the account service", mails), ("old address leads to the new one", leads),
        ("switched", lambda: "yes" if is_switched() else "no"),
    ):
        try:
            print(f"{label}: {look()}")
        except Failed as error:
            print(f"{label}: cannot tell ({'no permission' if 'AccessDenied' in str(error) else error})")


# --- adding ---

def preflight(zone):
    """Everything that could stop the run, before anything is changed."""
    if aws("sts", "get-caller-identity")["Arn"].endswith(":user/crawl-agent"):
        raise Failed("this needs an admin session, not crawl-agent")
    found = identity()
    if found and TAG not in found.get("Tags", []):
        raise Failed(f"the SES identity {NEW} exists without the project tag")
    if aws("sesv2", "get-configuration-set", "--configuration-set-name", CONFIGURATION_SET,
           missing=["NotFoundException"]) is None:
        raise Failed("no SES configuration set: run setup_mail.py first")
    for role in (GAME_ROLE, ACCOUNT_ROLE):
        if TAG not in aws("iam", "get-role", "--role-name", role)["Role"].get("Tags", []):
            raise Failed(f"role {role} exists without the project tag")
    for function in (START, ACCOUNT):
        cors(function)
    server()
    site = distribution()
    for wanted in mail_records([]) + site_records(site):
        is_there(zone, wanted)
    return site


def add_records(zone, records):
    # CREATE, not UPSERT: Route 53 itself then refuses to change a record that exists.
    changes = [{"Action": "CREATE", "ResourceRecordSet": r} for r in records if not is_there(zone, r)]
    if changes:
        aws("route53", "change-resource-record-sets", "--hosted-zone-id", zone,
            "--change-batch", js({"Changes": changes}))


def wait_for(what, look, minutes, otherwise):
    """Looks until `look` gives something. The time is counted in looks, about."""
    print(f"waiting for {what} (up to {minutes} minutes)", flush=True)
    for _ in range(int(minutes * 60 / 15)):
        found = look()
        if found:
            return found
        time.sleep(POLL)
    raise Failed(otherwise)


def issued_certificate(old_zone, new_zone):
    if not certificate():
        aws("acm", "request-certificate", "--domain-name", NEW, "--subject-alternative-names",
            WWW, OLD, "--validation-method", "DNS", "--tags", js([TAG]), region=CLOUDFRONT_REGION)

    def look():
        cert = certificate()
        if not cert:
            return None
        if cert["Status"] == "ISSUED":
            return cert["CertificateArn"]
        for option in cert.get("DomainValidationOptions", []):
            asked = option.get("ResourceRecord")
            if asked:
                ours = plain(asked["Name"]).endswith(f".{NEW}")
                add_records(new_zone if ours else old_zone,
                            [record(asked["Name"], asked["Type"], asked["Value"])])
        return None

    arn = wait_for("the certificate", look, 15, "the certificate is not issued yet; run again later")
    print("certificate issued")
    return arn


def mail_identity(zone):
    if not identity():
        aws("sesv2", "create-email-identity", "--email-identity", NEW, "--tags", js([TAG]),
            "--dkim-signing-attributes", js({"NextSigningKeyLength": "RSA_2048_BIT"}),
            "--configuration-set-name", CONFIGURATION_SET)
    if identity().get("MailFromAttributes", {}).get("MailFromDomain") != ENVELOPE:
        # Should its DNS be missing one day, mails still go out, with Amazon's own domain.
        aws("sesv2", "put-email-identity-mail-from-attributes", "--email-identity", NEW,
            "--mail-from-domain", ENVELOPE, "--behavior-on-mx-failure", "USE_DEFAULT_VALUE")
    tokens = identity().get("DkimAttributes", {}).get("Tokens", [])
    if len(tokens) != 3:
        raise Failed("SES gave no DKIM tokens; run again")
    add_records(zone, mail_records(tokens))
    print("mail identity and its DNS ready")


def publish_redirect(files, switched):
    """Gives the function its program and tries it on CloudFront before it goes live."""
    comment = redirect_comment(switched)
    live = redirect()
    if live and live["FunctionSummary"]["FunctionConfig"]["Comment"] == comment:
        return live["FunctionSummary"]["FunctionMetadata"]["FunctionARN"]
    code = files.write("redirect.js", redirect_code(switched))
    draft = redirect("DEVELOPMENT")
    settings = ["--name", REDIRECT, "--function-code", f"fileb://{code}", "--function-config",
                js({"Comment": comment, "Runtime": "cloudfront-js-2.0"})]
    if draft:
        etag = aws("cloudfront", "update-function", *settings, "--if-match", draft["ETag"])["ETag"]
    else:
        etag = aws("cloudfront", "create-function", *settings)["ETag"]
    for host, purpose, moves in ((WWW, "document", True), (OLD, "document", switched),
                                 (OLD, "image", False), (NEW, "document", False)):
        event = files.write("event.json", js({
            "version": "1.0", "context": {"eventType": "viewer-request"}, "viewer": {"ip": "192.0.2.7"},
            "request": {"method": "GET", "uri": "/play/", "headers": {
                            "host": {"value": host}, "sec-fetch-dest": {"value": purpose}},
                        "cookies": {}, "querystring": {"code": {"value": "A%20B"}}}}))
        result = aws("cloudfront", "test-function", "--name", REDIRECT, "--if-match", etag,
                     "--stage", "DEVELOPMENT", "--event-object", f"fileb://{event}")["TestResult"]
        if result.get("FunctionErrorMessage"):
            raise Failed(f"redirect.js fails on CloudFront: {result['FunctionErrorMessage']}")
        output = json.loads(result["FunctionOutput"])
        target = output.get("response", {}).get("headers", {}).get("location", {}).get("value")
        if target != (f"https://{NEW}/play/?code=A%20B" if moves else None):
            raise Failed(f"redirect.js sends {host} to {target}")
    aws("cloudfront", "publish-function", "--name", REDIRECT, "--if-match", etag)
    return redirect()["FunctionSummary"]["FunctionMetadata"]["FunctionARN"]


def serve_new_names(files, site, cert_arn, function_arn):
    found = aws("cloudfront", "get-distribution-config", "--id", site["Id"])
    wanted = wanted_config(found["DistributionConfig"], cert_arn, function_arn)
    if wanted != found["DistributionConfig"]:
        config = files.write("distribution.json", js(wanted))
        aws("cloudfront", "update-distribution", "--id", site["Id"], "--if-match", found["ETag"],
            "--distribution-config", f"file://{config}")
    print("waiting for CloudFront (some minutes)", flush=True)
    aws("cloudfront", "wait", "distribution-deployed", "--id", site["Id"])
    print(f"the site answers to {NEW} and {WWW} too")


def permissions(account, zone):
    for role, wanted in role_policies(account, zone).items():
        if role_policy(role) != wanted:
            aws("iam", "put-role-policy", "--role-name", role, "--policy-name", POLICY,
                "--policy-document", js(wanted))
    print("permissions ready")


def let_call(function):
    settings = cors(function)
    origins = settings.get("AllowOrigins", [])
    if f"https://{NEW}" not in origins:
        aws("lambda", "update-function-url-config", "--function-name", function, "--cors",
            js({**settings, "AllowOrigins": [*origins, f"https://{NEW}"]}))


def tell_server(files, zone, mail):
    if stored_domain_file(files) != domain_file(zone, mail):
        body = files.write("domain.env", domain_file(zone, mail))
        aws("s3api", "put-object", "--bucket", DEPLOY_BUCKET, "--key", DOMAIN_FILE, "--body", str(body))


def try_new_address():
    """Site and game must have answered at the new address before anybody is sent there."""
    wait_for(f"https://{NEW}/", lambda: (curl(f"https://{NEW}/{MARKER}") or "").strip() == NEW, 20,
             f"https://{NEW}/ does not answer here yet; the old address works as before. Run again later")
    said = health()
    if not said:
        state = server()["State"]["Name"]
        later = ("The old address works as before. It stops 30 minutes after the last player has left; "
                 "run this again then")
        if state == "stopped":
            aws("ec2", "start-instances", "--instance-ids", server()["InstanceId"])
            print("started the game server, to try its new name; it stops by itself")
            said = wait_for(f"https://{GAME}/", health, 12, (
                "the game server does not answer at its new name; the old address works as before. "
                "The log group /crawl/game says why. Run again later"))
        elif state == "stopping":
            raise Failed("the game server is just stopping; run again in a few minutes")
        else:
            # Perhaps it has only just started. Otherwise it knows one name until its next start.
            said = wait_for(f"https://{GAME}/", health, 5,
                            f"the game server runs with its settings from before. {later}")
    if said["players"]:
        raise Failed(f"{said['players']} players are in the game. Not switching now: a page they "
                     "reload would open at the new address without their hero. Run again later")
    print("site and game answer at the new address")


# --- switching ---

def use_address(files, site):
    """Links and sender of the account service, and what create.py keeps."""
    settings = account_settings()
    if not settings.get("ACCOUNT_SECRET"):
        raise Failed(f"cannot read the settings of {ACCOUNT}; not touching them")
    wanted = with_address(settings, site)
    if wanted != settings:
        environment = files.write("environment.json", js({"Variables": wanted}))
        aws("lambda", "update-function-configuration", "--function-name", ACCOUNT,
            "--environment", f"file://{environment}")
        aws("lambda", "wait", "function-updated-v2", "--function-name", ACCOUNT)
    print(f"the account service writes as invite@{site}")


def switch(files, zone):
    use_address(files, NEW)
    tell_server(files, zone, True)
    if not is_switched():
        aws("ssm", "put-parameter", "--name", SITE_PARAMETER, "--value", NEW, "--type", "String",
            "--overwrite")
    publish_redirect(files, True)
    print(f"https://{OLD}/ leads to https://{NEW}/ (it can take a few minutes everywhere)")


def back(files):
    if redirect():
        publish_redirect(files, False)
    # The second name stays: links with the new address are out there.
    if stored_domain_file(files) is not None:
        tell_server(files, zone_id(NEW_ZONE), False)
    use_address(files, OLD)
    aws("ssm", "delete-parameter", "--name", SITE_PARAMETER, missing=["ParameterNotFound"])
    print(f"""\
https://{OLD}/ stands for itself again, after a few minutes. The new address keeps working, so
links that were sent stay good. A game server that is running sends its invitations from the
address it had at its start, until it starts again.""")


def main():
    global profile
    options = argparse.ArgumentParser(description="See the top of this file.")
    options.add_argument("--profile", default="default")
    what = options.add_mutually_exclusive_group()
    what.add_argument("--check", action="store_true", help="look only, change nothing")
    what.add_argument("--back", action="store_true", help="the old address stands for itself again")
    args = options.parse_args()
    profile = args.profile
    with tempfile.TemporaryDirectory() as folder:
        files = Files(folder)
        if args.check:
            return check(files)
        if args.back:
            return back(files)
        account = aws("sts", "get-caller-identity")["Account"]
        old_zone, new_zone = zone_id(OLD_ZONE), zone_id(NEW_ZONE)
        site = preflight(new_zone)
        switched = is_switched()
        mail_identity(new_zone)
        cert_arn = issued_certificate(old_zone, new_zone)
        function_arn = publish_redirect(files, switched)
        serve_new_names(files, site, cert_arn, function_arn)
        add_records(new_zone, site_records(site))
        permissions(account, new_zone)
        for function in (START, ACCOUNT):
            let_call(function)
        wait_for("SES to see the DNS records", lambda: identity().get("VerifiedForSendingStatus"), 15,
                 "SES has not confirmed the domain yet; the old address works as before. Run again later")
        tell_server(files, new_zone, switched)
        if not switched:
            if not release_knows():
                raise Failed("Everything is prepared, and the old address works as before. The live "
                             "release does not know the new address yet: publish the release, wait "
                             "until it is deployed, then run this again")
            try_new_address()
        switch(files, new_zone)
    print(f"""
Done. Look at it:
  https://{NEW}/                 the website
  https://{OLD}/play/?online     must end at https://{NEW}/play/?online
  https://{NEW}/admin/account.html   sign in: the code comes from {SENDER}
Optional, for the link beside each deploy on GitHub:
  gh variable set SITE_URL --body https://{NEW}/""")


if __name__ == "__main__":
    try:
        main()
    except Failed as error:
        sys.exit(str(error))
