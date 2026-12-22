#!/usr/bin/env python3
"""The one-time setup of the invitation mails (#52) that `crawl-agent` may not do. Run from an
admin session, only on the owner's instruction:

    python3 -I infra/aws/setup_mail.py --check     look only, change nothing
    python3 -I infra/aws/setup_mail.py             set it up; waits for the DNS check of SES

What it changes, all in eu-central-1 and safe to run again to finish a partial run:
- SES configuration set `crawl-invitations`: addresses that bounce or complain are not kept (D17)
- SES domain identity couchcrawl.derschweigert.de with DKIM, tagged Project=crawl
- DNS, only added and never changed: three DKIM records `<token>._domainkey.couchcrawl...`,
  the TXT record of couchcrawl.derschweigert.de (SPF) and of _dmarc.couchcrawl.derschweigert.de
- role `crawl-pass-game`: an inline policy `crawl-mail`, to send as invite@... and nothing else
- user `crawl-agent`: a policy `crawl-operator-mail`, to read the state of the above
- the request to AWS to leave the SES test mode. This one counts for the whole account in this
  region, so it is left alone if the account has left it or has already told SES about itself.

No account id, address of a person or resource id is stored in the repository.
"""

import argparse
import json
import subprocess
import sys
import time

REGION = "eu-central-1"
ZONE = "derschweigert.de."
SITE = "couchcrawl.derschweigert.de"
SENDER = f"invite@{SITE}"
CONFIGURATION_SET = "crawl-invitations"
ROLE = "crawl-pass-game"
ROLE_POLICY = "crawl-mail"
AGENT = "crawl-agent"
AGENT_POLICY = "crawl-operator-mail"
TAG = {"Key": "Project", "Value": "crawl"}
WEBSITE = f"https://{SITE}/"
USE_CASE = f"""\
Couch Crawl is a cooperative browser game for teams of up to ten colleagues ({WEBSITE}). A team \
lead opens a game session and invites the team. This account would send one kind of mail for it: \
the invitation to one session. It is sent from {SENDER}, one mail for each player, when the team \
lead enters the names and addresses of their own colleagues by hand and presses "Send". It holds \
a short description of the game, the link to the session and the name of the person who invites.

There are no mailing lists, newsletters, advertising or automatic mails, and no bought or \
collected addresses. Only holders of a secret key can send. The software allows 10 mails at a \
time, 30 for a session and 100 a day; we expect fewer than 200 a month.

Names and addresses are used for the mail and not stored by us, so nobody is written to again \
unless a team lead enters the address again. Nothing is resent automatically, also not after a \
bounce. A configuration set of its own records the bounce and complaint rates, and sending can be \
switched off there. The mail names the person who invited, so a recipient knows whom to ask to stop.
"""


class Failed(Exception):
    pass


def aws(*args, missing=None):
    """Runs one CLI command. With `missing`, an error of that kind returns None."""
    run = subprocess.run(["aws", *args, "--region", REGION, "--output", "json"],
                         capture_output=True, text=True)
    if run.returncode:
        if missing and missing in run.stderr:
            return None
        raise Failed(f"aws {' '.join(args[:2])} failed: {run.stderr.strip()}")
    return json.loads(run.stdout) if run.stdout.strip() else {}


def js(value):
    return json.dumps(value, separators=(",", ":"))


def allow(actions, resources="*", condition=None):
    statement = {"Effect": "Allow", "Action": actions, "Resource": resources}
    if condition:
        statement["Condition"] = condition
    return statement


def policy(*statements):
    return js({"Version": "2012-10-17", "Statement": statements})


# --- looking ---

def identity():
    return aws("sesv2", "get-email-identity", "--email-identity", SITE, missing="NotFoundException")


def configuration_set():
    return aws("sesv2", "get-configuration-set", "--configuration-set-name", CONFIGURATION_SET,
               missing="NotFoundException")


def zone_id():
    zones = aws("route53", "list-hosted-zones-by-name", "--dns-name", ZONE)["HostedZones"]
    for zone in zones:
        if zone["Name"] == ZONE and not zone["Config"]["PrivateZone"]:
            return zone["Id"].split("/")[-1]
    raise Failed(f"no public zone {ZONE}")


