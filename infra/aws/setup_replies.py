#!/usr/bin/env python3
"""Lets the account service receive the answers to its mails (#85). Run from an admin session, only
by the owner or on the owner's instruction, after the release that knows about them is live:

    python3 -I infra/aws/setup_replies.py --check     look only, change nothing
    python3 -I infra/aws/setup_replies.py             set it up, try it, then switch it on
    python3 -I infra/aws/setup_replies.py --off       answers go straight to the operator's inbox again

It uses the login that the AWS CLI finds by itself (the profile `default`, or that of AWS CloudShell);
`--profile <name>` takes another. It takes 5 to 20 minutes, mostly waiting. Whatever stops it, run it
again: it goes on where it was, and until its last step nothing changes for anybody. It does not
matter whether wickwardens.com is already the address of the site (setup_domain.py): it needs only
the zone, and uses a name of its own in it, reply.wickwardens.com.

It adds, beside what is there:
- the bucket `crawl-mail-couchcrawl`, tagged Project=crawl: private, only SES and the account service
  get at it. A mail that nobody picked up goes after 14 days, a kept text after 90
- the SES identity reply.wickwardens.com with its three DKIM records
- an inline policy `crawl-replies` on `crawl-pass-account`: read, write and delete in that bucket
- the SES receipt rule `crawl-replies`: mails to that name are checked for spam and viruses and put
  into the bucket. An AWS account has one active set of such rules. If none is active, `crawl-mail`
  is made and switched on; if another project's is, this stops, and `--shared-rule-set` adds the one
  rule to it
- the MX record of reply.wickwardens.com, only added and never changed
Then it sends itself a mail and waits until it has arrived in the bucket.
Only then it switches on: MAIL_BUCKET and REPLY_DOMAIN in the settings of the account service, and
the parameter /crawl/reply-domain, from which create.py knows them.

**info@wickwardens.com**, the public address, is a part of its own, for after all of the above:

    python3 -I infra/aws/setup_replies.py --contact          mails to it arrive too, and go on to
                                                             "Replies to mails go to" of the panel
    python3 -I infra/aws/setup_replies.py --contact --off    it is refused again; answers still arrive
    python3 -I infra/aws/setup_replies.py --answer           the operator panel may answer them as
                                                             info@wickwardens.com (a minute)
    python3 -I infra/aws/setup_replies.py --answer --off     it may not any more

It asks first whether the live release knows the address. It adds a rule of its own, `crawl-contact`,
with a folder of its own, `contact/`, so that a flood there does not delay the answers to our mails, and,
only if wickwardens.com has none, the MX record of that name; then it sends a test mail (2 to 15
minutes). Everything else at wickwardens.com is refused by SES, so its sender hears of it. No setting
of the service changes. In both parts a rule of another project that names no recipients stops it: it
would take our mails too.

`--answer` needs none of that again and touches no receipt rule and no DNS record. It adds an inline
policy of its own, `crawl-answers`, on `crawl-pass-account`: to send as info@wickwardens.com and as
nobody else. Then it says so to the service (ANSWER_FROM in its settings) and to create.py (the
parameter /crawl/answer-from), and has the bucket delete what the panel keeps of these mails 90 days
after it was last written. It sends no mail.

No account id, resource id or address of a person is stored in the repository.
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile
import time
import uuid
from pathlib import Path
from urllib.parse import urlsplit

REGION = "eu-central-1"
ZONE = "wickwardens.com."
SITE = "wickwardens.com"
REPLIES = f"reply.{SITE}"
CONTACT = f"info@{SITE}"
BUCKET = "crawl-mail-couchcrawl"
INBOX, CONTACT_INBOX, KEPT, TALKS, HELD = "inbox/", "contact/", "kept/", "talks/", "held/"
# Less than the 20 days for which the service remembers its tries; as long as limits.ts keeps mails.
INBOX_DAYS, KEPT_DAYS = 14, 90
RULE_SET, RULE, CONTACT_RULE = "crawl-mail", "crawl-replies", "crawl-contact"
POLICY = "crawl-replies"
ACCOUNT, ACCOUNT_ROLE = "crawl-account", "crawl-pass-account"
PARAMETER, OFF = "/crawl/reply-domain", "off"
ANSWER_POLICY, ANSWER_PARAMETER = "crawl-answers", "/crawl/answer-from"
CONFIGURATION_SET = "crawl-invitations"
MX = f"10 inbound-smtp.{REGION}.amazonaws.com"
TAG = {"Key": "Project", "Value": "crawl"}
# Seconds between two looks; the tests do not wait.
POLL = float(os.environ.get("CRAWL_POLL", "15"))

profile = None


class Failed(Exception):
    pass


class NotArrived(Failed):
    """What was waited for did not come."""


def aws(*args, missing=None):
    """Runs one CLI command. With `missing`, an error with one of these words returns None."""
    run = subprocess.run(
        ["aws", *args, *(["--profile", profile] if profile else []), "--region", REGION, "--output", "json"],
        capture_output=True, text=True,
    )
    if run.returncode:
        if missing and any(word in run.stderr for word in missing):
            return None
        raise Failed(f"aws {' '.join(args[:2])} failed: {run.stderr.strip()}")
    return json.loads(run.stdout) if run.stdout.strip() else {}


def js(value):
    return json.dumps(value, separators=(",", ":"))


def s3(account, command, *args, missing=None):
    """On our bucket, and never on one of the same name in somebody else's account."""
    return aws("s3api", command, "--bucket", BUCKET, "--expected-bucket-owner", account, *args,
               missing=missing)


