#!/usr/bin/env python3
"""Lets the account service take payments through Stripe (#90), in Stripe's TEST mode: no real money.
Run by the owner from an admin session, after the release that knows about Stripe is live:

    python3 -I infra/aws/setup_stripe.py --check     look only, change nothing
    python3 -I infra/aws/setup_stripe.py             set it up, try it, then switch it on
    python3 -I infra/aws/setup_stripe.py --off       as before Stripe: own invoices, marked paid by hand

It uses the profile `default`; `--profile <name>` takes another. It takes about two minutes and asks
for two keys, which do not show while you type or paste them:
1. the secret key of the test mode (sk_test_...). It is used now, to make the webhook endpoint, and
   is not kept
2. a restricted key of the test mode (rk_test_...), which is kept. It needs "Write" for Customers and
   Invoices and "Read" for Payment Intents, Charges, Disputes and Balance; in the list of permissions
   some have longer names. Enter alone keeps the first key instead: simpler, and good enough for a
   test mode

A key of the live mode is refused, here and by the service. Nothing is written before both keys have
been tried and you have typed a confirmation. Whatever stops it, run it again. To change a key, run
it again too.

It adds:
- at Stripe a webhook endpoint for the account service, with the API version that the service speaks.
  One that an earlier run made is deleted at the end; until then both are believed
- the parameters /crawl-stripe/test-key and /crawl-stripe/test-webhook in the Parameter Store, as
  SecureString of the standard kind, which costs nothing. The agent's user (crawl-agent) may not read
  them: it may read /crawl/* only
- an inline policy `crawl-stripe` on `crawl-pass-account`: read these two
Then it switches on: STRIPE_MODE in the settings of the account service. It sends the service a signed
message, and switches off again if that is not understood. Last comes the parameter
/crawl/stripe-mode, from which create.py knows of it.

No key, account id or address is printed or stored in the repository.
"""

import argparse
import getpass
import hashlib
import hmac
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import uuid
from pathlib import Path

REGION = "eu-central-1"
ACCOUNT, ACCOUNT_ROLE = "crawl-account", "crawl-pass-account"
POLICY = "crawl-stripe"
KEY, WEBHOOK = "/crawl-stripe/test-key", "/crawl-stripe/test-webhook"
PARAMETER, OFF, MODE = "/crawl/stripe-mode", "off", "test"
TAG = {"Key": "Project", "Value": "crawl"}
STRIPE = "https://api.stripe.com"
# As in services/account/src/stripe: client.ts and payments.ts. A test compares them.
API_VERSION = "2026-12-16.endive"
EVENTS = [
    "invoice.paid", "invoice.voided", "invoice.marked_uncollectible", "invoice.overdue",
    "invoice_payment.paid", "charge.updated", "charge.refunded", "refund.failed",
    "charge.dispute.created", "charge.dispute.funds_withdrawn", "charge.dispute.funds_reinstated",
    "charge.dispute.closed", "credit_note.created", "credit_note.voided",
]
CONFIRMATION = "switch on test mode"
# Seconds between two looks; the tests do not wait.
POLL = float(os.environ.get("CRAWL_POLL", "5"))

profile = "default"


class Failed(Exception):
    pass


def aws(*args, missing=None):
    """Runs one CLI command. With `missing`, an error with one of these words returns None."""
    run = subprocess.run(
        ["aws", *args, "--profile", profile, "--region", REGION, "--output", "json"],
        capture_output=True, text=True,
    )
    if run.returncode:
        if missing and any(word in run.stderr for word in missing):
            return None
        raise Failed(f"aws {' '.join(args[:2])} failed: {run.stderr.strip()}")
    return json.loads(run.stdout) if run.stdout.strip() else {}


def js(value):
    return json.dumps(value, separators=(",", ":"))


def private_file(folder, name, text):
    """For secrets: a file only this user can read, not the process list."""
    path = Path(folder) / name
    path.unlink(missing_ok=True)
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT, 0o600), "w") as out:
        out.write(text)
    return path


def curl(url, method="GET", headers=(), data=None):
    """Status and answer. Everything goes in through stdin, so that no key is in the process list."""
    def quoted(text):
        return '"' + text.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n") + '"'

    lines = [f"url = {quoted(url)}", f"request = {method}", "silent", "max-time = 20", "globoff",
             'write-out = "\\n%{http_code}"', *(f"header = {quoted(h)}" for h in headers)]
    if data is not None:
        lines.append(f"data-raw = {quoted(data)}")
    run = subprocess.run(["curl", "--disable", "--config", "-"], input="\n".join(lines),
                         capture_output=True, text=True)
    text, _, status = run.stdout.rpartition("\n")
    if run.returncode or not status.isdigit():
        return 0, {}
    try:
        answer = json.loads(text)
    except ValueError:
        answer = {}
    return int(status), answer if isinstance(answer, dict) else {}


