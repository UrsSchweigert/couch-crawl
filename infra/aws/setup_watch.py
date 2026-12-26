#!/usr/bin/env python3
"""The backup of the account table, and the independent check on the account service (#128). Run by
the owner from an admin session, after the release that knows about it is live:

    python3 -I infra/aws/setup_watch.py --check       look only, change nothing
    python3 -I infra/aws/setup_watch.py               set it up; 20 to 60 minutes, mostly waiting
    python3 -I infra/aws/setup_watch.py --sample      Amazon mails you a sample of its alarm
    python3 -I infra/aws/setup_watch.py --rehearse    rehearse the backup once more
    python3 -I infra/aws/setup_watch.py --off         take the independent check away; the backup stays

It uses the profile `default`; `--profile <name>` takes another. Whatever stops it, run it again.

It adds:
- the backup: point-in-time recovery on the table `crawl-account`. It can then be looked at as it was
  at any second of the last 35 days
- the topic `crawl-alarms` (SNS), which mails the addresses in /crawl/operator-emails. Amazon asks each
  of them once to confirm: press "Confirm subscription" in that mail
- a filter on the log /crawl/account that counts the signs of life of the service's timer
- the alarm `crawl-account-silent`: 8 minutes without one, and it mails; and once more when they are back
Then it rehearses the backup, once: it restores the table into a second one,
`crawl-account-rehearsal`, compares the two and deletes the second one. The table itself is only read.

It GRANTS NOTHING to anybody: no user, role or policy is made or changed. Only this AWS account can
send to the topic.

Cost a month: 0.30 USD for the count, 0.10 USD for the alarm, under 0.01 USD for the backup; less or
nothing if the account's free allowance (10 of each) is not used up. A rehearsal: under 0.01 USD.

No address, account id or content of the table is printed or stored in the repository.
"""

import argparse
import base64
import gzip
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

REGION = "eu-central-1"
TABLE, COPY = "crawl-account", "crawl-account-rehearsal"
TOPIC, ALARM, FILTER = "crawl-alarms", "crawl-account-silent", "crawl-account-beat"
LOG = "/crawl/account"
SPACE, METRIC = "Crawl", "AccountBeat"
OPERATORS, REHEARSED = "/crawl/operator-emails", "/crawl/backup-rehearsed"
# As in services/account/src/watch.ts. A test compares them.
BEAT = "account: the timer has looked after everything"
# The timer comes every 5 minutes, and its line takes a minute or two to be counted.
MINUTES = 8
TEXT = """The account service of Wickwardens has shown no sign of life for 8 minutes: it is down, \
cannot read its table, or cannot send mail. Nobody wakes the game server for a booked session meanwhile.
What to do first:
1. Open the account page. If it does not work and a release went live just before, put the one before \
it live again (infra/aws/README.md, "Going back").
2. A session soon? Start the game server yourself: AWS console, EC2, Frankfurt, crawl-game.
3. If the page works, look at SES in the AWS console: is sending paused?
4. More: docs/operator-alerts.md, and the log group /crawl/account."""
TAG = {"Key": "Project", "Value": "crawl"}
# Seconds between two looks; the tests do not wait.
POLL = float(os.environ.get("CRAWL_POLL", "20"))
LOOKS = 270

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


def wait_for(look, what):
    for _ in range(LOOKS):
        found = look()
        if found:
            return found
        time.sleep(POLL)
    raise Failed(f"{what} takes too long; run this again later")


# --- looking ---

def topic_arn():
    account = aws("sts", "get-caller-identity")["Account"]
    return f"arn:aws:sns:{REGION}:{account}:{TOPIC}"


def topic():
    return aws("sns", "get-topic-attributes", "--topic-arn", topic_arn(), missing=["NotFound"])


def operators():
    found = aws("ssm", "get-parameter", "--name", OPERATORS, "--with-decryption",
                missing=["ParameterNotFound"])
    addresses = [a.strip() for a in found["Parameter"]["Value"].split(",")] if found else []
    if not any(addresses):
        raise Failed(f"no address in {OPERATORS}: run create.py --account first")
    return [a for a in addresses if a]


def subscriptions():
    """Address and whether it is confirmed."""
    found = aws("sns", "list-subscriptions-by-topic", "--topic-arn", topic_arn())["Subscriptions"]
    return {s["Endpoint"].lower(): s["SubscriptionArn"].startswith("arn:") for s in found
            if s["Protocol"] == "email"}


def confirmed():
    there = subscriptions()
    wanted = operators()
    return sum(there.get(a.lower(), False) for a in wanted), len(wanted)


def backup():
    found = aws("dynamodb", "describe-continuous-backups", "--table-name", TABLE)
    about = found["ContinuousBackupsDescription"].get("PointInTimeRecoveryDescription", {})
    return about if about.get("PointInTimeRecoveryStatus") == "ENABLED" else None


def filters():
    found = aws("logs", "describe-metric-filters", "--log-group-name", LOG,
                "--filter-name-prefix", FILTER)["metricFilters"]
    return next((f for f in found if f["filterName"] == FILTER), None)