MOST = 100


def listed(account, prefix):
    return s3(account, "list-objects-v2", "--prefix", prefix, "--max-items", str(MOST)).get("Contents", [])


def how_many(account, *prefixes):
    """In words: no more than MOST of each are looked at."""
    found = [len(listed(account, prefix)) for prefix in prefixes]
    return f"{sum(found)} or more" if max(found) >= MOST else str(sum(found))


# --- looking ---

def zone_id():
    zones = aws("route53", "list-hosted-zones-by-name", "--dns-name", ZONE)["HostedZones"]
    found = [z["Id"].split("/")[-1] for z in zones
             if z["Name"] == ZONE and not z["Config"]["PrivateZone"]]
    if len(found) != 1:
        raise Failed(f"{len(found)} public zones {ZONE} in this account, one is needed")
    return found[0]


def plain(name):
    return name.rstrip(".").lower()


def record(name, kind, value):
    return {"Name": f"{name}.", "Type": kind, "TTL": 300, "ResourceRecords": [{"Value": value}]}


def is_there(zone, wanted):
    """Whether the record exists as wanted. One that says something else ends the run."""
    name, kind = wanted["Name"], wanted["Type"]
    sets = aws("route53", "list-resource-record-sets", "--hosted-zone-id", zone,
               "--start-record-name", name, "--start-record-type", kind,
               "--max-items", "1")["ResourceRecordSets"]
    if not sets or plain(sets[0]["Name"]) != plain(name) or sets[0]["Type"] != kind:
        return False
    if ([plain(r["Value"]) for r in sets[0].get("ResourceRecords", [])]
            != [plain(r["Value"]) for r in wanted["ResourceRecords"]]):
        raise Failed(f"{name} {kind} exists and says something else; nobody changed it")
    return True


def identity(name=REPLIES):
    return aws("sesv2", "get-email-identity", "--email-identity", name, missing=["NotFoundException"])


def dkim_records():
    tokens = (identity() or {}).get("DkimAttributes", {}).get("Tokens", [])
    return [record(f"{t}._domainkey.{REPLIES}", "CNAME", f"{t}.dkim.amazonses.com") for t in tokens]


def mx_record(name=REPLIES):
    return record(name, "MX", MX)


def bucket_is_ours(account):
    """False if there is none. Somebody else's, or one without our tag, ends the run."""
    if s3(account, "head-bucket", missing=["404", "Not Found", "NoSuchBucket"]) is None:
        return False
    tags = s3(account, "get-bucket-tagging", missing=["NoSuchTagSet"]) or {}
    if TAG not in tags.get("TagSet", []):
        raise Failed(f"the bucket {BUCKET} exists without the project tag. If it is empty (a run that "
                     "broke off can leave it so), delete it in the console and run this again")
    return True