def text_records():
    return [
        {"Name": f"{name}.", "Type": "TXT", "TTL": 300, "ResourceRecords": [{"Value": f'"{value}"'}]}
        for name, value in (
            (SITE, "v=spf1 include:amazonses.com -all"),
            (f"_dmarc.{SITE}", "v=DMARC1; p=quarantine; adkim=s"),
        )
    ]


def dkim_records(tokens):
    return [
        {"Name": f"{token}._domainkey.{SITE}.", "Type": "CNAME", "TTL": 300,
         "ResourceRecords": [{"Value": f"{token}.dkim.amazonses.com"}]}
        for token in tokens
    ]


def is_there(zone, wanted):
    """Whether the record exists as wanted. One that says something else ends the run."""
    name = wanted["Name"]
    if not name.endswith(f".{SITE}.") and name != f"{SITE}.":
        raise Failed(f"{name} is not under {SITE}")
    found = aws("route53", "list-resource-record-sets", "--hosted-zone-id", zone,
                "--start-record-name", name, "--start-record-type", wanted["Type"],
                "--max-items", "1")["ResourceRecordSets"]
    if not found or found[0]["Name"] != name or found[0]["Type"] != wanted["Type"]:
        return False
    values = [r["Value"].rstrip(".") for r in found[0].get("ResourceRecords", [])]
    if values != [r["Value"] for r in wanted["ResourceRecords"]]:
        raise Failed(f"{name} {wanted['Type']} exists and says something else; nobody changed it")
    return True


def review(account):
    """What SES says about leaving the test mode."""
    if account.get("ProductionAccessEnabled"):
        return "left (the account may write to anybody)"
    details = account.get("Details")
    if not details:
        return "on, nothing requested yet"
    status = details.get("ReviewDetails", {}).get("Status", "unknown")
    ours = "for this project" if details.get("WebsiteURL") == WEBSITE else "for something else"
    return f"on, requested {ours}: {status}"


def check():
    """Every line stands alone: `crawl-agent` may read only a part."""
    def dns():
        zone = zone_id()
        wanted = text_records() + dkim_records((identity() or {}).get("DkimAttributes", {}).get("Tokens", []))
        return "; ".join(f"{r['Name']} {r['Type']} {'there' if is_there(zone, r) else 'missing'}"
                         for r in wanted)

    def domain():
        found = identity()
        if not found:
            return "not there"
        dkim = found.get("DkimAttributes", {}).get("Status")
        return f"there, may send: {found.get('VerifiedForSendingStatus')}, DKIM: {dkim}"

    def suppression():
        found = configuration_set()
        if not found:
            return "not there"
        # Without the entry the account's own setting would count.
        kept = found.get("SuppressionOptions", {}).get("SuppressedReasons")
        return "there, keeps no addresses" if kept == [] else f"there, WARNING: keeps addresses ({kept})"

    def role():
        found = aws("iam", "get-role-policy", "--role-name", ROLE, "--policy-name", ROLE_POLICY,
                    missing="NoSuchEntity")
        return "there" if found is not None else "not there"

    def agent():
        attached = aws("iam", "list-attached-user-policies", "--user-name", AGENT)["AttachedPolicies"]
        return "there" if any(p["PolicyName"] == AGENT_POLICY for p in attached) else "not there"

    def account():
        found = aws("sesv2", "get-account")
        quota = found.get("SendQuota", {})
        return (f"{review(found)}; {quota.get('SentLast24Hours', 0):.0f} of "
                f"{quota.get('Max24HourSend', 0):.0f} mails in 24 hours")

    for label, look in (("domain identity", domain), ("configuration set", suppression), ("DNS", dns),
                        (f"policy of {ROLE}", role), (f"policy of {AGENT}", agent),
                        ("SES test mode", account)):
        try:
            print(f"{label}: {look()}")
        except Failed as error:
            print(f"{label}: cannot tell ({'no permission' if 'AccessDenied' in str(error) else error})")


# --- changing ---

def preflight(zone):
    """Everything that could stop the run, before anything is changed."""
    for name, found in (("domain identity", identity()), ("configuration set", configuration_set())):
        if found and TAG not in found.get("Tags", []):
            raise Failed(f"the SES {name} exists without the project tag")
    role = aws("iam", "get-role", "--role-name", ROLE)["Role"]
    if TAG not in role.get("Tags", []):
        raise Failed(f"role {ROLE} exists without the project tag")
    aws("iam", "get-user", "--user-name", AGENT)
    for record in text_records():
        is_there(zone, record)


