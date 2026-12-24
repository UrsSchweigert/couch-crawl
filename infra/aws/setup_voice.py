#!/usr/bin/env python3
"""Puts voice chat live on the game server's machine (#97). Run from an admin session, only by the
owner or on the owner's instruction, after the release that knows voice chat, and after
setup_domain.py:

    python3 -I infra/aws/setup_voice.py --check     look only, change nothing
    python3 -I infra/aws/setup_voice.py             set it up and try it
    python3 -I infra/aws/setup_voice.py --restart   the same; a server that is running is started
                                                    again for it, unless somebody plays or has done
                                                    something in the last 5 minutes
    python3 -I infra/aws/setup_voice.py --off       no voice chat from the server's next start

It uses the profile `default`; `--profile <name>` takes another. It takes 3 to 15 minutes. Whatever
stops it, run it again.

The media server (LiveKit) runs beside the game on the same machine and is started and stopped with
it: no new machine, address or load balancer, so no new fixed cost. This adds only:
- two open ports of the security group `crawl-game`: 7882/udp and 7881/tcp, the direct way for the
  sound. The way for company networks uses port 443, which is open already
- the DNS name voice.wickwardens.com, an alias of game.wickwardens.com, which the server keeps
- `settings/voice.env` in the deploy bucket, which switches voice on at the server's next start
What the server then does: infra/aws/server/voice.sh. It makes the keys of the media server itself,
new at every start; they never leave the machine, and this script never sees them.

Then it starts the game server if it is off (it stops by itself) and tries it. If the game does not
answer with voice, or voice does not, it is switched off again.
No server is ever replaced, and none is started again without --restart.
"""

import argparse
import json
import os
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path

REGION = "eu-central-1"
SITE = "wickwardens.com"
ZONE = f"{SITE}."
GAME = f"game.{SITE}"
VOICE = f"voice.{SITE}"
DEPLOY_BUCKET = "crawl-deploy-couchcrawl"
SETTING, WANTED = "settings/voice.env", f"VOICE_SITE={SITE}\n"
DOMAIN_FILE = "secrets/domain.env"
PROGRAM, KNOWS = "server.tar.gz", "voice.sh"
INSTANCE = "crawl-game"
# A server that was asked for something more recently is not started again.
QUIET_SECONDS = 300
STOPPING = "the game server is just stopping; run again in a few minutes"
PORTS = (("udp", 7882), ("tcp", 7881))
TAG = {"Key": "Project", "Value": "crawl"}
# Seconds between two looks; the tests do not wait.
POLL = float(os.environ.get("CRAWL_POLL", "15"))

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


def curl(url, *options):
    """Exit code and output."""
    run = subprocess.run(["curl", "-sS", "-m", "8", *options, url], capture_output=True, text=True)
    return run.returncode, run.stdout


# --- looking ---

def zone_id():
    zones = aws("route53", "list-hosted-zones-by-name", "--dns-name", ZONE)["HostedZones"]
    found = [z["Id"].split("/")[-1] for z in zones
             if z["Name"] == ZONE and not z["Config"]["PrivateZone"]]
    if len(found) != 1:
        raise Failed(f"{len(found)} public zones {ZONE} in this account, one is needed")
    return found[0]


def dns_there(zone):
    """Whether the name exists as wanted. One that says something else ends the run."""
    sets = aws("route53", "list-resource-record-sets", "--hosted-zone-id", zone,
               "--start-record-name", f"{VOICE}.", "--max-items", "1")["ResourceRecordSets"]
    if not sets or sets[0]["Name"].rstrip(".") != VOICE:
        return False
    values = [r["Value"].rstrip(".") for r in sets[0].get("ResourceRecords", [])]
    if sets[0]["Type"] != "CNAME" or values != [GAME]:
        raise Failed(f"{VOICE} exists and says something else; nobody changed it")
    return True


def group():
    found = aws("ec2", "describe-security-groups", "--filters",
                f"Name=group-name,Values={INSTANCE}", "Name=tag:Project,Values=crawl")["SecurityGroups"]
    if len(found) != 1:
        raise Failed(f"{len(found)} security groups {INSTANCE} of this project, one is needed")
    return found[0]


def is_open(security_group, protocol, port):
    return any(p["IpProtocol"] == protocol and p.get("FromPort") == p.get("ToPort") == port
               and any(r["CidrIp"] == "0.0.0.0/0" for r in p.get("IpRanges", []))
               for p in security_group.get("IpPermissions", []))


def stored(key, folder):
    path = Path(folder) / "stored"
    found = aws("s3api", "get-object", "--bucket", DEPLOY_BUCKET, "--key", key, str(path),
                missing=["NoSuchKey"])
    return path if found is not None else None


def is_on(folder):
    """Whatever the file says: only --off, or an empty one, is surely off."""
    return stored(SETTING, folder) is not None


def release_knows(folder):
    path = stored(PROGRAM, folder)
    if not path:
        return False
    with tarfile.open(path) as program:
        return any(name.split("/")[-1] == KNOWS for name in program.getnames())