# --- Stripe ---

def form(values, prefix=""):
    """a[b][0]=c, as Stripe reads it."""
    from urllib.parse import quote
    pairs = []
    items = enumerate(values) if isinstance(values, list) else values.items()
    for name, value in items:
        full = f"{prefix}[{name}]" if prefix else str(name)
        if isinstance(value, (dict, list)):
            pairs += form(value, full)
        else:
            value = str(value).lower() if isinstance(value, bool) else str(value)
            pairs.append(f"{quote(full, safe='')}={quote(value, safe='')}")
    return pairs


def stripe(key, method, path, values=None, what="that"):
    if not is_test_key(key):
        raise Failed("not a key of the test mode; nothing was sent")
    headers = [f"Authorization: Bearer {key}", f"Stripe-Version: {API_VERSION}"]
    if method == "POST":
        headers.append(f"Idempotency-Key: crawl-setup-{uuid.uuid4().hex}")
    status, answer = curl(STRIPE + path, method, headers,
                          "&".join(form(values or {})) if method == "POST" else None)
    if status != 200:
        if status == 0:
            raise Failed("Stripe did not answer; run again")
        # Not Stripe's sentence: it may repeat a part of the key.
        code = (answer.get("error") or {}).get("code") or (answer.get("error") or {}).get("type")
        word = code if isinstance(code, str) and re.fullmatch(r"[a-z_]{1,60}", code) else "refused"
        raise Failed(f"Stripe does not allow {what} with this key ({status}, {word})")
    if answer.get("livemode") is True:
        raise Failed("Stripe answered from the live mode")
    return answer


def is_test_key(key):
    return re.fullmatch(r"(sk|rk)_test_[A-Za-z0-9_]{10,}", key) is not None


def ask_key(prompt, kinds, otherwise=None):
    # Without a terminal, as in the tests, a line of the input.
    given = (getpass.getpass(prompt) if sys.stdin.isatty() else sys.stdin.readline()).strip()
    if not given and otherwise:
        return otherwise
    if "_live_" in given:
        raise Failed("that is a key of the LIVE mode. Only the test mode is allowed for now")
    if not is_test_key(given) or not given.startswith(kinds):
        raise Failed(f"that is no key of the kind {' or '.join(k + '...' for k in kinds)}")
    return given


READS = {
    "/v1/customers": "reading customers", "/v1/invoices": "reading invoices",
    "/v1/invoice_payments": "reading the payments of invoices",
    "/v1/payment_intents": "reading payment intents", "/v1/charges": "reading charges",
    "/v1/disputes": "reading disputes", "/v1/balance_transactions": "reading the balance",
}


def try_reading(key):
    for path, what in READS.items():
        for one in stripe(key, "GET", f"{path}?limit=1", what=what).get("data", []):
            if one.get("livemode") is True:
                raise Failed("Stripe answered from the live mode")


def try_writing(kept, secret):
    """The kept key makes a customer and a draft, which the other one must see; both go again."""
    # With an address, as every customer of the service has one: Stripe makes no invoice that is to be
    # sent for a customer without.
    customer = stripe(kept, "POST", "/v1/customers", {
        "name": "Setup check, to be deleted", "email": "setup-check@example.com",
        "metadata": {"project": "couch-crawl"},
    }, "writing customers")["id"]
    try:
        try:
            stripe(secret, "GET", f"/v1/customers/{customer}")
        except Failed:
            raise Failed("the two keys are of two different Stripe accounts") from None
        draft = stripe(kept, "POST", "/v1/invoices", {
            "customer": customer, "collection_method": "send_invoice", "days_until_due": 1,
            "auto_advance": False, "pending_invoice_items_behavior": "exclude",
            "payment_settings": {"payment_method_types": ["card"]},
        }, "writing invoices")["id"]
        stripe(kept, "DELETE", f"/v1/invoices/{draft}", what="deleting a draft")
    finally:
        stripe(kept, "DELETE", f"/v1/customers/{customer}", what="deleting a customer")


def our_endpoints(secret, url):
    found = stripe(secret, "GET", "/v1/webhook_endpoints?limit=100", what="reading webhook endpoints")
    return [e["id"] for e in found.get("data", []) if e.get("url") == url]


# --- looking ---

def settings():
    """With secrets in it: never printed."""
    found = aws("lambda", "get-function-configuration", "--function-name", ACCOUNT)
    return found.get("Environment", {}).get("Variables", {})