def domain_identity():
    if not configuration_set():
        aws("sesv2", "create-configuration-set", "--configuration-set-name", CONFIGURATION_SET,
            "--suppression-options", js({"SuppressedReasons": []}),
            "--reputation-options", js({"ReputationMetricsEnabled": True}),
            "--sending-options", js({"SendingEnabled": True}), "--tags", js([TAG]))
    kept = configuration_set().get("SuppressionOptions", {}).get("SuppressedReasons")
    if kept != []:
        raise Failed(f"the configuration set {CONFIGURATION_SET} would keep addresses: {kept}")
    if not identity():
        aws("sesv2", "create-email-identity", "--email-identity", SITE, "--tags", js([TAG]),
            "--dkim-signing-attributes", js({"NextSigningKeyLength": "RSA_2048_BIT"}),
            "--configuration-set-name", CONFIGURATION_SET)
    print("SES identity and configuration set ready")
    tokens = identity().get("DkimAttributes", {}).get("Tokens", [])
    if len(tokens) != 3:
        raise Failed("SES gave no DKIM tokens; run again")
    return tokens


def add_records(zone, records):
    # CREATE, not UPSERT: Route 53 itself then refuses to change a record that exists.
    changes = [{"Action": "CREATE", "ResourceRecordSet": r} for r in records if not is_there(zone, r)]
    if changes:
        aws("route53", "change-resource-record-sets", "--hosted-zone-id", zone,
            "--change-batch", js({"Changes": changes}))
    print(f"DNS: {len(changes)} records added, {len(records) - len(changes)} were there")


def permissions(account):
    ours = [f"arn:aws:ses:{REGION}:{account}:identity/{SITE}",
            f"arn:aws:ses:{REGION}:{account}:configuration-set/{CONFIGURATION_SET}"]
    aws("iam", "put-role-policy", "--role-name", ROLE, "--policy-name", ROLE_POLICY,
        "--policy-document",
        policy(allow("ses:SendEmail", ours, {"StringEquals": {"ses:FromAddress": SENDER}})))
    document = policy(allow(["ses:GetEmailIdentity", "ses:GetConfigurationSet"], ours),
                      allow("ses:GetAccount"))
    arn = f"arn:aws:iam::{account}:policy/{AGENT_POLICY}"
    if aws("iam", "get-policy", "--policy-arn", arn, missing="NoSuchEntity") is None:
        aws("iam", "create-policy", "--policy-name", AGENT_POLICY, "--policy-document", document,
            "--tags", "Key=Project,Value=crawl")
    aws("iam", "attach-user-policy", "--user-name", AGENT, "--policy-arn", arn)
    print("permissions ready")


def wait_until_verified():
    print("waiting for SES to see the DNS records (up to 15 minutes)")
    for _ in range(60):
        if identity().get("VerifiedForSendingStatus"):
            print("the domain is confirmed")
            return
        time.sleep(15)
    raise Failed("SES has not confirmed the domain yet; run again later to finish")


def leave_test_mode():
    account = aws("sesv2", "get-account")
    details = account.get("Details")
    if not account.get("ProductionAccessEnabled") and not details:
        aws("sesv2", "put-account-details", "--production-access-enabled",
            "--mail-type", "TRANSACTIONAL", "--website-url", WEBSITE, "--contact-language", "EN",
            "--use-case-description", USE_CASE)
        print("asked AWS to leave the SES test mode; the answer goes to the account's own address")
        return
    print(f"SES test mode: {review(account)}. Nothing requested.")


def main():
    options = argparse.ArgumentParser(description="See the top of this file.")
    options.add_argument("--check", action="store_true", help="look only, change nothing")
    if options.parse_args().check:
        return check()
    account = aws("sts", "get-caller-identity")["Account"]
    zone = zone_id()
    preflight(zone)
    tokens = domain_identity()
    add_records(zone, dkim_records(tokens) + text_records())
    permissions(account)
    wait_until_verified()
    leave_test_mode()


if __name__ == "__main__":
    try:
        main()
    except Failed as error:
        sys.exit(str(error))
