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
/** Of the live mode, made up as well, and put together here: nothing in the repository looks like one. */
const LIVE_SK = ["sk", "live", "made".repeat(5)].join("_");
const LIVE_RK = ["rk", "live", "made".repeat(5)].join("_");
const YES = "switch on test mode";
const REAL = "take real money";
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
    /** The service cannot read its keys, in either mode or in the one that is named. */
    deaf: false as boolean | "live",
    /** Real money has come in. */
    real: false,
    /** Stripe lets the account take payments. */
    active: true,
    /** Ctrl-C while the service is tried. */
    stopped: false,
    /** Things of that kind cannot be deleted. */
    stuck: undefined as string | undefined,
    keys: {
      ...{ [SK]: ["one", "all"], [RK]: ["one", RIGHTS] },
      ...{ [LIVE_SK]: ["one", "all"], [LIVE_RK]: ["one", RIGHTS] },
    } as Record<string, [string, unknown]>,
    things: [] as Thing[],
  },
  changes: [] as string[],
  fail: undefined as string | undefined,
  /** `times` calls of that name fail, after the first `after`. */
  failing: undefined as { name: string; after: number; times: number } | undefined,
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
  const secrets = [
    SECRET,
    SK,
    RK,
    LIVE_SK,
    LIVE_RK,
    "123456789012",
    "whsec_",
    "said by nobody",
    "Traceback",
  ];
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

  it("tells of a customer that it could not delete", () => {
    const aws = untouched();
    aws.stripe.stuck = "customers";
    const { ok, said, aws: after } = run(aws, [SK, RK, YES]);
    expect(ok).toBe(false);
    expect(said).toContain('Left at Stripe: the customer "Setup check, to be deleted"');
    expect(after.settings).toEqual(untouched().settings);
  });

  it("speaks of the same version, events and names as the service", () => {
    const program = [
      "import json, sys",
      `sys.path.insert(0, ${JSON.stringify(here("."))})`,
      "import setup_stripe as s, create as c",
      "print(json.dumps([s.API_VERSION, s.EVENTS, [*s.KEYS.values(), *s.WEBHOOKS.values()],",
      "  s.PARAMETER == c.STRIPE_PARAMETER,",
      '  [c.stripe_settings(m) for m in (None, "off", "Live", "live", "test")]]))',
    ].join("\n");
    const out = execFileSync("python3", ["-I", "-c", program], { encoding: "utf8" });
    const [version, events, names, same, settings] = JSON.parse(out) as unknown[];
    expect(version).toBe(API_VERSION);
    expect(events).toEqual([...EVENTS]);
    const lambda = readFileSync(here("../../services/account/src/lambda.ts"), "utf8");
    expect(names).toHaveLength(4);
    for (const name of names as string[]) expect(lambda).toContain(`"${name}"`);
    expect(same).toBe(true);
    expect(settings).toEqual([{}, {}, {}, { STRIPE_MODE: "live" }, { STRIPE_MODE: "test" }]);
  });
});

