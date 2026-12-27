#!/usr/bin/env python3
"""Lets the account service take payments through Stripe (#90). Run by the owner from an admin session,
after the release that knows about Stripe is live:

    python3 -I infra/aws/setup_stripe.py --check     look only, change nothing
    python3 -I infra/aws/setup_stripe.py             Stripe's TEST mode: made-up cards, no real money
    python3 -I infra/aws/setup_stripe.py --live      Stripe's LIVE mode: REAL money (docs/go-live.md first)
    python3 -I infra/aws/setup_stripe.py --off       as before Stripe: own invoices, marked paid by hand

It uses the profile `default`; `--profile <name>` takes another. It takes about two minutes and asks
for two keys, which do not show while you type or paste them:
1. the secret key of the mode (sk_test_... or sk_live_...). It is used now, to make the webhook
   endpoint, and is not kept
2. a restricted key of the same mode (rk_test_... or rk_live_...), which is kept. It needs
   "Write" for Customers and Invoices and "Read" for Payment Intents, Charges, Disputes and Balance; in
   the list of permissions some have longer names. In the test mode Enter alone keeps the first key
   instead: simpler, and good enough there. In the live mode it has to be a restricted one

A key of the other mode is refused, here and by the service. Nothing is written before both keys have
been tried and you have typed a confirmation. Whatever stops it, run it again. To change a key, run
it again too.

It adds:
- at Stripe a webhook endpoint for the account service, with the API version that the service speaks.
  One that an earlier run made is deleted at the end; until then both are believed
- the parameters /crawl-stripe/test-key and /crawl-stripe/test-webhook in the Parameter Store (in the
  live mode live-key and live-webhook; those of the test mode stay), as SecureString of the standard
  kind, which costs nothing. The agent's user (crawl-agent) may not read them: it may read /crawl/*
  only
- an inline policy `crawl-stripe` on `crawl-pass-account`: read these
Then it switches on: STRIPE_MODE in the settings of the account service. It sends the service a signed
message, and goes back to how it was if that is not understood. Last comes the parameter
/crawl/stripe-mode, from which create.py knows of it.

To try the keys, it makes at Stripe, in either mode, one customer "Setup check, to be deleted" with an
address that belongs to nobody (example.com is reserved for that) and one empty draft of an invoice
for it, and deletes both at once. A draft has no number, asks nobody for money and sends no mail.
Nothing is ever charged.

With --live everything that was booked, paid and credited before counts as a test from then on
(docs/specs/stripe.md, "Test data once it is live"). Once real money has come in there is no way back to
the test mode, only --off.

No key, account id or address is printed or stored in the repository.
"""

import argparse
import getpass
import hashlib
import hmac
import json
import os
import re
import signal
import subprocess
import sys
import tempfile
import time
import uuid
from pathlib import Path

REGION = "eu-central-1"
ACCOUNT, ACCOUNT_ROLE = "crawl-account", "crawl-pass-account"
POLICY = "crawl-stripe"
TEST, LIVE = "test", "live"
KEYS = {TEST: "/crawl-stripe/test-key", LIVE: "/crawl-stripe/live-key"}
WEBHOOKS = {TEST: "/crawl-stripe/test-webhook", LIVE: "/crawl-stripe/live-webhook"}
PARAMETER, OFF = "/crawl/stripe-mode", "off"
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
CONFIRMATIONS = {TEST: "switch on test mode", LIVE: "take real money"}
PROBE = "Setup check, to be deleted"
# Seconds between two looks; the tests do not wait.
POLL = float(os.environ.get("CRAWL_POLL", "5"))

profile = "default"
# Of this run: what Stripe is asked with, and what its answers have to be of.
mode = TEST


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
    if not is_key(key):
        raise Failed(f"not a key of the {mode} mode; nothing was sent")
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
    # Lists and deleted things do not say it; what is in a list does.
    for one in [answer, *(x for x in answer.get("data") or [] if isinstance(x, dict))]:
        if one.get("livemode") not in (None, mode == LIVE):
            raise Failed(f"Stripe answered from the {TEST if mode == LIVE else LIVE} mode")
    return answer


def is_key(key, of=None):
    return re.fullmatch(rf"(sk|rk)_{of or mode}_[A-Za-z0-9_]{{10,}}", key) is not None


def ask_key(prompt, kinds, otherwise=None):
    # Without a terminal, as in the tests, a line of the input.
    given = (getpass.getpass(prompt) if sys.stdin.isatty() else sys.stdin.readline()).strip()
    if not given and otherwise:
        return otherwise
    if mode == TEST and "_live_" in given:
        raise Failed("that is a key of the LIVE mode. This run is for the test mode only")
    if mode == LIVE and "_test_" in given:
        raise Failed("that is a key of the TEST mode. A run with --live takes live keys only")
    if not is_key(given) or not given.startswith(kinds):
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
        stripe(key, "GET", f"{path}?limit=1", what=what)


