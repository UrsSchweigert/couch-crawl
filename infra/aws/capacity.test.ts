/** The capacity test's own machine: what is cleaned up, and what the role for it may do. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "crawl-capacity-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Runs a script with an `aws` that answers from a table, and returns what it was asked. */
function run(script: string, args: string[], answers: Record<string, unknown>, fails = "") {
  writeFileSync(
    join(dir, "aws"),
    `#!/usr/bin/env node
const args = process.argv.slice(2), name = args.slice(0, 2).join(" ");
require("fs").appendFileSync(${JSON.stringify(join(dir, "calls"))}, JSON.stringify(args) + "\\n");
if (name === ${JSON.stringify(fails)}) { console.error("AccessDenied"); process.exit(254); }
const answer = ${JSON.stringify(answers)}[name];
if (answer === null) { console.error("NoSuchEntity"); process.exit(254); }
console.log(JSON.stringify(answer ?? {}));
`,
    { mode: 0o755 },
  );
  writeFileSync(join(dir, "calls"), "");
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_ACTIONS: "false" };
  const done = spawnSync("python3", ["-I", here(script), ...args], { env, encoding: "utf8" });
  const calls = readFileSync(join(dir, "calls"), "utf8").trim().split("\n");
  return { ...done, calls: calls.map((line) => JSON.parse(line) as string[]) };
}

const rule = {
  IpProtocol: "tcp",
  FromPort: 443,
  ToPort: 443,
  IpRanges: [{ CidrIp: "192.0.2.7/32" }],
};
const left = {
  "ec2 describe-instances": { Reservations: [{ Instances: [{ InstanceId: "i-test" }] }] },
  "ec2 describe-security-groups": {
    SecurityGroups: [{ GroupId: "sg-test", IpPermissions: [rule] }],
  },
};
const names = (calls: string[][]): string[] => calls.map((call) => call.slice(0, 2).join(" "));

describe("capacity.py --clean", () => {
  it("ends the machine, shuts its port and deletes the bundle", () => {
    const { status, calls } = run("capacity.py", ["--clean"], left);
    expect(status).toBe(0);
    const ended = calls.find((call) => call[1] === "terminate-instances")!;
    expect(ended).toContain("i-test");
    // Never by anything but its own name: the game server is called crawl-game.
    const looked = calls.find((call) => call[1] === "describe-instances")!;
    expect(looked).toContain("Name=tag:Name,Values=crawl-capacity");
    const shut = calls.find((call) => call[1] === "revoke-security-group-ingress")!;
    expect(shut).toContain(JSON.stringify([rule]).replaceAll(",", ", ").replaceAll('":', '": '));
    expect(names(calls)).toContain("s3 rm");
  });

  it("goes on after a failure, and says so", () => {
    const { status, calls } = run("capacity.py", ["--clean"], left, "ec2 terminate-instances");
    expect(status).toBe(1);
    expect(names(calls)).toContain("ec2 revoke-security-group-ingress");
    expect(names(calls)).toContain("s3 rm");
  });
});

it("starts no second machine", () => {
  const { status, stderr, calls } = run("capacity.py", [], left);
  expect(status).toBe(1);
  expect(stderr).toContain("running already");
  expect(names(calls)).toEqual(["ec2 describe-instances"]);
});

it("the machine's script ends it before it does anything else", () => {
  expect(readFileSync(here("capacity.py"), "utf8")).toContain(
    'BOOT = """#!/bin/bash\nshutdown -h +{lifetime}\n',
  );
});

it("setup_capacity.py makes one role and one group, for small machines of one name", () => {
  const { status, calls } = run("setup_capacity.py", ["--profile", "admin"], {
    "sts get-caller-identity": { Account: "123456789012" },
    "iam get-role": null,
    "ec2 describe-security-groups": { SecurityGroups: [] },
    "ec2 describe-vpcs": { Vpcs: [{ VpcId: "vpc-test" }] },
  });
  expect(status).toBe(0);
  expect(names(calls).filter((name) => !/ (get|describe)-/.test(name))).toEqual([
    "iam create-role",
    "iam put-role-policy",
    "ec2 create-security-group",
  ]);
  const put = calls.find((call) => call[1] === "put-role-policy")!;
  const policy = JSON.parse(put[put.indexOf("--policy-document") + 1]!) as {
    Statement: { Action: string | string[]; Resource: string | string[]; Condition?: object }[];
  };
  for (const { Action, Resource, Condition } of policy.Statement) {
    const actions = [Action].flat();
    expect(actions.join()).not.toMatch(/PassRole|StopInstances|StartInstances|\*/);
    // On everything there is: looking only.
    if (Resource === "*")
      expect(actions.every((name) => name.startsWith("ec2:Describe"))).toBe(true);
    if (/Terminate|Ingress/.test(actions.join()))
      expect(JSON.stringify(Condition)).toContain("crawl-capacity");
  }
});

it("create.py gives the live server the credit mode that the owner approved (ops/SPEND.md)", () => {
  expect(readFileSync(here("create.py"), "utf8").match(/CpuCredits=\w+/g)).toEqual([
    "CpuCredits=unlimited",
  ]);
});