def active_set():
    """The active rule set: its name and its rules."""
    found = aws("ses", "describe-active-receipt-rule-set") or {}
    return found.get("Metadata", {}).get("Name"), found.get("Rules", [])


def rule_named(rules, name):
    return next((r for r in rules if r["Name"] == name), None)


def wanted_rule(name):
    recipient, prefix = {RULE: (REPLIES, INBOX), CONTACT_RULE: (CONTACT, CONTACT_INBOX)}[name]
    return {
        "Name": name, "Enabled": True, "TlsPolicy": "Optional", "Recipients": [recipient],
        "Actions": [{"S3Action": {"BucketName": BUCKET, "ObjectKeyPrefix": prefix}}], "ScanEnabled": True,
    }


def takes_contact(rule):
    return CONTACT in map(plain, rule.get("Recipients", []))


def still_taken(rules):
    """Which rules let mails to the public address in, whoever they belong to, in words."""
    def why(rule):
        recipients = [plain(r) for r in rule.get("Recipients", [])]
        if not recipients:
            return "has no recipients, so it takes every mail"
        return next((f"takes {r}" for r in recipients if r in (SITE, CONTACT)), None)
    return "; ".join(f"the rule {r['Name']} {why(r)}" for r in rules if r.get("Enabled", True) and why(r))


def rule_as_wanted(rule):
    wanted = wanted_rule(rule["Name"])
    same = {plain(r) for r in rule.get("Recipients", [])} == set(wanted.pop("Recipients"))
    return same and all(rule.get(key) == value for key, value in wanted.items())


def refuse_catch_all(name, rules):
    """One without recipients takes the mails to every name of the account, ours too."""
    for rule in rules:
        if not rule.get("Recipients") and rule["Name"] not in (RULE, CONTACT_RULE):
            raise Failed(f"the rule {rule['Name']} in the set {name} has no recipients: it would also take "
                         "the mails to our names. Whoever it belongs to has to name its recipients first")


def account_url():
    return aws("lambda", "get-function-url-config", "--function-name", ACCOUNT)["FunctionUrl"].rstrip("/")


def release_knows(what="publicMail"):
    """Whether the live account service empties the folder of the public address, or can answer as it."""
    run = subprocess.run(["curl", "-fsS", "-m", "15", f"{account_url()}/release"],
                         capture_output=True, text=True)
    try:
        return json.loads(run.stdout).get(what) is True
    except (ValueError, AttributeError):
        return None


def role_policy(name=POLICY):
    found = aws("iam", "get-role-policy", "--role-name", ACCOUNT_ROLE, "--policy-name", name,
                missing=["NoSuchEntity"])
    return found and found["PolicyDocument"]


def wanted_policy():
    arn = f"arn:aws:s3:::{BUCKET}"
    return {"Version": "2012-10-17", "Statement": [
        {"Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
         "Resource": f"{arn}/*"},
        {"Effect": "Allow", "Action": "s3:ListBucket", "Resource": arn},
    ]}


def answer_policy(account):
    """The sender of all other mails stays with the policies of setup_cloud.py and setup_domain.py."""
    ses = f"arn:aws:ses:{REGION}:{account}"
    return {"Version": "2012-10-17", "Statement": [
        {"Effect": "Allow", "Action": ["ses:SendEmail", "ses:SendRawEmail"],
         "Resource": [f"{ses}:identity/{SITE}", f"{ses}:configuration-set/{CONFIGURATION_SET}"],
         "Condition": {"StringEquals": {"ses:FromAddress": CONTACT}}},
    ]}


def settings():
    """With secrets in it: never printed."""
    found = aws("lambda", "get-function-configuration", "--function-name", ACCOUNT)
    return found.get("Environment", {}).get("Variables", {})


def parameter(name=PARAMETER):
    found = aws("ssm", "get-parameter", "--name", name, missing=["ParameterNotFound"])
    return found and found["Parameter"]["Value"]


