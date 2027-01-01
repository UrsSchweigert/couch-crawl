#!/usr/bin/env python3
"""Renders figures of tools/art/manifest.json and waiting.json on a rented spot server, which ends itself.
Costs money (ops/SPEND.md: AWS render, 5 EUR a month). Needs setup_render.py once.

    python3 infra/aws/render.py <id> [<id> ...] [--type c7i.8xlarge] [--hours 3] [--only <expression>]

Figures with layers of gear (`layers` in the manifest) are split between processes, one for each
direction; the pictures of a film (`shares`) likewise. --draft is a quick, coarse look at a scene.
--only renders just the frames whose names match, for a look before the whole. --plan prints what the
server would be told to render and stops: no server, no cost.

The frames arrive in tools/blender/out/<id>/, as after a local render. Then, as always:
python3 tools/blender/pack.py

The workflow "Render on AWS" runs this too, with its own role instead of the profile.
"""

import argparse
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools", "art"))
from entries import renderable  # noqa: E402

PROFILE = "crawl-agent"
REGION = "eu-central-1"
BUCKET = "crawl-deploy-couchcrawl"
ROLE = "crawl-pass-render"
BLENDER = "5.2.3"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
AMI = "resolve:ssm:/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"

# Runs on the server. Whatever happens, it ends within the hours given.
SERVER = """#!/bin/bash
shutdown -h +{minutes}
exec > /var/log/render.log 2>&1
set -x
S3=s3://{bucket}/render/{job}
trap 'aws s3 cp /var/log/render.log $S3/log.txt; shutdown -h now' EXIT
set -e
dnf install -y -q tar xz libXi libXxf86vm libXfixes libXrender libXext libXrandr libSM libICE libxkbcommon mesa-libGL mesa-libEGL
mkdir -p /work/blender && cd /work
BASE=https://download.blender.org/release/Blender{series}
curl -fsSLO $BASE/blender-{version}-linux-x64.tar.xz
curl -fsSL $BASE/blender-{version}.sha256 | grep linux-x64.tar.xz | sha256sum -c -
tar -xf blender-{version}-linux-x64.tar.xz -C blender --strip-components=1
aws s3 cp $S3/in.tgz . && tar -xzf in.tgz
# Blender's kept render data leaves some parts black (seen with redress.py and a pine).
sed -i 's/use_persistent_data = True/use_persistent_data = False/' tools/blender/stage.py
# Figures (or their directions) side by side, the cores shared between them.
JOBS=$(( $(nproc) / 4 ))
[ $JOBS -gt {count} ] && JOBS={count}
THREADS=$(( $(nproc) / JOBS ))
export ONLY='{only}'{coarse}
printf '%s\\n' {tasks} | xargs -P $JOBS -I X sh -c \\
  'T=X; ID=${{T%%:*}} DIRS=${{T#*:}} FORCE=1 blender/blender -b --factory-startup -t '$THREADS' -P tools/blender/render.py -- {width} > ${{T%%:*}}_${{T#*:}}.log 2>&1 || touch ${{T%%:*}}_${{T#*:}}.failed'
aws s3 cp . $S3/logs/ --recursive --exclude '*' --include '*.log' --include '*.failed'
tar -czf out.tgz -C tools/blender/out .
aws s3 cp out.tgz $S3/out.tgz
"""


# A server ends itself after this at the latest.
MAX_HOURS = 3


def aws(*args, check=True):
    # On GitHub the credentials are those of the job.
    profile = [] if os.environ.get("GITHUB_ACTIONS") == "true" else ["--profile", PROFILE]
    run = subprocess.run(
        ["aws", *args, *profile, "--region", REGION, "--output", "json"],
        capture_output=True,
        text=True,
    )
    if run.returncode:
        if check:
            sys.exit(f"aws {' '.join(args[:2])} failed: {run.stderr.strip()[:600]}")
        return None
    return json.loads(run.stdout) if run.stdout.strip().startswith(("{", "[")) else run.stdout


def tagged(kind):
    return f"ResourceType={kind},Tags=[{{Key=Project,Value=crawl}},{{Key=Name,Value=crawl-render}}]"