def alarm():
    found = aws("cloudwatch", "describe-alarms", "--alarm-names", ALARM)["MetricAlarms"]
    return found[0] if found else None


def beats():
    """Whether the live service shows signs of life: only since the release of #128."""
    start = str(int((time.time() - 15 * 60) * 1000))
    found = aws("logs", "filter-log-events", "--log-group-name", LOG, "--start-time", start,
                "--filter-pattern", f'"{BEAT}"')
    return bool(found.get("events"))


def rehearsed():
    found = aws("ssm", "get-parameter", "--name", REHEARSED, missing=["ParameterNotFound"])
    return found and found["Parameter"]["Value"]


def check():
    """Every line stands alone, and nothing is changed."""
    def addresses():
        if topic() is None:
            return "no topic yet"
        yes, of = confirmed()
        return f"{yes} of {of} confirmed" + ("" if yes == of else ': press the link in the mail '
                                             '"AWS Notification - Subscription Confirmation"')

    for label, look in (
        ("backup of the account table", lambda: "on" if backup() else "off"),
        ("backup rehearsed", lambda: rehearsed() or "not yet"),
        ("second table of a rehearsal", lambda: "none" if copy() is None else
         f"{COPY} IS THERE, with customer data: run this without an option, it deletes it"),
        ("the account service shows signs of life",
         lambda: "yes" if beats() else "no: a release is needed first, or the service is down"),
        ("they are counted", lambda: "yes" if filters() else "no"),
        ("alarm", lambda: (alarm() or {}).get("StateValue", "not there")),
        ("addresses for the alarm", addresses),
    ):
        try:
            print(f"{label}: {look()}")
        except Failed as error:
            print(f"{label}: cannot tell ({'no permission' if 'AccessDenied' in str(error) else error})")


# --- changing ---

def preflight():
    if aws("sts", "get-caller-identity")["Arn"].endswith(":user/crawl-agent"):
        raise Failed("this needs an admin session, not crawl-agent")
    if aws("dynamodb", "describe-table", "--table-name", TABLE, missing=["ResourceNotFound"]) is None:
        raise Failed(f"no table {TABLE}: run create.py --account first")


def switch_backup_on():
    if backup():
        return print("backup: was on already")
    aws("dynamodb", "update-continuous-backups", "--table-name", TABLE,
        "--point-in-time-recovery-specification", "PointInTimeRecoveryEnabled=true")
    wait_for(backup, "the backup")
    print("backup: switched on, for the last 35 days from now on")


def subscribe(files):
    if topic() is None:
        aws("sns", "create-topic", "--name", TOPIC, "--tags", js([TAG]))
        print(f"topic {TOPIC}: made")
    there = subscriptions()
    for address in operators():
        # A question that nobody has answered is asked again: Amazon's link ends after two days.
        if there.get(address.lower()):
            continue
        # In a file: an address on the command line would be in the process list.
        path = Path(files) / "subscribe.json"
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as out:
            out.write(js({"TopicArn": topic_arn(), "Protocol": "email", "Endpoint": address}))
        aws("sns", "subscribe", "--cli-input-json", f"file://{path}")
        path.unlink()
    yes, of = confirmed()
    if yes < of:
        print('NOW: open the mail "AWS Notification - Subscription Confirmation" and press "Confirm '
              'subscription". Until then the alarm reaches nobody.', flush=True)


def set_alarm():
    aws("logs", "put-metric-filter", "--log-group-name", LOG, "--filter-name", FILTER,
        "--filter-pattern", f'"{BEAT}"', "--metric-transformations",
        js([{"metricName": METRIC, "metricNamespace": SPACE, "metricValue": "1"}]))
    if not alarm():
        # Else the alarm would go off at once, for want of a past. The metric's name does not tell:
        # it stays for two weeks after --off. So a count from after the filter was made.
        def clock(seconds):
            return time.strftime("%Y-%m-%dT%H:%M:00Z", time.gmtime(seconds))
        since = time.time() + 60

        def counted():
            points = aws("cloudwatch", "get-metric-statistics", "--namespace", SPACE,
                         "--metric-name", METRIC, "--start-time", clock(since),
                         "--end-time", clock(max(time.time(), since) + 120),
                         "--period", "60", "--statistics", "Sum")["Datapoints"]
            return any(point["Sum"] > 0 for point in points)
        print("waiting for the first sign of life to be counted, up to 20 minutes", flush=True)
        wait_for(counted, "the count")
    arn = topic_arn()
    beat = {"Namespace": SPACE, "MetricName": METRIC}
    aws("cloudwatch", "put-metric-alarm", "--alarm-name", ALARM, "--alarm-description", TEXT,
        "--metrics", js([
            {"Id": "beat", "ReturnData": False,
             "MetricStat": {"Metric": beat, "Period": 60, "Stat": "Sum"}},
            {"Id": "beats", "Expression": "FILL(beat, 0)", "Label": "signs of life", "ReturnData": True},
        ]),
        "--comparison-operator", "LessThanThreshold", "--threshold", "1",
        "--evaluation-periods", str(MINUTES), "--datapoints-to-alarm", str(MINUTES),
        "--treat-missing-data", "breaching",
        "--alarm-actions", arn, "--ok-actions", arn, "--tags", js([TAG]))
    print(f"alarm {ALARM}: ready")