def check():
    """Every line stands alone, and nothing is changed."""
    def account():
        return aws("sts", "get-caller-identity")["Account"]

    def mail():
        found = identity()
        return (f"there, confirmed: {'yes' if found.get('VerifiedForSendingStatus') else 'not yet'}"
                if found else "not there")

    def dns():
        zone, dkim = zone_id(), dkim_records()
        missing = [f"{r['Name']} {r['Type']}" for r in [mx_record(), *dkim] if not is_there(zone, r)]
        if not dkim:
            missing.append("three for DKIM")
        return f"missing: {', '.join(missing)}" if missing else "there"

    def rules():
        name, found = active_set()
        if not name:
            return "no set of rules is active"
        ours = rule_named(found, RULE)
        state = "missing" if not ours else "there" if rule_as_wanted(ours) else "there, but changed"
        return f"{state}, in the active set {name}"

    def switched():
        found = settings()
        if found.get("REPLY_DOMAIN") == REPLIES and found.get("MAIL_BUCKET") == BUCKET:
            return "yes"
        return "no" + (", but answers to earlier mails still arrive" if found.get("MAIL_BUCKET") else "")

    def contact():
        found = active_set()[1]
        rule, mx = rule_named(found, CONTACT_RULE), is_there(zone_id(), mx_record(SITE))
        if rule and not rule_as_wanted(rule):
            return "its rule was changed by hand: run this with --contact"
        if rule and mx:
            return "arrives"
        if mx:
            taken = still_taken(found)
            return f"still taken: {taken}" if taken else "refused, no rule takes it"
        return "not set up" + (", its MX record is missing" if rule else "")

    def release(what="publicMail"):
        return {True: "yes", False: "NO, publish it first", None: "no answer from the account service"}[
            release_knows(what)]

    def answering():
        allowed = role_policy(ANSWER_POLICY) == answer_policy(account())
        on = settings().get("ANSWER_FROM") == CONTACT
        if allowed and on:
            return "yes" if parameter(ANSWER_PARAMETER) == CONTACT else (
                "yes, but create.py would switch it off: run this with --answer")
        return "half set up: run this with --answer" if on else "no: run this with --answer"

    def held():
        who = account()
        if not bucket_is_ours(who):
            return "none"
        return f"{how_many(who, HELD)} (suspected spam, unusable senders, over the day's limit; 14 days)"

    def waiting():
        who = account()
        if not bucket_is_ours(who):
            return "none"
        return f"{how_many(who, INBOX, CONTACT_INBOX)} (normally none is left after five minutes)"

    for label, look in (
        ("zone", lambda: "found" if zone_id() else ""),
        ("bucket", lambda: "there" if bucket_is_ours(account()) else "not there"),
        ("SES identity", mail), ("DNS", dns),
        ("permission", lambda: "there" if role_policy() == wanted_policy() else "missing"),
        ("receipt rule", rules), ("mails to be picked up", waiting),
        ("remembered for create.py", lambda: parameter() or "nothing yet"),
        ("switched on", switched), ("mails held back", held),
        (f"live release knows {CONTACT}", release), (f"mail to {CONTACT}", contact),
        ("live release can answer them", lambda: release("answers")),
        (f"the panel may answer as {CONTACT}", answering),
    ):
        try:
            print(f"{label}: {look()}")
        except Failed as error:
            print(f"{label}: cannot tell ({'no permission' if 'AccessDenied' in str(error) else error})")


# --- adding ---

def preflight(shared):
    """Everything that could stop the run, before anything is changed."""
    caller = aws("sts", "get-caller-identity")
    if caller["Arn"].endswith(":user/crawl-agent"):
        raise Failed("this needs an admin session, not crawl-agent")
    zone = zone_id()
    if TAG not in aws("iam", "get-role", "--role-name", ACCOUNT_ROLE)["Role"].get("Tags", []):
        raise Failed(f"role {ACCOUNT_ROLE} exists without the project tag")
    if not settings().get("ACCOUNT_SECRET"):
        raise Failed(f"cannot read the settings of {ACCOUNT}: run create.py --account first")
    bucket_is_ours(caller["Account"])
    found = identity()
    if found and TAG not in found.get("Tags", []):
        raise Failed(f"the SES identity {REPLIES} exists without the project tag")
    for wanted in [mx_record(), *dkim_records()]:
        is_there(zone, wanted)
    name, rules = active_set()
    if name and name != RULE_SET and not shared and not any(r["Name"] == RULE for r in rules):
        raise Failed(f"the set of receipt rules {name} is active and not ours. An account has only one. "
                     f"If it is fine to add the rule {RULE} to it, run this with --shared-rule-set")
    if name != RULE_SET:
        refuse_catch_all(name, rules)
    return caller["Account"], zone, name or RULE_SET