def has_domain(folder):
    path = stored(DOMAIN_FILE, folder)
    return path is not None and f"NEW_SITE={SITE}" in path.read_text().splitlines()


def server():
    found = aws("ec2", "describe-instances", "--filters", f"Name=tag:Name,Values={INSTANCE}",
                "Name=tag:Project,Values=crawl",
                "Name=instance-state-name,Values=pending,running,stopping,stopped")
    machines = [i for r in found["Reservations"] for i in r["Instances"]]
    if not machines:
        raise Failed("there is no game server: run create.py first")
    return machines[0]


def asked(path):
    try:
        said = json.loads(curl(f"https://{GAME}/{path}", "-f")[1])
        return said if isinstance(said, dict) else None
    except ValueError:
        return None


def players():
    """None if the game server does not answer."""
    return (asked("health") or {}).get("players")


def offers_voice():
    return (asked("voice") or {}).get("voice") is True


def faults():
    """What does not answer from here, of what can be tried without a browser."""
    found = []
    # LiveKit itself says who may come in; the game server would say 404.
    if curl(f"https://{GAME}/rtc/validate", "-o", os.devnull, "-w", "%{http_code}")[1] != "401":
        found.append("the media server does not answer")
    # The relay speaks no HTTP: a good certificate and then no page is right, a page would be Caddy's.
    code, said = curl(f"https://{VOICE}/", "-o", os.devnull, "-w", "%{http_code} %{time_appconnect}")
    page, _, encrypted = said.partition(" ")
    if code in (35, 51, 60) or page != "000" or not float(encrypted or 0):
        found.append("the relay on port 443 does not answer with its certificate")
    return found


def direct_way():
    """7881/tcp. The network this runs in may block it, so it is told and never counted as a fault."""
    return float(curl(f"http://{GAME}:7881/", "-o", os.devnull, "-w", "%{time_connect}")[1] or 0) > 0


def check(folder):
    """Every line stands alone, and nothing is changed."""
    def ports():
        found = group()
        return ", ".join(f"{port}/{protocol} {'open' if is_open(found, protocol, port) else 'closed'}"
                         for protocol, port in PORTS)

    def playing():
        found = players()
        return "no answer (normal while it is off)" if found is None else str(found)

    def tried():
        if not offers_voice():
            return "not offered now (normal while the server is off)"
        way = "" if direct_way() else ", but port 7881 cannot be reached from this network"
        return "; ".join(faults()) or f"answers, relay on port 443 included{way}"

    for label, look in (
        ("game server at wickwardens.com (setup_domain.py)", lambda: "yes" if has_domain(folder) else "NO, run that first"),
        ("released server program knows voice", lambda: "yes" if release_knows(folder) else "NO, publish the release first"),
        ("ports", ports),
        ("DNS name", lambda: "there" if dns_there(zone_id()) else "not there"),
        ("game server", lambda: server()["State"]["Name"]),
        ("players in the game", playing),
        ("voice now", tried),
        ("switched on", lambda: "yes" if is_on(folder) else "no"),
    ):
        try:
            print(f"{label}: {look()}")
        except Failed as error:
            print(f"{label}: cannot tell ({'no permission' if 'AccessDenied' in str(error) else error})")


# --- changing ---

def wait_for(what, look, minutes):
    """Looks until `look` gives something. The time is counted in looks, about."""
    print(f"waiting for {what} (up to {minutes} minutes)", flush=True)
    for _ in range(int(minutes * 60 / 15)):
        found = look()
        if found:
            return found
        time.sleep(POLL)
    return None


def preflight(folder):
    """Everything that could stop the run, before anything is changed."""
    if aws("sts", "get-caller-identity")["Arn"].endswith(":user/crawl-agent"):
        raise Failed("this needs an admin session, not crawl-agent")
    if not has_domain(folder):
        raise Failed("the game server has no name at wickwardens.com yet: run setup_domain.py first")
    if not release_knows(folder):
        raise Failed("the released server program does not know voice chat yet: publish the release, "
                     "wait until it is deployed, then run this again")
    if server()["State"]["Name"] == "stopping":
        raise Failed(STOPPING)
    zone = zone_id()
    return zone, dns_there(zone), group()


def switch_on(folder, zone, named, security_group):
    for protocol, port in PORTS:
        if not is_open(security_group, protocol, port):
            aws("ec2", "authorize-security-group-ingress", "--group-id", security_group["GroupId"],
                "--protocol", protocol, "--port", str(port), "--cidr", "0.0.0.0/0")
    if not named:
        # CREATE, not UPSERT: Route 53 itself then refuses to change a record that exists.
        aws("route53", "change-resource-record-sets", "--hosted-zone-id", zone, "--change-batch",
            js({"Changes": [{"Action": "CREATE", "ResourceRecordSet": {
                "Name": f"{VOICE}.", "Type": "CNAME", "TTL": 60,
                "ResourceRecords": [{"Value": GAME}]}}]}))
    path = stored(SETTING, folder)
    if path is None or path.read_text() != WANTED:
        body = Path(folder) / "voice.env"
        body.write_text(WANTED)
        aws("s3api", "put-object", "--bucket", DEPLOY_BUCKET, "--key", SETTING, "--body", str(body))
    print("ports, DNS name and setting ready")