def items(table):
    """What is in a table, by key: read into memory here and nowhere else."""
    found = aws("dynamodb", "scan", "--table-name", table)["Items"]
    return {i["pk"]["S"]: i for i in found}


def state_of(item):
    return json.loads(gzip.decompress(base64.b64decode(item["data"]["B"])))


def copy():
    return aws("dynamodb", "describe-table", "--table-name", COPY, missing=["ResourceNotFound"])


def drop_copy():
    """Only what was restored from our own table."""
    found = copy()
    if found is None:
        return
    source = found["Table"].get("RestoreSummary", {}).get("SourceTableArn", "")
    if not source.endswith(f":table/{TABLE}"):
        raise Failed(f"the table {COPY} is not a copy of ours; nobody touched it")
    wait_for(copy_ready, "the second table")
    aws("dynamodb", "delete-table", "--table-name", COPY)
    wait_for(lambda: copy() is None, "deleting the second table")
    print("the second table is deleted")


def copy_ready():
    return aws("dynamodb", "describe-table", "--table-name", COPY)["Table"]["TableStatus"] == "ACTIVE"


def compare():
    old, live = items(COPY), items(TABLE)
    if "state" not in old:
        raise Failed("the copy has no bookings in it: the backup is NOT good")
    state = state_of(old["state"])
    if not all(isinstance(state.get(k), list) for k in ("accounts", "bookings", "invoices")):
        raise Failed("the bookings in the copy cannot be read: the backup is NOT good")
    # Invoices are written once and never changed; the others are, all the time.
    for key, item in old.items():
        if key.startswith("invoice:") and item != live.get(key):
            raise Failed("an invoice in the copy is not as in the table: the backup is NOT good")
    print(f"the copy is good: accounts, bookings and the list of invoices can be read, and "
          f"{sum(k.startswith('invoice:') for k in old)} invoice documents are the same")


def rehearse():
    # A backup that has just been switched on has nothing to give for a few minutes.
    wait_for(lambda: (backup() or {}).get("LatestRestorableDateTime"), "the first backup")
    print("rehearsal: restoring into a second table, 10 to 40 minutes", flush=True)
    aws("dynamodb", "restore-table-to-point-in-time", "--source-table-name", TABLE,
        "--target-table-name", COPY, "--use-latest-restorable-time")
    try:
        wait_for(copy_ready, "the restore")
        compare()
    finally:
        drop_copy()
    aws("ssm", "put-parameter", "--name", REHEARSED, "--value", time.strftime("%Y-%m-%d"),
        "--type", "String", "--overwrite")


def sample():
    preflight()
    if topic() is None:
        raise Failed("there is no topic yet: run this without --sample first")
    yes, of = confirmed()
    aws("sns", "publish", "--topic-arn", topic_arn(), "--subject", "Wickwardens, sample of the alarm",
        "--message", "This is a sample: nothing is wrong. A real one is called ALARM: "
        f'"{ALARM}" and says what to do first.')
    print(f"a sample is on its way to {yes} of {of} addresses")


def on(files, again):
    preflight()
    # One that was killed on the way may have left customer data behind.
    drop_copy()
    switch_backup_on()
    subscribe(files)
    released = beats()
    if released:
        set_alarm()
    if again or not rehearsed():
        rehearse()
    else:
        print(f"the backup was rehearsed on {rehearsed()}; --rehearse does it again")
    if not released:
        raise Failed("the backup is done, but the alarm is NOT there: the live account service shows no "
                     "signs of life. Make a release, wait 10 minutes and run this again")
    yes, of = confirmed()
    print(f"\nDone. {yes} of {of} addresses are confirmed." +
          (" Now try it: --sample" if yes == of else
           " Press the link in Amazon's mail, then try it: --sample"))


def off():
    preflight()
    drop_copy()
    aws("cloudwatch", "delete-alarms", "--alarm-names", ALARM,
        missing=["ResourceNotFound"])
    aws("logs", "delete-metric-filter", "--log-group-name", LOG, "--filter-name", FILTER,
        missing=["ResourceNotFound"])
    aws("sns", "delete-topic", "--topic-arn", topic_arn())
    print("The independent check is gone: alarm, count and topic. The backup stays on.")


def main():
    global profile
    options = argparse.ArgumentParser(description="See the top of this file.")
    options.add_argument("--profile", default="default")
    what = options.add_mutually_exclusive_group()
    for name in ("check", "sample", "rehearse", "off"):
        what.add_argument(f"--{name}", action="store_true")
    args = options.parse_args()
    profile = args.profile
    if args.check:
        return check()
    if args.sample:
        return sample()
    if args.off:
        return off()
    with tempfile.TemporaryDirectory() as files:
        on(files, args.rehearse)


if __name__ == "__main__":
    try:
        main()
    except Failed as error:
        sys.exit(f"stopped: {error}")
    except KeyboardInterrupt:
        sys.exit("\nstopped")
