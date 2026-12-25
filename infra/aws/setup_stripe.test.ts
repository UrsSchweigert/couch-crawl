/** The owner's script for Stripe, against stand-ins for the AWS CLI and for curl. */
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { API_VERSION } from "../../services/account/src/stripe/client";
import { EVENTS } from "../../services/account/src/stripe/payments";

const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
const SECRET = "a-secret-that-nobody-may-see";
const SK = `sk_test_${"made".repeat(5)}`;
const RK = `rk_test_${"made".repeat(5)}`;
const YES = "switch on test mode";
const RIGHTS = [
  ...["customers", "invoices"].flatMap((kind) => [`read ${kind}`, `write ${kind}`]),
  ...["invoice_payments", "payment_intents", "charges", "disputes", "balance_transactions"].map(
    (kind) => `read ${kind}`,
  ),
];

interface Thing {
  id: string;
  kind: string;
  url?: string;
  [field: string]: unknown;
}
const untouched = () => ({
  arn: "arn:aws:iam::123456789012:root",
  policies: {} as Record<string, unknown>,
  settings: { ACCOUNT_SECRET: SECRET, MAIL_FROM: "x" } as Record<string, string>,
  parameters: {} as Record<string, string>,
  stripe: {
    /** The release that knows of Stripe is live. */
    released: true,
    /** The service cannot read its keys. */
    deaf: false,
    keys: { [SK]: ["one", "all"], [RK]: ["one", RIGHTS] } as Record<string, [string, unknown]>,
    things: [] as Thing[],
  },
  changes: [] as string[],
  fail: undefined as string | undefined,
});
type Aws = ReturnType<typeof untouched>;

let dir: string;
let file: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "crawl-stripe-"));
  file = join(dir, "state.json");
  for (const name of ["aws", "curl"]) {
    copyFileSync(here(`./test/${name}`), join(dir, name));
    chmodSync(join(dir, name), 0o755);
  }
});
afterEach(() => rmSync(dir, { recursive: true }));

function run(aws: Aws, typed: string[], ...args: string[]) {
  writeFileSync(file, JSON.stringify({ ...aws, changes: [] }));
  const { status, stdout, stderr } = spawnSync(
    "python3",
    ["-I", here("./setup_stripe.py"), ...args],
    {
      env: { PATH: `${dir}:${process.env.PATH}`, FAKE_AWS: file, CRAWL_POLL: "0", TMPDIR: dir },
      encoding: "utf8",
      input: typed.map((line) => `${line}\n`).join(""),
    },
  );
  const said = stdout + stderr;
  const after = JSON.parse(readFileSync(file, "utf8")) as Aws;
  const secrets = [SECRET, SK, RK, "123456789012", "whsec_", "said by nobody", "Traceback"];
  for (const secret of [...secrets, ...typed.filter((line) => line.includes("_live_"))]) {
    expect(said).not.toContain(secret);
  }
  return { ok: status === 0, said, aws: after };
}
const endpoints = ({ stripe }: Aws): Thing[] =>
  stripe.things.filter(({ kind }) => kind === "webhook_endpoints");