def security_group():
    """One with no way in."""
    found = aws("ec2", "describe-security-groups", "--filters", "Name=group-name,Values=crawl-render")
    if found["SecurityGroups"]:
        return found["SecurityGroups"][0]["GroupId"]
    vpc = aws("ec2", "describe-vpcs", "--filters", "Name=tag:Name,Values=crawl-vpc")["Vpcs"][0]["VpcId"]
    return aws("ec2", "create-security-group", "--group-name", "crawl-render", "--vpc-id", vpc,
               "--description", "render server, nothing comes in",
               "--tag-specifications", tagged("security-group"))["GroupId"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("ids", nargs="+")
    parser.add_argument("--type", default="c7i.8xlarge")
    parser.add_argument("--hours", type=float, default=3)
    parser.add_argument("--only", default="", help="regular expression of the frames to render")
    parser.add_argument("--draft", action="store_true", help="scenes at half size with a quarter of the samples")
    parser.add_argument("--double", action="store_true", help="two pixels a side for one, to a folder of its own")
    parser.add_argument("--plan", action="store_true", help="only print the jobs of the server, one a line")
    parser.add_argument("--out", default=os.path.join(ROOT, "tools/blender/out"))
    args = parser.parse_args()
    if not 0.1 <= args.hours <= MAX_HOURS:
        sys.exit(f"--hours is between 0.1 and {MAX_HOURS}")
    known = {entry["id"]: entry for entry in renderable()}
    for name in args.ids:
        if name not in known or not re.fullmatch(r"\w+", name):
            sys.exit(f"no asset called {name}")
    # It becomes part of the server's script, so only what names of frames need.
    if not re.fullmatch(r"[\w.|()\[\]]*", args.only):
        sys.exit("--only takes letters, digits, _ . | ( ) [ ]")
    # An empty share of the directions means all of them.
    def shares(entry):
        return range(entry["directions"]) if entry.get("layers") else range(entry.get("shares", 0)) or ("",)

    tasks = [f"{name}:{share}" for name in args.ids for share in shares(known[name])]
    if args.plan:
        print("\n".join(tasks))
        return
    style = json.load(open(os.path.join(ROOT, "tools/art/style.json")))
    if args.double:
        if args.out == os.path.join(ROOT, "tools/blender/out"):
            sys.exit("--double wants its own --out: the game's sprites are not that size yet")
        style["tileWidth"] *= 2
    width = style["tileWidth"]

    running = aws("ec2", "describe-instances", "--filters", "Name=tag:Name,Values=crawl-render",
                  "Name=instance-state-name,Values=pending,running")
    if running["Reservations"]:
        sys.exit("a render server is running already")

    job = time.strftime("%Y%m%d-%H%M%S")
    s3 = f"s3://{BUCKET}/render/{job}"
    with tempfile.TemporaryDirectory() as work:
        packed = os.path.join(work, "in.tgz")
        with tarfile.open(packed, "w:gz") as tar:
            for folder in ("tools/blender", "tools/art"):
                tar.add(os.path.join(ROOT, folder), folder,
                        filter=lambda i: None
                        if re.search(r"/(out|__pycache__|node_modules)(/|$)|tools/art/style\.json$", i.name)
                        else i)
            sized = os.path.join(work, "style.json")
            json.dump(style, open(sized, "w"))
            tar.add(sized, "tools/art/style.json")
        aws("s3", "cp", packed, f"{s3}/in.tgz")

        data = os.path.join(work, "server.sh")
        open(data, "w").write(SERVER.format(
            minutes=int(args.hours * 60), bucket=BUCKET, job=job, version=BLENDER,
            series=BLENDER.rsplit(".", 1)[0], tasks=" ".join(tasks), count=len(tasks), only=args.only, width=width,
            coarse=" PERCENT=50 SAMPLES=24" if args.draft else ""))
        subnets = [
            found["Subnets"][0]["SubnetId"]
            for name in ("crawl-render-c", "crawl-render-b", "crawl-public")
            if (found := aws("ec2", "describe-subnets", "--filters", f"Name=tag:Name,Values={name}"))["Subnets"]
        ]
        group = security_group()
        launch = (
            "ec2", "run-instances",
            "--image-id", AMI,
            "--instance-type", args.type,
            "--instance-market-options", "MarketType=spot",
            "--instance-initiated-shutdown-behavior", "terminate",
            "--iam-instance-profile", f"Name={ROLE}",
            "--security-group-ids", group,
            "--block-device-mappings",
            "DeviceName=/dev/xvda,Ebs={VolumeSize=30,VolumeType=gp3,DeleteOnTermination=true}",
            "--metadata-options", "HttpTokens=required",
            "--user-data", f"file://{data}",
            "--tag-specifications", tagged("instance"), tagged("volume"), tagged("network-interface"),
        )
        # One zone after the other, until one has a machine to spare.
        for subnet in subnets:
            answer = aws(*launch, "--subnet-id", subnet, check=subnet == subnets[-1])
            if answer:
                break
        started = answer["Instances"][0]["InstanceId"]
        print(f"server started for job {job}", flush=True)
        # For the workflow's clean-up, should this program be killed.
        if os.environ.get("RENDER_INSTANCE_FILE"):
            open(os.environ["RENDER_INSTANCE_FILE"], "w").write(started)

        def end():
            aws("ec2", "terminate-instances", "--instance-ids", started, check=False)

        begun = time.time()
        try:
            while True:
                time.sleep(30)
                if aws("s3api", "head-object", "--bucket", BUCKET, "--key", f"render/{job}/out.tgz",
                       check=False):
                    break
                state = aws("ec2", "describe-instances", "--instance-ids", started, check=False)
                state = state and state["Reservations"][0]["Instances"][0]["State"]["Name"]
                if state in ("terminated", "stopped") or time.time() - begun > args.hours * 3600 + 600:
                    sys.exit(f"the server ended without a result; see {s3}/log.txt")
        except BaseException:
            # Also when this program is stopped: nothing is left running.
            end()
            raise
        print(f"rendered after {round((time.time() - begun) / 60)} minutes", flush=True)

        result = os.path.join(work, "out.tgz")
        aws("s3", "cp", f"{s3}/out.tgz", result)
        with tarfile.open(result) as tar:
            # Plain files of the figures asked for and nothing else: no links, no way out of the folder.
            wanted = []
            for member in tar.getmembers():
                parts = member.name.removeprefix("./").split("/")
                if member.isfile() and len(parts) == 2 and parts[0] in args.ids and ".." not in parts:
                    wanted.append(member)
            tar.extractall(args.out, members=wanted)
        print(f"{len(wanted)} files in {args.out}")
        logs = os.path.join(work, "logs")
        aws("s3", "cp", f"{s3}/logs/", logs, "--recursive", check=False)
        for name in sorted(os.listdir(logs)) if os.path.isdir(logs) else []:
            if name.endswith(".failed"):
                print("FAILED:", name)
                continue
            # How long each took, what lies outside the canvas, and what went wrong.
            for line in open(os.path.join(logs, name), errors="replace"):
                if re.match(r"(RENDERED|CLOTH|OUTSIDE|Traceback|\w*(Error|Exception)\b)", line):
                    print(name.removesuffix(".log"), line.strip()[:300])
    aws("s3", "rm", s3, "--recursive", check=False)


if __name__ == "__main__":
    main()
