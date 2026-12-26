#!/usr/bin/env python3
"""Measures what the game server's kind of machine carries (#120), on a machine of its own: rents a
second t4g.small in the credit mode "standard", plays sessions of bots against it from here, prints
the figures and ends it. It costs money (ops/SPEND.md), about 0.25 USD for a full run. The live
server, its data and its settings are not touched.

    python3 infra/aws/capacity.py [--minutes 120] [--more] [--unlimited]
    python3 infra/aws/capacity.py --clean      ends what an interrupted run has left

--minutes: how long one session of ten bots is played. --more: afterwards also two and three
sessions at once, five minutes each. --unlimited: the machine may use more than its share, for
which AWS bills by the processor-hour; without it the credit mode is that of the game server.

The machine runs the same game server program behind the same Caddy, with the same service files,
but without accounts, mail, voice and the CloudWatch agent. It has no role and no key of AWS; its
bundle comes by a link that is good for half an hour, with a certificate made for this run only. Its
security group lets in this computer's address alone, on port 443, and nobody once the run is over.
It ends itself at a time set at its start, whatever happens here.

The workflow "Capacity test on AWS" runs this with the role of setup_capacity.py. Elsewhere it uses
the profile crawl-agent, which may do all of it already.
"""

import argparse
import hashlib
import json
import os
import re
import signal
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request

PROFILE = "crawl-agent"
REGION = "eu-central-1"
BUCKET = "crawl-deploy-couchcrawl"
NAME = "crawl-capacity"
# As create.py makes the game server.
TYPE = "t4g.small"
AMI = "resolve:ssm:/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
# In the certificate only; no such name exists.
HOST = "capacity.test"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SERVER = os.path.join(ROOT, "infra", "aws", "server")
ON_GITHUB = os.environ.get("GITHUB_ACTIONS") == "true"
BOOT_MINUTES = 15
MAX_MINUTES = 120
BANNER = ("import { createRequire } from 'node:module'; "
          "const require = createRequire(import.meta.url);")

# Runs on the machine as root. The first line is what ends it, whatever comes after. Lines that begin
# with "capacity:" go to its console, from where a failed start is told; nothing secret is in them.
BOOT = """#!/bin/bash
shutdown -h +{lifetime}
say() {{ echo "capacity: $*" > /dev/console; }}
trap 'say "failed in line $LINENO"' ERR
set -eE
mkdir -p /opt/crawl/current /etc/crawl /etc/caddy /var/log/crawl
curl -fsS --retry 10 --retry-all-errors -o /opt/crawl/in.tgz '{link}'
tar -xzf /opt/crawl/in.tgz -C /opt/crawl/current
say "bundle here"
dnf install -y -q nodejs22
say "node here"
cd /opt/crawl/current
useradd --system --no-create-home --shell /sbin/nologin crawl
useradd --system --create-home --home-dir /var/lib/caddy --shell /sbin/nologin caddy
install -m 755 caddy /usr/local/bin/caddy
install -m 644 Caddyfile cert.pem /etc/caddy/
install -m 600 -o caddy key.pem /etc/caddy/key.pem
install -m 644 crawl-game.service caddy.service /etc/systemd/system/
echo ENEMIES=100 > /etc/crawl/server.env
systemctl daemon-reload
systemctl start crawl-game caddy
say "started"
"""

CADDYFILE = """{{
	admin off
}}
{host} {{
	tls /etc/caddy/cert.pem /etc/caddy/key.pem
	handle /capacity* {{
		reverse_proxy 127.0.0.1:8790
	}}
	handle {{
		reverse_proxy 127.0.0.1:8787
	}}
}}
"""


def aws(*args, check=True):
    # On GitHub the credentials are those of the job.
    profile = [] if ON_GITHUB else ["--profile", PROFILE]
    run = subprocess.run(["aws", *args, *profile, "--region", REGION, "--output", "json"],
                         capture_output=True, text=True)
    if run.returncode:
        if check:
            sys.exit(f"aws {' '.join(args[:2])} failed: {run.stderr.strip()[:600]}")
        return None
    return json.loads(run.stdout) if run.stdout.strip().startswith(("{", "[")) else run.stdout


def mask(value):
    """Keeps it out of the public log."""
    if ON_GITHUB:
        print(f"::add-mask::{value}", flush=True)
    return value


def tagged(kind):
    return f"ResourceType={kind},Tags=[{{Key=Project,Value=crawl}},{{Key=Name,Value={NAME}}}]"


def machines():
    found = aws("ec2", "describe-instances", "--filters", f"Name=tag:Name,Values={NAME}",
                "Name=tag:Project,Values=crawl", "Name=instance-state-name,Values=pending,running")
    return [i["InstanceId"] for r in found["Reservations"] for i in r["Instances"]]