def try_account(secret):
    """Stripe lets nobody pay before it knows who you are."""
    if stripe(secret, "GET", "/v1/account", what="reading the account").get("charges_enabled") is not True:
        raise Failed("Stripe does not let this account take payments yet: finish its activation in "
                     "Stripe's dashboard first")


def try_writing(kept, secret):
    """The kept key makes a customer and a draft, which the other one must see; both go again. Harmless in
    the live mode too: a draft is not sent, asks for nothing, and takes no number."""
    # With an address, as every customer of the service has one: Stripe makes no invoice that is to be
    # sent for a customer without.
    customer = stripe(kept, "POST", "/v1/customers", {
        "name": PROBE, "email": "setup-check@example.com",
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
        try:
            stripe(kept, "DELETE", f"/v1/customers/{customer}", what="deleting a customer")
        except Failed:
            print(f'Left at Stripe: the customer "{PROBE}", perhaps with an empty draft. '
                  "Delete it in Stripe's dashboard.")
            raise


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


def wanted_policy(account, of):
    """With the live mode also what the test mode needs: if live is not understood, that goes on."""
    # The key that encrypts them is AWS's own for the Parameter Store: whoever may read a parameter
    # may use it, so nothing is needed for it here.
    modes = [TEST] if of == TEST else [TEST, LIVE]
    names = [kind[one] for kind in (KEYS, WEBHOOKS) for one in modes]
    return {"Version": "2012-10-17", "Statement": [{
        "Effect": "Allow", "Action": "ssm:GetParameters",
        "Resource": [f"arn:aws:ssm:{REGION}:{account}:parameter{name}" for name in names]}]}


def answer_of(url, body="{}", signature=None):
    headers = ["Content-Type: application/json"]
    if signature:
        headers.append(f"Stripe-Signature: {signature}")
    status, answer = curl(url, "POST", headers, body)
    return status, answer.get("error")


def check():
    """Every line stands alone, and nothing is changed."""
    def kept(names, of):
        value = parameter(names[of])
        if not value:
            return "not there"
        return "there" if names is WEBHOOKS or is_key(value, of) else f"there, but NOT of the {of} mode"

    def permission():
        account = aws("sts", "get-caller-identity")["Account"]
        found = role_policy()
        return ("there, for the live and the test mode" if found == wanted_policy(account, LIVE)
                else "there, for the test mode" if found == wanted_policy(account, TEST) else "missing")

    def switched():
        found = settings().get("STRIPE_MODE")
        return "live, REAL money" if found == LIVE else found or "no"

    def service():
        status, error = answer_of(webhook_url())
        return {
            (503, "stripe-off"): "knows of Stripe, switched off",
            (400, "bad-signature"): "listens to Stripe",
            (503, "no-key"): "switched on, but cannot read the keys",
        }.get((status, error), "does not know of Stripe yet: a release is needed first")

    for label, look in (
        *((f"{label}, {of} mode", lambda names=names, of=of: kept(names, of))
          for of in (TEST, LIVE) for label, names in (("key", KEYS), ("webhook secret", WEBHOOKS))),
        ("permission", permission), ("account service", service),
        ("remembered for create.py", lambda: parameter(PARAMETER) or "nothing yet"),
        ("switched on", switched),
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


def insist(step):
    """Tried a few times, because stopping here would leave things half done. What went wrong, if it did."""
    for tries in range(3):
        if tries:
            time.sleep(POLL)
        try:
            step()
            return None
        except Failed as error:
            trouble = error
    return trouble


def undisturbed():
    """From here on Ctrl-C does nothing, here and in the programs this starts: the end is near."""
    signal.signal(signal.SIGINT, signal.SIG_IGN)


NOW = {TEST: "PAYMENTS ARE IN TEST MODE NOW", LIVE: "PAYMENTS ARE LIVE NOW, with REAL MONEY"}
SIGN_IN = "Sign in to AWS again if the session has run out, then run this with"


def delete_endpoint(secret, endpoint):
    """Never a reason to stop, or to say less of what matters more."""
    try:
        stripe(secret, "DELETE", f"/v1/webhook_endpoints/{endpoint}", what="deleting a webhook endpoint")
        return ""
    except Failed as error:
        where = "live mode" if mode == LIVE else "test mode or sandbox"
        return (f"A webhook endpoint of the account service is left over at Stripe ({error}). The next run "
                f"deletes it, or you do: Stripe's dashboard, {where}, Developers, Webhooks.")


def give_up(files, url, secret, made, was, switched, trouble):
    """It is not understood, or something or somebody stopped it: back to how it was. What to say."""
    if isinstance(trouble, KeyboardInterrupt):
        reason = "you stopped it before the account service had understood a signed message"
    else:
        reason = str(trouble or "the account service did not understand a signed message")
    again = "this once more"
    if was == mode:
        still = "Payments are still LIVE, with REAL MONEY" if mode == LIVE else "The test mode is still on"
        return f"{reason}. {still}, and the old endpoint is still there; run --check, then {again}"
    refused = switched and not trouble and answer_of(url) == (503, "stripe-off")
    failed = insist(lambda: use(files, {"STRIPE_MODE": was}))
    if failed:
        now = NOW[mode] if switched else NOW[mode].replace("ARE", "MAY BE")
        go_on = "--live" if mode == LIVE else "neither --live nor --off"
        # The endpoint stays: without it a payment would not be heard of.
        return (f"{now}: switching back failed ({failed}).\nThe reason to switch back: {reason}.\n"
                f"{SIGN_IN} --off to stop payments, or with {go_on} to try again. --check says how it is. "
                "Until then do not run create.py")
    words = [f"{reason}. It is {'in the ' + was + ' mode' if was else 'switched off'} again;"]
    if refused:
        words.append("It may be a release that does not know this mode." if mode == LIVE else
                     "If real money has come in, the service refuses the test mode for good.")
    elif switched and mode == LIVE:
        words.append("It was live for a moment, so what was paid in the test mode may count for nothing "
                     "already (docs/specs/stripe.md);")
    words.append(f"run --check, then {again}")
    left = delete_endpoint(secret, made["id"]) if mode == LIVE else ""
    return " ".join(words) + (f"\n{left}" if left else "")


def understands(url, secret):
    """A message signed as Stripe signs, about nothing. New permissions take a moment to work."""
    body = js({"object": "event", "type": "crawl.setup", "livemode": mode == LIVE, "data": {"object": {}}})
    for _ in range(24):
        now = int(time.time())
        signed = hmac.new(secret.encode(), f"{now}.{body}".encode(), hashlib.sha256).hexdigest()
        if answer_of(url, body, f"t={now},v1={signed}")[0] == 200:
            return True
        time.sleep(POLL)
    return False


TEXTS = {
    TEST: """
- let the account service read them, and switch payments through Stripe on, in TEST mode:
  customers get Stripe's invoices, on which only made-up cards work, and you can no longer mark a
  booking as paid by hand. Do not do this while real customers are paying you""",
    LIVE: """
- let the account service read them, and switch payments through Stripe on, in LIVE mode.
From then on team leads get real invoices from Stripe and pay REAL MONEY with their cards.
Everything from before counts as a test, also what you marked as paid by hand:
- sessions that are booked stay booked and can be played, though nobody has really paid for them. The
  operator panel lists them: cancel there what is not to take place
- sessions that are confirmed and not paid wait for you again, and get a real invoice only once you
  confirm them
- credits can no longer be used, refunds that were due are struck, and the reports count money anew
Once real money has come in there is no way back to the test mode, only --off.
Have you gone through docs/go-live.md?""",
}
DONE = {
    TEST: """
Done. Payments go through Stripe, in TEST mode. Try it: request a paid session with an address of your
own, confirm it in the operator panel, and pay on the page from the mail with Stripe's test card
4242 4242 4242 4242, any later date and any three digits. The panel shows it as paid within seconds.""",
    LIVE: """
Done. Payments go through Stripe, in LIVE mode: this is REAL MONEY. Now:
1. operator panel: "Live: real money" stands beside "Payments through Stripe". Go through "From the test
   time" above the table
2. Stripe's dashboard, TEST mode or sandbox, Developers, Webhooks: delete the endpoint of the account
   service there. Its messages are refused from now on, and Stripe would mail you about that
3. one real payment and its refund with a card of your own: docs/go-live.md
To stop taking payments: this script with --off.""",
}


def on(files):
    account, url = preflight()
    was = settings().get("STRIPE_MODE")
    if mode == TEST and LIVE in (was, parameter(PARAMETER)):
        raise Failed("payments are LIVE, with real money. To stop them run this with --off; to change "
                     "their keys, with --live")
    where = "live mode" if mode == LIVE else "test mode or sandbox"
    print(f"Two keys of Stripe's {mode.upper()} mode are needed: Stripe's dashboard, {where}, "
          "Developers, API keys.")
    sk, rk = f"sk_{mode}_", f"rk_{mode}_"
    secret = ask_key(f"Secret key, {sk}... (used now, not kept): ", (sk,))
    if mode == LIVE:
        kept = ask_key(f"Restricted key to keep, {rk}...: ", (rk,))
        try_account(secret)
    else:
        kept = ask_key(f"Restricted key to keep, {rk}... (Enter: keep the first one): ", (rk, sk), secret)
    try_reading(kept)
    old = our_endpoints(secret, url)
    which = "restricted" if kept.startswith("rk_") else "secret"
    confirm(CONFIRMATIONS[mode], f"""Both keys work and are of the {mode} mode. This will now
- make one customer "{PROBE}" and one empty draft of an invoice at Stripe, and delete both at once
- make a webhook endpoint at Stripe{f' and delete {len(old)} from before' if old else ''}
- keep the {which} key and the webhook's secret in AWS, encrypted{TEXTS[mode]}""")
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
    earlier = (parameter(WEBHOOKS[mode]) or "").split(",")[0]
    secret_parameter(files, KEYS[mode], kept)
    secret_parameter(files, WEBHOOKS[mode], ",".join(filter(None, (signing, earlier))))
    print("keys stored")
    # What it may read already is not taken away before it has switched.
    if role_policy() not in (wanted_policy(account, mode), wanted_policy(account, LIVE)):
        aws("iam", "put-role-policy", "--role-name", ACCOUNT_ROLE, "--policy-name", POLICY,
            "--policy-document", js(wanted_policy(account, mode)))
    print("permission ready")
    understood = switched = False
    trouble = None
    try:
        use(files, {"STRIPE_MODE": mode})
        switched = True
        print("switched on; trying it (up to 2 minutes)", flush=True)
        # One that was on already may keep the old secret in memory for a minute; it looks again by itself.
        understood = understands(url, signing)
        undisturbed()
    except (Failed, KeyboardInterrupt) as error:
        trouble = error
    undisturbed()
    if not understood:
        raise Failed(give_up(files, url, secret, made, was, switched, trouble))
    failed = insist(lambda: remember(mode))
    if failed:
        go_on = "--live" if mode == LIVE else "neither --live nor --off"
        raise Failed(f"{NOW[mode]}, and the account service understands Stripe. But {PARAMETER} could not "
                     f"be written ({failed}), so create.py would undo it: do not run that yet.\n{SIGN_IN} "
                     f"{go_on} to finish it, or with --off to stop payments")
    for endpoint in old:
        left = delete_endpoint(secret, endpoint)
        if left:
            print(left)
    print(DONE[mode])


def off(files):
    now = settings().get("STRIPE_MODE")
    if now or parameter(PARAMETER) in (TEST, LIVE):
        live = LIVE in (now, parameter(PARAMETER))
        real = """
This was the LIVE mode. What was really paid stays paid, and real credits stay. Refunds that are due you
still have to send in Stripe's dashboard: write down now what the panel says under "Money to pay back",
because the service no longer hears that they were sent. With --live it goes on where it was."""
        confirm("switch off", """Payments go back to how they were: your own invoices, marked as paid by hand.
Invoices that are open at Stripe can still be paid there, and the service would not hear of it: look at
them first (operator panel) and void them in Stripe's dashboard. The keys stay in AWS.""" +
                (real if live else ""))
        undisturbed()
        # Both, whichever fails: the one is what counts now, the other what create.py goes by.
        unwritten, on_still = insist(lambda: remember(OFF)), insist(lambda: use(files, {"STRIPE_MODE": None}))
        if on_still:
            which = NOW[LIVE if live else TEST].replace(" NOW", " STILL")
            raise Failed(f"{which}: switching off failed ({on_still}).\n{SIGN_IN} --off")
        if unwritten:
            raise Failed(f"payments are off now, but {PARAMETER} could not be written ({unwritten}), so "
                         f"create.py would switch them on again: do not run that yet.\n{SIGN_IN} --off")
    print("Payments through Stripe are off.")


def main():
    global profile, mode
    options = argparse.ArgumentParser(description="See the top of this file.")
    options.add_argument("--profile", default="default")
    what = options.add_mutually_exclusive_group()
    what.add_argument("--check", action="store_true", help="look only, change nothing")
    what.add_argument("--live", action="store_true", help="REAL money; docs/go-live.md first")
    what.add_argument("--off", action="store_true", help="payments as before Stripe")
    args = options.parse_args()
    profile, mode = args.profile, LIVE if args.live else TEST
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