describe("going live", { timeout: 60_000 }, () => {
  const tested = (): Aws => run(untouched(), [SK, RK, YES]).aws;
  const live = (aws: Aws, typed = [LIVE_SK, LIVE_RK, REAL]) => run(aws, typed, "--live");
  const ofLive = (aws: Aws, is = true) => endpoints(aws).filter(({ livemode }) => livemode === is);

  it("stores live keys beside those of the test mode, tries it and switches on", () => {
    const before = tested();
    const { ok, said, aws } = live(before);
    expect(said).toContain("this is REAL MONEY");
    expect(ok).toBe(true);
    expect(aws.settings).toEqual({ ...untouched().settings, STRIPE_MODE: "live" });
    const [endpoint, ...others] = ofLive(aws);
    expect(others).toEqual([]);
    expect(endpoint).toMatchObject({
      url: "https://account.example.test/stripe",
      api_version: API_VERSION,
      "enabled_events[0]": EVENTS[0],
    });
    expect(aws.parameters).toEqual({
      ...before.parameters,
      "/crawl-stripe/live-key": LIVE_RK,
      "/crawl-stripe/live-webhook": endpoint!.secret,
      "/crawl/stripe-mode": "live",
    });
    // A live key cannot see the endpoint of the test mode: the owner is told to delete that one.
    expect(ofLive(aws, false)).toHaveLength(1);
    expect(said).toMatch(/delete the endpoint/);
    expect(JSON.stringify(aws.policies["crawl-pass-account"])).toMatch(
      /test-key.*live-key.*test-webhook.*live-webhook/,
    );
    const looked = run(aws, [], "--check").said;
    expect(looked).toContain("switched on: live, REAL money");
    expect(looked).toContain("key, live mode: there\n");
    expect(looked).toContain("permission: there, for the live and the test mode");
  });

  it("works without a test before it", () => {
    expect(live(untouched()).aws.settings.STRIPE_MODE).toBe("live");
  });

  it("makes nothing at Stripe but a customer and a draft, and deletes both", () => {
    const { aws } = live(untouched());
    expect(aws.changes.filter((change) => change.startsWith("stripe"))).toEqual([
      ...["stripe make customers", "stripe make invoices"],
      ...["stripe delete invoices", "stripe delete customers", "stripe make webhook_endpoints"],
    ]);
    expect(aws.stripe.things.map(({ kind }) => kind)).toEqual(["webhook_endpoints"]);
  });

  it("says before it is confirmed what becomes of the tests, and what it makes", () => {
    const { ok, said, aws } = live(tested(), [LIVE_SK, LIVE_RK, "yes"]);
    expect(ok).toBe(false);
    expect(said).toMatch(/REAL MONEY[^]*counts as a test, also what you marked as paid by hand/);
    expect(said).toContain("no way back to the test mode");
    expect(said).toContain('one customer "Setup check, to be deleted" and one empty draft');
    expect(aws.changes).toEqual([]);
  });

  it("changes nothing with a key of the test mode, a missing restricted one or the other phrase", () => {
    for (const typed of [
      ...[[SK], [LIVE_SK, RK], [LIVE_SK, ""], [LIVE_SK, LIVE_SK], [LIVE_RK], [""]],
      [LIVE_SK, LIVE_RK, YES],
    ]) {
      const { ok, said, aws } = live(untouched(), [...typed, REAL]);
      expect(ok).toBe(false);
      expect(said).toMatch(/TEST mode|no key of the kind|nothing has changed/);
      expect(aws.changes).toEqual([]);
    }
    // Nor does the phrase for real money switch on anything without the flag.
    expect(run(untouched(), [SK, RK, REAL]).aws.changes).toEqual([]);
  });

  it("waits until Stripe lets the account take payments", () => {
    const aws = untouched();
    aws.stripe.active = false;
    const { ok, said, aws: after } = live(aws);
    expect(ok).toBe(false);
    expect(said).toContain("finish its activation");
    expect(after.changes).toEqual([]);
  });

  it("goes back to the test mode if the service does not understand, and can be run once more", () => {
    const aws = tested();
    aws.stripe.deaf = "live";
    const { ok, said, aws: after } = live(aws);
    expect(ok).toBe(false);
    expect(said).toContain("in the test mode again");
    expect(said).toContain("may count for nothing already");
    expect(after.settings.STRIPE_MODE).toBe("test");
    expect(after.parameters["/crawl/stripe-mode"]).toBe("test");
    expect(ofLive(after)).toEqual([]);
    // The test mode still works as before.
    expect(run(after, [], "--check").said).toContain("account service: listens to Stripe");
    after.stripe.deaf = false;
    expect(live(after).ok).toBe(true);
  });

  it("leaves the test mode on, wherever it stops", () => {
    for (const fail of ["ssm put-parameter", "iam put-role-policy"]) {
      const { ok, aws } = live({ ...tested(), fail });
      expect(ok).toBe(false);
      expect(aws.settings.STRIPE_MODE).toBe("test");
    }
  });

  const SETTINGS = "lambda update-function-configuration";
  it("says that payments are live if it cannot switch back, and what to run", () => {
    const deaf = tested();
    deaf.stripe.deaf = "live";
    const { ok, said, aws } = live({ ...deaf, failing: { name: SETTINGS, after: 1, times: 9 } });
    expect(ok).toBe(false);
    expect(aws.settings.STRIPE_MODE).toBe("live");
    expect(said).toContain("PAYMENTS ARE LIVE NOW, with REAL MONEY: switching back failed");
    expect(said).toMatch(/with --off to stop payments, or with --live/);
    // Payments may come in: their messages have to arrive.
    expect(ofLive(aws)).toHaveLength(1);
    const off = run({ ...aws, failing: undefined }, ["switch off"], "--off");
    expect(off.aws.settings).toEqual(untouched().settings);
    expect(off.aws.parameters["/crawl/stripe-mode"]).toBe("off");
  });

  it("tries to switch back more than once", () => {
    const deaf = tested();
    deaf.stripe.deaf = "live";
    const { said, aws } = live({ ...deaf, failing: { name: SETTINGS, after: 1, times: 2 } });
    expect(said).toContain("in the test mode again");
    expect(aws.settings.STRIPE_MODE).toBe("test");
    expect(ofLive(aws)).toEqual([]);
  });

  it("says that payments are live if that cannot be written down for create.py", () => {
    // After the key and the webhook's secret.
    const failing = { name: "ssm put-parameter", after: 2, times: 9 };
    const { ok, said, aws } = live({ ...tested(), failing });
    expect(ok).toBe(false);
    expect(aws.settings.STRIPE_MODE).toBe("live");
    expect(aws.parameters["/crawl/stripe-mode"]).toBe("test");
    expect(said).toContain("PAYMENTS ARE LIVE NOW, with REAL MONEY");
    expect(said).toMatch(/do not run that yet[^]*--live to finish it, or with --off/);
    expect(live({ ...tested(), failing: { ...failing, times: 2 } }).ok).toBe(true);
    const again = live({ ...aws, failing: undefined });
    expect(again.ok).toBe(true);
    expect(again.aws.parameters["/crawl/stripe-mode"]).toBe("live");
  });

  it("cleans up and says how it is after Ctrl-C", () => {
    const aws = tested();
    aws.stripe.stopped = true;
    const { ok, said, aws: after } = live(aws);
    expect(ok).toBe(false);
    expect(said).toMatch(/you stopped it[^]*in the test mode again[^]*may count for nothing/);
    expect(after.settings.STRIPE_MODE).toBe("test");
    expect(ofLive(after)).toEqual([]);
    // With new keys for what is live already, that goes on.
    const on = live(untouched()).aws;
    on.stripe.stopped = true;
    const stopped = live(on);
    expect(stopped.said).toContain("Payments are still LIVE, with REAL MONEY");
    expect(stopped.aws.settings.STRIPE_MODE).toBe("live");
  });

  it("does not let an endpoint that cannot be deleted hide the rest", () => {
    const aws = tested();
    aws.stripe.deaf = "live";
    aws.stripe.stuck = "webhook_endpoints";
    const { said } = live(aws);
    expect(said).toMatch(/in the test mode again[^]*endpoint of the account service is left over/);
    const on = live(untouched()).aws;
    on.stripe.stuck = "webhook_endpoints";
    const again = live(on);
    expect(again.ok).toBe(true);
    expect(again.said).toMatch(/is left over at Stripe[^]*this is REAL MONEY/);
  });

  it("says so if it cannot switch off", () => {
    const { aws } = live(untouched());
    const failing = { name: SETTINGS, after: 0, times: 9 };
    const { ok, said } = run({ ...aws, failing }, ["switch off"], "--off");
    expect(ok).toBe(false);
    expect(said).toContain("PAYMENTS ARE LIVE STILL, with REAL MONEY: switching off failed");
  });

  it("is not undone by a run for the test mode, only by --off", () => {
    const { aws } = live(tested());
    const again = run(aws, [SK, RK, YES]);
    expect(again.ok).toBe(false);
    expect(again.said).toContain("payments are LIVE");
    expect(again.aws.changes).toEqual([]);
    const off = run(aws, ["switch off"], "--off");
    expect(off.said).toContain("Refunds that are due you");
    expect(off.aws.settings).toEqual(untouched().settings);
    expect(off.aws.parameters["/crawl/stripe-mode"]).toBe("off");
    // As long as there was no real money, the test mode can be had again; with it, it cannot.
    expect(run(off.aws, [SK, RK, YES]).aws.settings.STRIPE_MODE).toBe("test");
    off.aws.stripe.real = true;
    const refused = run(off.aws, [SK, RK, YES]);
    expect(refused.ok).toBe(false);
    expect(refused.said).toContain("real money has come in");
    expect(refused.aws.settings).toEqual(untouched().settings);
    expect(live(off.aws).ok).toBe(true);
  });

  it("replaces live keys when it runs again", () => {
    const first = live(untouched()).aws;
    const old = ofLive(first)[0]!;
    const { ok, aws } = live(first);
    expect(ok).toBe(true);
    const [endpoint, ...others] = ofLive(aws);
    expect(others).toEqual([]);
    expect(aws.parameters["/crawl-stripe/live-webhook"]).toBe(`${endpoint!.secret},${old.secret}`);
  });
});