def forget():
    aws("s3api", "delete-object", "--bucket", DEPLOY_BUCKET, "--key", SETTING)


def start(restart):
    """Has the server start with voice. False: it is running and stays as it is."""
    machine = server()
    state = machine["State"]["Name"]
    if state == "stopped":
        aws("ec2", "start-instances", "--instance-ids", machine["InstanceId"])
        print("started the game server, to try it; it stops by itself")
        return True
    if state == "pending" or offers_voice():
        return True
    found = players()
    if state == "stopping":
        raise Failed(f"{STOPPING}. Voice comes with its next start")
    if found is None:
        # Perhaps it has only just started.
        found = wait_for("the game server", lambda: str(players() or 0) if asked("health") else None, 5)
        if found is None:
            raise Failed("the game server runs and does not answer: not touching it. Its log group "
                         "is /crawl/game. Voice comes with its next start")
        if offers_voice():
            return True
    count = int(found)
    if count:
        print(f"""
{count} PLAYERS ARE IN THE GAME. The server is left alone: starting it again would throw them out.
Voice comes with its next start by itself (it stops 30 minutes after the last player has left).""")
        return False
    if not restart:
        print("""
The game server is running, and nobody plays. It is left alone: voice comes with its next start by
itself (it stops after 30 minutes without players). To start it again now: --restart. That ends every
session on it: one that is open and has nobody in it, and a lobby in which people have been waiting for
hours, whom the server no longer counts as players.""")
        return False
    idle = (asked("health") or {}).get("idleSeconds")
    if idle is None or idle < QUIET_SECONDS:
        print("""
SOMEBODY HAS USED THE GAME SERVER IN THE LAST 5 MINUTES: joined, left, or opened a session that a team
may be about to join. It is left alone. Voice comes with its next start by itself, or run this again
in a few minutes.""")
        return False
    print("nobody is in the game: starting the server again now", flush=True)
    aws("ec2", "reboot-instances", "--instance-ids", machine["InstanceId"])
    return True


def try_it():
    if not wait_for(f"https://{GAME}/ with voice", offers_voice, 12):
        if players():
            raise Failed("the game works, and somebody came in before voice was ready. Voice stays "
                         "switched on and comes with the server's next start; run this again then")
        forget()
        if players() is None:
            raise Failed("the game server does not answer. Voice is switched off again; the log group "
                         "/crawl/game says why. The server stops by itself after 30 minutes, and its "
                         "next start is without voice")
        raise Failed("the game works, but without voice. Voice is switched off again; the log group "
                     "/crawl/game says why (lines with VOICE)")
    # Its certificate may take a while at the first start.
    if not wait_for("the media server and its relay", lambda: not faults(), 8):
        said = "; ".join(faults()) or "it answers only now and then"
        forget()
        raise Failed(f"{said}. The game works. Voice is switched off again from the server's next "
                     "start; the log group /crawl/game says why")
    print("the game, the media server and the relay on port 443 answer")
    if not direct_way():
        print("Port 7881 cannot be reached from this network. That is normal in an office; at home it "
              "would mean\nthat the direct way for the sound is closed.")


def off():
    forget()
    if server()["State"]["Name"] != "stopped":
        print("Voice is off from the game server's next start; until then it stays as it is, so that "
              "nobody\nis cut off. The two ports stay open until you run this again while the server "
              "is off.")
        return
    found = group()
    for protocol, port in PORTS:
        if is_open(found, protocol, port):
            aws("ec2", "revoke-security-group-ingress", "--group-id", found["GroupId"],
                "--protocol", protocol, "--port", str(port), "--cidr", "0.0.0.0/0")
    print("Voice is off, and its two ports are closed. The DNS name stays; it leads nowhere else than "
          "the game's.")


def main():
    global profile
    options = argparse.ArgumentParser(description="See the top of this file.")
    options.add_argument("--profile", default="default")
    what = options.add_mutually_exclusive_group()
    what.add_argument("--check", action="store_true", help="look only, change nothing")
    what.add_argument("--off", action="store_true", help="no voice chat from the next start")
    what.add_argument("--restart", action="store_true",
                      help="start a running server again, if nobody plays")
    args = options.parse_args()
    profile = args.profile
    with tempfile.TemporaryDirectory() as folder:
        if args.check:
            return check(folder)
        if args.off:
            return off()
        zone, named, security_group = preflight(folder)
        switch_on(folder, zone, named, security_group)
        if not start(args.restart):
            print("Run it with --check after that: \"voice now\" has to say \"answers\".")
            return
        try_it()
    print(f"""
Done. Voice chat is on. What nobody can try from here:
  two people with real microphones, once without headsets
  a company network: open https://{SITE}/ there and talk""")


if __name__ == "__main__":
    try:
        main()
    except Failed as error:
        sys.exit(str(error))