def site_is_ours(found):
    # The service knows its own addresses, which it never hands a mail on to, by the site's.
    if urlsplit(found.get("SITE_URL", "")).hostname != SITE:
        raise Failed(f"the site is not at {SITE} yet: run setup_domain.py first")
    name = identity(SITE)
    if not name or not name.get("VerifiedForSendingStatus"):
        raise Failed(f"SES has not confirmed {SITE}: run setup_domain.py first")
    if TAG not in name.get("Tags", []):
        raise Failed(f"the SES identity {SITE} exists without the project tag")


def contact_preflight(shared):
    """Everything that could stop the public address, before anything is changed."""
    caller = aws("sts", "get-caller-identity")
    if caller["Arn"].endswith(":user/crawl-agent"):
        raise Failed("this needs an admin session, not crawl-agent")
    account, zone, found = caller["Account"], zone_id(), settings()
    if not bucket_is_ours(account) or found.get("MAIL_BUCKET") != BUCKET:
        raise Failed("answers to mails are not set up yet: run this without --contact first")
    site_is_ours(found)
    is_there(zone, mx_record(SITE))
    rule_set = contact_rule_set(shared)
    if not release_knows():
        raise Failed(f"the live release does not know {CONTACT} yet, or the account service does not answer: "
                     "publish the release, wait until it is deployed, then run this again")
    return account, zone, rule_set


def contact_rule_set(shared):
    """The active set, if our rule is in it and nobody else's set would be touched unasked."""
    name, rules = active_set()
    if not rule_named(rules, RULE):
        raise Failed("the receipt rule is not active: run this without --contact first")
    if name != RULE_SET and not shared:
        raise Failed(f"the set of receipt rules {name} is not ours. If it is fine to add the rule "
                     f"{CONTACT_RULE} to it, run this with --shared-rule-set")
    refuse_catch_all(name, rules)
    return name


def add_records(zone, records):
    # CREATE, not UPSERT: Route 53 itself then refuses to change a record that exists.
    changes = [{"Action": "CREATE", "ResourceRecordSet": r} for r in records if not is_there(zone, r)]
    if changes:
        made = aws("route53", "change-resource-record-sets", "--hosted-zone-id", zone,
                   "--change-batch", js({"Changes": changes}))
        # Whoever asks too early is told for 15 minutes that there is none.
        print("waiting until all name servers have the DNS records (about a minute)", flush=True)
        aws("route53", "wait", "resource-record-sets-changed", "--id", made["ChangeInfo"]["Id"])


def wait_for(what, look, minutes, otherwise):
    """Looks until `look` gives something. The time is counted in looks, about."""
    print(f"waiting for {what} (up to {minutes} minutes)", flush=True)
    for _ in range(int(minutes * 60 / 15)):
        found = look()
        if found:
            return found
        time.sleep(POLL)
    raise NotArrived(otherwise)


def deletes_by_itself(account):
    s3(account, "put-bucket-lifecycle-configuration", "--lifecycle-configuration", js({"Rules": [
        {"ID": prefix.rstrip("/"), "Status": "Enabled", "Filter": {"Prefix": prefix},
         "Expiration": {"Days": days}}
        for prefix, days in ((INBOX, INBOX_DAYS), (CONTACT_INBOX, INBOX_DAYS), (KEPT, KEPT_DAYS),
                             (TALKS, KEPT_DAYS), (HELD, INBOX_DAYS))]}))