def parameter(name):
    found = aws("ssm", "get-parameter", "--name", name, "--with-decryption",
                missing=["ParameterNotFound"])
    return found and found["Parameter"]["Value"]


def webhook_url():
    found = aws("lambda", "get-function-url-config", "--function-name", ACCOUNT)
    return found["FunctionUrl"].rstrip("/") + "/stripe"


def role_policy():
    found = aws("iam", "get-role-policy", "--role-name", ACCOUNT_ROLE, "--policy-name", POLICY,
                missing=["NoSuchEntity"])
    return found and found["PolicyDocument"]


def wanted_policy(account):
    # The key that encrypts them is AWS's own for the Parameter Store: whoever may read a parameter
    # may use it, so nothing is needed for it here.
    return {"Version": "2012-10-17", "Statement": [{
        "Effect": "Allow", "Action": "ssm:GetParameters",
        "Resource": [f"arn:aws:ssm:{REGION}:{account}:parameter{name}" for name in (KEY, WEBHOOK)]}]}


def answer_of(url, body="{}", signature=None):
    headers = ["Content-Type: application/json"]
    if signature:
        headers.append(f"Stripe-Signature: {signature}")
    status, answer = curl(url, "POST", headers, body)
    return status, answer.get("error")


def check():
    """Every line stands alone, and nothing is changed."""
    def kept(name):
        value = parameter(name)
        if not value:
            return "not there"
        return "there" if name != KEY or is_test_key(value) else "there, but NOT of the test mode"

    def permission():
        account = aws("sts", "get-caller-identity")["Account"]
        return "there" if role_policy() == wanted_policy(account) else "missing"

    def service():
        status, error = answer_of(webhook_url())
        return {
            (503, "stripe-off"): "knows of Stripe, switched off",
            (400, "bad-signature"): "listens to Stripe",
            (503, "no-key"): "switched on, but cannot read the keys",
        }.get((status, error), "does not know of Stripe yet: a release is needed first")

    for label, look in (
        ("key", lambda: kept(KEY)), ("webhook secret", lambda: kept(WEBHOOK)),
        ("permission", permission), ("account service", service),
        ("remembered for create.py", lambda: parameter(PARAMETER) or "nothing yet"),
        ("switched on", lambda: settings().get("STRIPE_MODE") or "no"),
    ):
        try:
            print(f"{label}: {look()}")
        except Failed as error:
            print(f"{label}: cannot tell ({'no permission' if 'AccessDenied' in str(error) else error})")


# --- changing ---

def preflight():
    """Everything at AWS that could stop the run, before anything is changed."""
    caller = aws("sts", "get-caller-identity")
    if caller["Arn"].endswith(":user/crawl-agent"):
        raise Failed("this needs an admin session, not crawl-agent")
    if TAG not in aws("iam", "get-role", "--role-name", ACCOUNT_ROLE)["Role"].get("Tags", []):
        raise Failed(f"role {ACCOUNT_ROLE} exists without the project tag")
    if not settings().get("ACCOUNT_SECRET"):
        raise Failed(f"cannot read the settings of {ACCOUNT}: run create.py --account first")
    url = webhook_url()
    if answer_of(url) not in ((503, "stripe-off"), (400, "bad-signature"), (503, "no-key")):
        raise Failed("the account service does not know of Stripe yet: make a release first")
    return caller["Account"], url


def confirm(words, text):
    print(f"\n{text}\nType  {words}  to go on, anything else to stop: ", end="", flush=True)
    if sys.stdin.readline().strip() != words:
        raise Failed("not confirmed; nothing has changed")


def secret_parameter(files, name, value):
    path = private_file(files, "parameter.json", js({
        "Name": name, "Value": value, "Type": "SecureString", "Tier": "Standard", "Overwrite": True}))
    try:
        aws("ssm", "put-parameter", "--cli-input-json", f"file://{path}")
    finally:
        path.unlink()


def remember(value):
    if parameter(PARAMETER) != value:
        aws("ssm", "put-parameter", "--name", PARAMETER, "--value", value, "--type", "String", "--overwrite")


def use(files, change):
    """`change`: settings to set, or with None to remove. All others stay."""
    before = settings()
    if not before.get("ACCOUNT_SECRET"):
        raise Failed(f"cannot read the settings of {ACCOUNT}; not touching them")
    wanted = {k: v for k, v in {**before, **change}.items() if v is not None}
    if wanted != before:
        path = private_file(files, "environment.json", js({"Variables": wanted}))
        aws("lambda", "update-function-configuration", "--function-name", ACCOUNT,
            "--environment", f"file://{path}")
        aws("lambda", "wait", "function-updated-v2", "--function-name", ACCOUNT)