def security_group():
    found = aws("ec2", "describe-security-groups", "--filters", f"Name=group-name,Values={NAME}",
                "Name=tag:Project,Values=crawl")["SecurityGroups"]
    return found[0] if found else None


def shut(group):
    """Takes every way in out of the group."""
    if group and group["IpPermissions"]:
        aws("ec2", "revoke-security-group-ingress", "--group-id", group["GroupId"],
            "--ip-permissions", json.dumps(group["IpPermissions"]))


def clean():
    """Tries everything, whatever fails, and says whether all of it worked."""
    done = True
    for step in (end_machines, lambda: shut(security_group())):
        try:
            step()
        except SystemExit as problem:
            done = False
            print(problem, file=sys.stderr)
    # The bundle; a link to it is good for half an hour at most.
    if aws("s3", "rm", f"s3://{BUCKET}/capacity/in.tgz", check=False) is None:
        done = False
        print("the bundle could not be deleted", file=sys.stderr)
    return done


def end_machines():
    left = [mask(name) for name in machines()]
    if left:
        aws("ec2", "terminate-instances", "--instance-ids", *left)
        print("machine ended", flush=True)


def fetch_caddy(folder):
    """The version the game server uses, read from its setup.sh, with the same check."""
    setup = open(os.path.join(SERVER, "setup.sh")).read()
    version = re.search(r"^caddy_version=([\d.]+)$", setup, re.M)[1]
    digest = re.search(r"^caddy_sha256=(\w{64})$", setup, re.M)[1]
    packed = os.path.join(folder, "caddy.tar.gz")
    subprocess.run(["curl", "-fsSL", "--retry", "5", "-o", packed,
                    f"https://github.com/caddyserver/caddy/releases/download/v{version}/"
                    f"caddy_{version}_linux_arm64.tar.gz"], check=True)
    if hashlib.sha256(open(packed, "rb").read()).hexdigest() != digest:
        sys.exit("caddy is not the one that setup.sh names")
    with tarfile.open(packed) as tar, open(os.path.join(folder, "caddy"), "wb") as out:
        out.write(tar.extractfile("caddy").read())
    os.remove(packed)


def bundle(folder):
    """Everything the machine needs, but node. Returns the certificate's file."""
    subprocess.run([
        os.path.join(ROOT, "node_modules", ".bin", "esbuild"), "tools/playtest/capacityServer.ts",
        # As publish.sh bundles the game server.
        "--bundle", "--platform=node", "--format=esm", "--target=node22", "--log-level=warning",
        "--external:bufferutil", "--external:utf-8-validate", f"--banner:js={BANNER}",
        f"--outfile={os.path.join(folder, 'server.mjs')}"], cwd=ROOT, check=True)
    for name in ("crawl-game.service", "caddy.service"):
        with open(os.path.join(SERVER, name)) as source, open(os.path.join(folder, name), "w") as out:
            out.write(source.read())
    with open(os.path.join(folder, "Caddyfile"), "w") as out:
        out.write(CADDYFILE.format(host=HOST))
    certificate = os.path.join(folder, "cert.pem")
    # Of the kind that Let's Encrypt gives Caddy; for this run only.
    subprocess.run(["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256",
                    "-nodes", "-days", "2", "-subj", f"/CN={HOST}", "-addext", f"subjectAltName=DNS:{HOST}",
                    "-keyout", os.path.join(folder, "key.pem"), "-out", certificate],
                   check=True, capture_output=True)
    return certificate


def own_address():
    with urllib.request.urlopen("https://checkip.amazonaws.com", timeout=20) as answer:
        address = answer.read().decode().strip()
    if not re.fullmatch(r"\d{1,3}(\.\d{1,3}){3}", address):
        sys.exit("this computer's address could not be found out")
    return mask(address)


def start(link, lifetime, group, folder, unlimited):
    script = os.path.join(folder, "boot.sh")
    with open(script, "w") as out:
        out.write(BOOT.format(lifetime=lifetime, link=link))
    subnet = aws("ec2", "describe-subnets", "--filters", "Name=tag:Name,Values=crawl-public",
                 "Name=tag:Project,Values=crawl")["Subnets"][0]["SubnetId"]
    answer = aws(
        "ec2", "run-instances", "--image-id", AMI, "--instance-type", TYPE, "--count", "1",
        "--credit-specification", f"CpuCredits={'unlimited' if unlimited else 'standard'}",
        # With the shutdown in its first line: this is what deletes it, disk and all.
        "--instance-initiated-shutdown-behavior", "terminate",
        "--subnet-id", subnet, "--security-group-ids", group,
        "--block-device-mappings",
        "DeviceName=/dev/xvda,Ebs={VolumeSize=8,VolumeType=gp3,DeleteOnTermination=true}",
        "--metadata-options", "HttpTokens=required,HttpPutResponseHopLimit=1",
        "--user-data", f"file://{script}",
        "--tag-specifications", tagged("instance"), tagged("volume"), tagged("network-interface"))
    return mask(answer["Instances"][0]["InstanceId"])