def mail_bucket(account, rule_set):
    if not bucket_is_ours(account):
        aws("s3api", "create-bucket", "--bucket", BUCKET,
            "--create-bucket-configuration", f"LocationConstraint={REGION}")
        # The tag first: without it a second run would not take the bucket for ours.
        s3(account, "put-bucket-tagging", "--tagging", js({"TagSet": [TAG]}))
    s3(account, "put-public-access-block", "--public-access-block-configuration",
       "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true")
    deletes_by_itself(account)
    rules = f"arn:aws:ses:{REGION}:{account}:receipt-rule-set/{rule_set}:receipt-rule"
    # For both rules, whether the second is there or not: each into its own folder.
    s3(account, "put-bucket-policy", "--policy", js({"Version": "2012-10-17", "Statement": [{
        "Sid": sid, "Effect": "Allow", "Principal": {"Service": "ses.amazonaws.com"},
        "Action": "s3:PutObject", "Resource": f"arn:aws:s3:::{BUCKET}/{prefix}*",
        "Condition": {"StringEquals": {"AWS:SourceAccount": account, "AWS:SourceArn": f"{rules}/{rule}"}}}
        for sid, rule, prefix in (("MailsArrive", RULE, INBOX),
                                  ("PublicMailsArrive", CONTACT_RULE, CONTACT_INBOX))]}))
    print("bucket ready")


def mail_identity(zone):
    if not identity():
        aws("sesv2", "create-email-identity", "--email-identity", REPLIES, "--tags", js([TAG]),
            "--dkim-signing-attributes", js({"NextSigningKeyLength": "RSA_2048_BIT"}))
    records = dkim_records()
    if len(records) != 3:
        raise Failed("SES gave no DKIM tokens; run again")
    add_records(zone, records)
    wait_for("SES to see the DNS records", lambda: identity().get("VerifiedForSendingStatus"), 15,
             "SES has not confirmed the name yet; nothing has changed for anybody. Run again later")
    print("SES identity ready")


def permission():
    if role_policy() != wanted_policy():
        aws("iam", "put-role-policy", "--role-name", ACCOUNT_ROLE, "--policy-name", POLICY,
            "--policy-document", js(wanted_policy()))
    print("permission ready")


def put_rule(rule_set, rules, name):
    ours = rule_named(rules, name)
    if not ours or not rule_as_wanted(ours):
        # SES tries here whether it may write into the bucket.
        aws("ses", "update-receipt-rule" if ours else "create-receipt-rule",
            "--rule-set-name", rule_set, "--rule", js(wanted_rule(name)))


def receipt_rule(rule_set):
    name, rules = active_set()
    if not name:
        aws("ses", "create-receipt-rule-set", "--rule-set-name", rule_set, missing=["AlreadyExists"])
        rules = aws("ses", "describe-receipt-rule-set", "--rule-set-name", rule_set).get("Rules", [])
    put_rule(rule_set, rules, RULE)
    if not name:
        aws("ses", "set-active-receipt-rule-set", "--rule-set-name", rule_set)
    print(f"receipt rule ready, in the set {rule_set}")


def try_it(account, to=None, inbox=INBOX, minutes=10):
    """A mail from the new name, to itself or to `to`, has to arrive in the folder `inbox`."""
    mark = f"setup-{uuid.uuid4().hex}"
    probe = f"{mark}@{REPLIES}"
    text = {"Data": "Sent by setup_replies.py to see whether mails arrive."}
    sent = aws("sesv2", "send-email", "--from-email-address", probe,
               "--destination", js({"ToAddresses": [to or probe]}),
               "--content", js({"Simple": {"Subject": {"Data": mark}, "Body": {"Text": text}}}))
    if not sent.get("MessageId"):
        raise Failed("SES did not take the test mail; run again")

    def arrived():
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "mail"
            for item in listed(account, inbox):
                # Somebody else's mail may be there already: only its head is looked at, for our mark.
                s3(account, "get-object", "--key", item["Key"], "--range", "bytes=0-16383", str(path),
                   missing=["NoSuchKey", "InvalidRange"])
                if path.exists() and mark.encode() in path.read_bytes():
                    return item["Key"]
        return None

    key = wait_for("the test mail", arrived, minutes,
                   "the test mail has not arrived; nothing has changed for anybody. DNS may need more "
                   "time: run again later")
    s3(account, "delete-object", "--key", key)
    print("a test mail has arrived")