def understands(url, secret):
    """A message signed as Stripe signs, about nothing. New permissions take a moment to work."""
    body = js({"object": "event", "type": "crawl.setup", "livemode": False, "data": {"object": {}}})
    for _ in range(24):
        now = int(time.time())
        signed = hmac.new(secret.encode(), f"{now}.{body}".encode(), hashlib.sha256).hexdigest()
        if answer_of(url, body, f"t={now},v1={signed}")[0] == 200:
            return True
        time.sleep(POLL)
    return False


def on(files):
    account, url = preflight()
    print("Two keys of Stripe's TEST mode are needed: Stripe's dashboard, test mode or sandbox, "
          "Developers, API keys.")
    secret = ask_key("Secret key, sk_test_... (used now, not kept): ", ("sk_test_",))
    kept = ask_key("Restricted key to keep, rk_test_... (Enter: keep the first one): ",
                   ("rk_test_", "sk_test_"), secret)
    try_reading(kept)
    old = our_endpoints(secret, url)
    confirm(CONFIRMATION, f"""Both keys work and are of the test mode. This will now
- make a webhook endpoint at Stripe{f' and delete {len(old)} from before' if old else ''}
- keep the {'restricted' if kept.startswith('rk_') else 'secret'} key and the webhook's secret in AWS, encrypted
- let the account service read them, and switch payments through Stripe on, in TEST mode:
  customers get Stripe's invoices, on which only made-up cards work, and you can no longer mark a
  booking as paid by hand. Do not do this while real customers are paying you""")
    try_writing(kept, secret)
    made = stripe(secret, "POST", "/v1/webhook_endpoints", {
        "url": url, "enabled_events": EVENTS, "api_version": API_VERSION,
        "description": "Wickwardens account service", "metadata": {"project": "couch-crawl"},
    }, "making webhook endpoints")
    signing = made.get("secret", "")
    if not re.fullmatch(r"whsec_[A-Za-z0-9+/=_-]+", signing):
        raise Failed("Stripe gave no secret for the webhook endpoint; run again")
    print("webhook endpoint ready")
    # The one from before is believed as long as its messages may still be on their way.
    earlier = (parameter(WEBHOOK) or "").split(",")[0]
    secret_parameter(files, KEY, kept)
    secret_parameter(files, WEBHOOK, ",".join(filter(None, (signing, earlier))))
    print("keys stored")
    if role_policy() != wanted_policy(account):
        aws("iam", "put-role-policy", "--role-name", ACCOUNT_ROLE, "--policy-name", POLICY,
            "--policy-document", js(wanted_policy(account)))
    print("permission ready")
    was = settings().get("STRIPE_MODE")
    use(files, {"STRIPE_MODE": MODE})
    print("switched on; trying it (up to 2 minutes)", flush=True)
    # One that was on already may keep the old secret in memory for a minute; it looks again by itself.
    if not understands(url, signing):
        if not was:
            use(files, {"STRIPE_MODE": None})
            raise Failed("the account service did not understand a signed message. It is switched "
                         "off again; run --check, then this once more")
        raise Failed("the account service did not understand a message with the new secret. The old "
                     "endpoint is still there; run --check, then this once more")
    remember(MODE)
    for endpoint in old:
        stripe(secret, "DELETE", f"/v1/webhook_endpoints/{endpoint}", what="deleting an old endpoint")
    print("""
Done. Payments go through Stripe, in TEST mode. Try it: request a paid session with an address of your
own, confirm it in the operator panel, and pay on the page from the mail with Stripe's test card
4242 4242 4242 4242, any later date and any three digits. The panel shows it as paid within seconds.""")


def off(files):
    if settings().get("STRIPE_MODE") or parameter(PARAMETER) == MODE:
        confirm("switch off", """Payments go back to how they were: your own invoices, marked as paid by hand.
Invoices that are open at Stripe can still be paid there, and the service would not hear of it: look at
them first (operator panel) and void them in Stripe's dashboard. The keys stay in AWS.""")
        remember(OFF)
        use(files, {"STRIPE_MODE": None})
    print("Payments through Stripe are off.")


def main():
    global profile
    options = argparse.ArgumentParser(description="See the top of this file.")
    options.add_argument("--profile", default="default")
    what = options.add_mutually_exclusive_group()
    what.add_argument("--check", action="store_true", help="look only, change nothing")
    what.add_argument("--off", action="store_true", help="payments as before Stripe")
    args = options.parse_args()
    profile = args.profile
    if args.check:
        return check()
    with tempfile.TemporaryDirectory() as files:
        return off(files) if args.off else on(files)


if __name__ == "__main__":
    try:
        main()
    except Failed as error:
        sys.exit(f"stopped: {error}")
    except KeyboardInterrupt:
        sys.exit("\nstopped")