def address_of(machine):
    for _ in range(30):
        found = aws("ec2", "describe-instances", "--instance-ids", machine, check=False)
        address = found and found["Reservations"][0]["Instances"][0].get("PublicIpAddress")
        if address:
            return mask(address)
        time.sleep(5)
    sys.exit("the machine has no address")


def play(address, certificate, sessions, seconds, wait=0):
    """Plays and prints the figures. Returns 0 if passed, 1 if not, 2 if it did not come to that."""
    print(f"\n== {sessions} session{'s' if sessions > 1 else ''} of ten bots, "
          f"{seconds // 60} minutes ==", flush=True)
    server = f"https://{HOST}"
    return subprocess.run(
        [os.path.join(ROOT, "node_modules", ".bin", "tsx"), "tools/playtest/capacity.ts",
         "--server", server, "--figures", server, "--at", address, "--ca", certificate,
         "--sessions", str(sessions), "--seconds", str(seconds), "--warmup", "60",
         "--wait", str(wait)], cwd=ROOT).returncode


def tell_start(machine):
    """Why it did not start: the lines that BOOT writes, and no other."""
    output = aws("ec2", "get-console-output", "--instance-id", machine, "--latest", check=False)
    text = (output or {}).get("Output", "") if isinstance(output, dict) else ""
    for line in re.findall(r"capacity: [\w ]+", text):
        print(line)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--minutes", type=int, default=MAX_MINUTES)
    parser.add_argument("--more", action="store_true")
    parser.add_argument("--unlimited", action="store_true")
    parser.add_argument("--clean", action="store_true")
    args = parser.parse_args()
    if args.clean:
        sys.exit(0 if clean() else 1)
    if not 1 <= args.minutes <= MAX_MINUTES:
        sys.exit(f"--minutes is between 1 and {MAX_MINUTES}")
    if machines():
        sys.exit("a machine for this test is running already")
    # A stopped workflow gets this; without it nothing below would be cleaned up.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit("stopped"))
    # The long one first: a new machine has no credits saved up, so that is the hardest start.
    runs = [(1, args.minutes * 60)] + ([(2, 300), (3, 300)] if args.more else [])
    # Each with its minute of warming up and one to spare.
    lifetime = BOOT_MINUTES + sum(seconds // 60 + 2 for _, seconds in runs)

    group = security_group()
    if not group:
        if ON_GITHUB:
            sys.exit("no security group crawl-capacity: run setup_capacity.py first")
        vpc = aws("ec2", "describe-vpcs", "--filters", "Name=tag:Name,Values=crawl-vpc")["Vpcs"][0]
        group = aws("ec2", "create-security-group", "--group-name", NAME, "--vpc-id", vpc["VpcId"],
                    "--description", "capacity test, open to the tester only",
                    "--tag-specifications", tagged("security-group"))
        group["IpPermissions"] = []
    results = []
    with tempfile.TemporaryDirectory() as work:
        inside = os.path.join(work, "in")
        os.mkdir(inside)
        fetch_caddy(inside)
        certificate = bundle(inside)
        packed = os.path.join(work, "in.tgz")
        with tarfile.open(packed, "w:gz") as tar:
            tar.add(inside, ".")
        try:
            aws("s3", "cp", packed, f"s3://{BUCKET}/capacity/in.tgz")
            link = mask(aws("s3", "presign", f"s3://{BUCKET}/capacity/in.tgz",
                            "--expires-in", "1800").strip().strip('"'))
            shut(group)
            aws("ec2", "authorize-security-group-ingress", "--group-id", group["GroupId"],
                "--protocol", "tcp", "--port", "443", "--cidr", f"{own_address()}/32")
            machine = start(link, lifetime, group["GroupId"], work, args.unlimited)
            print(f"credit mode: {'unlimited' if args.unlimited else 'standard'}", flush=True)
            print(f"machine started; it ends itself after {lifetime} minutes at the latest", flush=True)
            address = address_of(machine)
            for sessions, seconds in runs:
                results.append(play(address, certificate, sessions, seconds,
                                    0 if results else BOOT_MINUTES * 60 - 180))
                if results[-1] == 2:
                    tell_start(machine)
                    break
        finally:
            cleaned = clean()
    if not cleaned:
        sys.exit("NOT ALL OF IT IS CLEANED UP; the machine ends itself")
    # What is asked for is one session; more of them are for information.
    sys.exit(results[0] if 2 not in results else 2)


if __name__ == "__main__":
    main()