# --- switching ---

def use(files, change):
    """`change`: settings to set, or with None to remove. All others stay."""
    before = settings()
    if not before.get("ACCOUNT_SECRET"):
        raise Failed(f"cannot read the settings of {ACCOUNT}; not touching them")
    wanted = {k: v for k, v in {**before, **change}.items() if v is not None}
    if wanted != before:
        path = Path(files) / "environment.json"
        path.unlink(missing_ok=True)
        # With secrets in it: a file only this user can read, not the process list.
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT, 0o600), "w") as out:
            out.write(js({"Variables": wanted}))
        aws("lambda", "update-function-configuration", "--function-name", ACCOUNT,
            "--environment", f"file://{path}")
        aws("lambda", "wait", "function-updated-v2", "--function-name", ACCOUNT)


def remember(value, name=PARAMETER):
    if parameter(name) != value:
        aws("ssm", "put-parameter", "--name", name, "--value", value, "--type", "String", "--overwrite")


def off(files):
    # The bucket stays in the settings: mails that were sent carry the old address, and their
    # answers still have to reach the operator.
    if parameter() or settings().get("REPLY_DOMAIN"):
        remember(OFF)
        use(files, {"REPLY_DOMAIN": None})
    print("Answers to mails from now on go straight to the operator's inbox. Answers to earlier mails "
          "still arrive in the panel and are handed on.")


def contact_on(shared):
    account, zone, rule_set = contact_preflight(shared)
    # Its folder and the right of SES to write into it.
    mail_bucket(account, rule_set)
    # The rule first: with the MX record alone SES would refuse the mails.
    put_rule(rule_set, active_set()[1], CONTACT_RULE)
    add_records(zone, [mx_record(SITE)])
    print(f"rule and MX record ready for {CONTACT}")
    # The service looks into the bucket every five minutes already, and drops a mail of our own: it can
    # be quicker than this script. Then the next one is seen.
    for left in (2, 1, 0):
        try:
            try_it(account, CONTACT, CONTACT_INBOX, 4)
            break
        except NotArrived:
            if not left:
                raise Failed(f"no test mail has arrived at {CONTACT}. Rule and MX record are there, so mails "
                             "may arrive soon: DNS can need an hour. Run this again then") from None
            print("not yet: sending another one")
    print(f"""
Done. Mails to {CONTACT} go on within five minutes to the address "Replies to mails go to" of
the invoice details in the operator panel, or to the operators if none is entered there. Try it:
write to it from a mailbox that is not the one they go to, and look in the junk folder too.""")


def answer_preflight():
    """Everything that could stop it, before anything is changed."""
    caller = aws("sts", "get-caller-identity")
    if caller["Arn"].endswith(":user/crawl-agent"):
        raise Failed("this needs an admin session, not crawl-agent")
    account, found = caller["Account"], settings()
    if TAG not in aws("iam", "get-role", "--role-name", ACCOUNT_ROLE)["Role"].get("Tags", []):
        raise Failed(f"role {ACCOUNT_ROLE} exists without the project tag")
    if not bucket_is_ours(account) or found.get("MAIL_BUCKET") != BUCKET:
        raise Failed("answers to mails are not set up yet: run this without --answer first")
    site_is_ours(found)
    if found.get("MAIL_CONFIGURATION_SET") != CONFIGURATION_SET:
        raise Failed("the account service sends with another configuration set than this script knows")
    if not release_knows("answers"):
        raise Failed("the live release cannot answer mails yet, or the account service does not answer: "
                     "publish the release, wait until it is deployed, then run this again")
    return account