describe("switching Stripe on", { timeout: 60_000 }, () => {
  it("only looks with --check", () => {
    const { ok, said, aws } = run(untouched(), [], "--check");
    expect(ok).toBe(true);
    expect(aws.changes).toEqual([]);
    expect(said).toContain("switched on: no\n");
    expect(said).toContain("account service: knows of Stripe, switched off");
    expect(said).not.toContain("cannot tell");
  });

  it("stores the keys, gives the permission, tries it and switches on", () => {
    const { ok, said, aws } = run(untouched(), [SK, RK, YES]);
    expect(said).toContain("Done.");
    expect(ok).toBe(true);
    expect(aws.settings).toEqual({ ...untouched().settings, STRIPE_MODE: "test" });
    const [endpoint, ...others] = endpoints(aws);
    expect(others).toEqual([]);
    expect(aws.parameters).toEqual({
      "/crawl-stripe/test-key": RK,
      "/crawl-stripe/test-webhook": endpoint!.secret,
      "/crawl/stripe-mode": "test",
    });
    expect(endpoint).toMatchObject({
      url: "https://account.example.test/stripe",
      api_version: API_VERSION,
      "enabled_events[0]": EVENTS[0],
    });
    // The customer and the draft it was tried with are gone.
    expect(aws.stripe.things).toHaveLength(1);
    expect(aws.policies["crawl-pass-account"]).toEqual({
      Version: "2012-10-17",
      Statement: [
        {
          ...{ Effect: "Allow", Action: "ssm:GetParameters" },
          Resource: ["test-key", "test-webhook"].map(
            (name) => `arn:aws:ssm:eu-central-1:123456789012:parameter/crawl-stripe/${name}`,
          ),
        },
      ],
    });
    const looked = run(aws, [], "--check").said;
    expect(looked).toContain("account service: listens to Stripe");
    expect(looked).toContain("switched on: test");
  });

  it("replaces keys and endpoint when it runs again, and believes the old one meanwhile", () => {
    const first = run(untouched(), [SK, "", YES]).aws;
    expect(first.parameters["/crawl-stripe/test-key"]).toBe(SK);
    const old = endpoints(first)[0]!;
    const { ok, aws } = run(first, [SK, RK, YES]);
    expect(ok).toBe(true);
    const [endpoint, ...others] = endpoints(aws);
    expect(others).toEqual([]);
    expect(endpoint!.id).not.toBe(old.id);
    expect(aws.parameters["/crawl-stripe/test-key"]).toBe(RK);
    expect(aws.parameters["/crawl-stripe/test-webhook"]).toBe(`${endpoint!.secret},${old.secret}`);
  });

  it("changes nothing with a key of the live mode or of another kind", () => {
    const live = "sk_live_" + "made".repeat(5);
    for (const typed of [[live], [SK, live.replace("sk", "rk")], ["pk_test_madeup"], [RK], [""]]) {
      const { ok, said, aws } = run(untouched(), [...typed, YES, YES]);
      expect(ok).toBe(false);
      expect(said).toMatch(/LIVE mode|no key of the kind/);
      expect(aws.changes).toEqual([]);
    }
  });

  it("changes nothing without the confirmation", () => {
    for (const typed of ["", "yes", "SWITCH ON TEST MODE"]) {
      const { ok, said, aws } = run(untouched(), [SK, RK, typed]);
      expect(ok).toBe(false);
      expect(said).toContain("nothing has changed");
      expect(aws.changes).toEqual([]);
    }
  });

  it("says which permission a key lacks", () => {
    const aws = untouched();
    aws.stripe.keys[RK] = ["one", RIGHTS.filter((right) => right !== "read disputes")];
    const reading = run(aws, [SK, RK, YES]);
    expect(reading.said).toContain("does not allow reading disputes");
    expect(reading.aws.changes).toEqual([]);
    aws.stripe.keys[RK] = ["one", RIGHTS.filter((right) => right !== "write invoices")];
    const writing = run(aws, [SK, RK, YES]);
    expect(writing.said).toContain("does not allow writing invoices");
    expect(writing.aws.parameters).toEqual({});
    expect(writing.aws.stripe.things).toEqual([]);
  });

  it("refuses two keys of different accounts", () => {
    const aws = untouched();
    aws.stripe.keys[RK] = ["other", RIGHTS];
    const { ok, said, aws: after } = run(aws, [SK, RK, YES]);
    expect(ok).toBe(false);
    expect(said).toContain("two different Stripe accounts");
    expect(after.parameters).toEqual({});
    expect(after.settings).toEqual(untouched().settings);
  });

  it("waits for the release, and is not for the agent", () => {
    const early = untouched();
    early.stripe.released = false;
    expect(run(early, [SK, RK, YES]).said).toContain("make a release first");
    const agent = { ...untouched(), arn: "arn:aws:iam::123456789012:user/crawl-agent" };
    const { said, aws } = run(agent, [SK, RK, YES]);
    expect(said).toContain("needs an admin session");
    expect(aws.changes).toEqual([]);
  });

  it("switches off again if the service does not understand, and can be run once more", () => {
    const deaf = untouched();
    deaf.stripe.deaf = true;
    const { ok, said, aws } = run(deaf, [SK, RK, YES]);
    expect(ok).toBe(false);
    expect(said).toContain("switched off again");
    expect(aws.settings).toEqual(untouched().settings);
    expect(aws.parameters["/crawl/stripe-mode"]).toBeUndefined();
    aws.stripe.deaf = false;
    const again = run(aws, [SK, RK, YES]);
    expect(again.ok).toBe(true);
    expect(endpoints(again.aws)).toHaveLength(1);
  });

  it("leaves the service as it was, wherever it stops", () => {
    for (const fail of ["ssm put-parameter", "iam put-role-policy", "lambda get-function-configuration"]) {
      const { ok, aws } = run({ ...untouched(), fail }, [SK, RK, YES]);
      expect(ok).toBe(false);
      expect(aws.settings).toEqual(untouched().settings);
    } // prettier-ignore
  });

  it("goes back with --off, once confirmed, and is remembered so", () => {
    const { aws } = run(untouched(), [SK, RK, YES]);
    expect(run(aws, ["no"], "--off").aws.settings.STRIPE_MODE).toBe("test");
    const off = run(aws, ["switch off"], "--off");
    expect(off.ok).toBe(true);
    expect(off.aws.settings).toEqual(untouched().settings);
    expect(off.aws.parameters["/crawl/stripe-mode"]).toBe("off");
  });

  it("speaks of the same version, events and names as the service", () => {
    const program = [
      "import json, sys",
      `sys.path.insert(0, ${JSON.stringify(here("."))})`,
      "import setup_stripe as s, create as c",
      "print(json.dumps([s.API_VERSION, s.EVENTS, s.KEY, s.WEBHOOK,",
      "  s.PARAMETER == c.STRIPE_PARAMETER,",
      '  [c.stripe_settings(m) for m in (None, "off", "live", "test")]]))',
    ].join("\n");
    const out = execFileSync("python3", ["-I", "-c", program], { encoding: "utf8" });
    const [version, events, key, webhook, same, settings] = JSON.parse(out) as unknown[];
    expect(version).toBe(API_VERSION);
    expect(events).toEqual([...EVENTS]);
    const lambda = readFileSync(here("../../services/account/src/lambda.ts"), "utf8");
    expect(lambda).toContain(`"${String(key)}"`);
    expect(lambda).toContain(`"${String(webhook)}"`);
    expect(same).toBe(true);
    expect(settings).toEqual([{}, {}, {}, { STRIPE_MODE: "test" }]);
  });
});