def answer_on(files):
    account = answer_preflight()
    deletes_by_itself(account)
    if role_policy(ANSWER_POLICY) != answer_policy(account):
        aws("iam", "put-role-policy", "--role-name", ACCOUNT_ROLE, "--policy-name", ANSWER_POLICY,
            "--policy-document", js(answer_policy(account)))
    print(f"permission ready: the account service may send as {CONTACT}")
    remember(CONTACT, ANSWER_PARAMETER)
    # Last: from here on the panel offers it.
    use(files, {"ANSWER_FROM": CONTACT})
    print(f"""
Done. Mails to {CONTACT} are answered in the operator panel, under "Mails". Try it: write to it
from a mailbox of your own, wait five minutes, answer there, and look at what arrives. If the panel
says that the mail service refused the answer, wait a minute: a new permission needs that long.""")


def answer_off(files):
    # In the other order: nothing is offered that is not allowed.
    if parameter(ANSWER_PARAMETER):
        remember(OFF, ANSWER_PARAMETER)
    use(files, {"ANSWER_FROM": None})
    if role_policy(ANSWER_POLICY):
        aws("iam", "delete-role-policy", "--role-name", ACCOUNT_ROLE, "--policy-name", ANSWER_POLICY)
    print(f"The panel shows mails to {CONTACT} and can no longer answer them. The copies still arrive in "
          "your own mailbox.")


def contact_off():
    """Takes the address out of our rules, however they look by now, and changes nothing else in them."""
    name, rules = active_set()
    for rule in rules:
        if rule["Name"] not in (RULE, CONTACT_RULE) or not takes_contact(rule):
            continue
        others = [r for r in rule["Recipients"] if plain(r) != CONTACT]
        if others:
            aws("ses", "update-receipt-rule", "--rule-set-name", name,
                "--rule", js({**rule, "Recipients": others}))
        else:
            # Never one without recipients: that would take every mail.
            aws("ses", "delete-receipt-rule", "--rule-set-name", name, "--rule-name", rule["Name"])
    taken = still_taken(active_set()[1])
    if taken:
        raise Failed(f"mails to {CONTACT} can still arrive: {taken}. Somebody has made it so by hand. Take "
                     f"that out in the SES console (Email receiving, the set {name}), then run this again")
    # The MX record stays: with it SES refuses a mail at once, and the sender hears of it.
    print(f"Mails to {CONTACT} are refused from now on, and their senders are told. Answers to our mails "
          "still arrive.")


def main():
    global profile
    options = argparse.ArgumentParser(description="See the top of this file.")
    options.add_argument("--profile", help="of the AWS CLI; else the login it finds by itself")
    part = options.add_mutually_exclusive_group()
    part.add_argument("--contact", action="store_true", help=f"only {CONTACT}: on, or with --off off")
    part.add_argument("--answer", action="store_true",
                      help=f"the panel may answer as {CONTACT}: on, or with --off off")
    options.add_argument("--shared-rule-set", action="store_true",
                         help="add or change our rule in the set of another project that is active")
    what = options.add_mutually_exclusive_group()
    what.add_argument("--check", action="store_true", help="look only, change nothing")
    what.add_argument("--off", action="store_true", help="answers go straight to the operator again")
    args = options.parse_args()
    profile = args.profile
    if args.check:
        return check()
    if args.contact:
        return contact_off() if args.off else contact_on(args.shared_rule_set)
    with tempfile.TemporaryDirectory() as files:
        if args.answer:
            return answer_off(files) if args.off else answer_on(files)
        if args.off:
            return off(files)
        account, zone, rule_set = preflight(args.shared_rule_set)
        mail_bucket(account, rule_set)
        mail_identity(zone)
        permission()
        receipt_rule(rule_set)
        add_records(zone, [mx_record()])
        # Once it receives, the service picks mails up by itself: no test mail in its way.
        if not settings().get("MAIL_BUCKET"):
            try_it(account)
        remember(REPLIES)
        use(files, {"MAIL_BUCKET": BUCKET, "REPLY_DOMAIN": REPLIES})
    print(f"""
Done. Mails to team leads now ask for answers at {REPLIES}. An answer shows in the operator
panel within five minutes and goes on to the address "Replies to mails go to" of the invoice
details, or to the operators. Try it: answer a mail of a booking of your own.""")


if __name__ == "__main__":
    try:
        main()
    except Failed as error:
        sys.exit(f"stopped: {error}")
