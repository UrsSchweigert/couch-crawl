/** The owner's script for received mails, against the stand-in for the AWS CLI. */
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HELD, INBOX, KEPT, PUBLIC_INBOX } from "../../services/account/src/mails";
import { TALKS } from "../../services/account/src/talks";
import { MAIL_DAYS } from "../../services/account/src/limits";

const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
const SECRET = "a-secret-that-nobody-may-see";
const REPLIES = "reply.wickwardens.com";
const TAG = { Key: "Project", Value: "crawl" };

interface Rule {
  Name: string;
  Recipients?: string[];
}
const untouched = () => ({
  arn: "arn:aws:iam::123456789012:root",
  zones: {
    ZNEW: {
      name: "wickwardens.com.",
      records: [] as { Name: string; Type: string; ResourceRecords: { Value: string }[] }[],
    },
  },
  identity: null as unknown,
  policies: {} as Record<string, unknown>,
  settings: {
    ...{ ACCOUNT_SECRET: SECRET, MAIL_FROM: "x", SITE_URL: "https://wickwardens.com/play/" },
    MAIL_CONFIGURATION_SET: "crawl-invitations",
  } as Record<string, string>,
  replies: {
    bucket: null as Record<string, unknown> | null,
    active: null as string | null,
    sets: {} as Record<string, Rule[]>,
    parameter: null as string | null,
    /** /crawl/answer-from */
    answers: null as string | null,
    /** Mails reach the bucket. */
    delivers: true,
    /** So many of them are picked up before the script looks. */
    quick: 0,
    /** What the live account service says of itself; null: it does not answer. */
    release: { busy: false, publicMail: true, answers: true } as object | null,
    /** The SES identity of the site's own name, which setup_domain.py makes. */
    site: { Tags: [TAG], VerifiedForSendingStatus: true } as object | null,
  },
  changes: [] as string[],
  fail: undefined as string | undefined,
});
type Aws = ReturnType<typeof untouched>;

let dir: string;
let file: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "crawl-replies-"));
  file = join(dir, "state.json");
  copyFileSync(here("./test/aws"), join(dir, "aws"));
  writeFileSync(
    join(dir, "curl"),
    `#!/usr/bin/env node
const { release } = JSON.parse(require("fs").readFileSync(process.env.FAKE_AWS)).replies;
if (process.argv.at(-1) !== "https://account.example.test/release" || !release) process.exit(22);
console.log(JSON.stringify(release));
`,
  );
  for (const name of ["aws", "curl"]) chmodSync(join(dir, name), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true }));

function run(aws: Aws, ...args: string[]) {
  writeFileSync(file, JSON.stringify({ ...aws, changes: [] }));
  const { status, stdout, stderr } = spawnSync(
    "python3",
    ["-I", here("./setup_replies.py"), ...args],
    {
      env: { PATH: `${dir}:${process.env.PATH}`, FAKE_AWS: file, CRAWL_POLL: "0", TMPDIR: dir },
      encoding: "utf8",
    },
  );
  const said = stdout + stderr;
  expect(said).not.toContain(SECRET);
  expect(said).not.toContain("123456789012");
  expect(said).not.toContain("Traceback");
  return { ok: status === 0, said, aws: JSON.parse(readFileSync(file, "utf8")) as Aws };
}

// Each run starts some thirty small programs.
describe("receiving mails", { timeout: 240_000 }, () => {
  it("only looks with --check", () => {
    const { ok, said, aws } = run(untouched(), "--check");
    expect(ok).toBe(true);
    expect(aws.changes).toEqual([]);
    expect(said).toContain("switched on: no\n");
    expect(said).not.toContain("cannot tell");
  });

  it("is set up, tried and switched on in one run", () => {
    const { ok, said, aws } = run(untouched());
    expect(said).toContain("Done.");
    expect(ok).toBe(true);
    expect(aws.settings).toEqual({
      ...untouched().settings,
      ...{ MAIL_BUCKET: "crawl-mail-couchcrawl", REPLY_DOMAIN: REPLIES },
    });
    expect(aws.replies).toMatchObject({ active: "crawl-mail", parameter: REPLIES });
    expect(aws.replies.sets["crawl-mail"]).toEqual([
      expect.objectContaining({ Recipients: [REPLIES], Enabled: true, ScanEnabled: true }),
    ]);
    const { records } = aws.zones.ZNEW;
    expect(records.map((r) => `${r.Type} ${r.Name}`)).toEqual([
      ...["t1", "t2", "t3"].map((t) => `CNAME ${t}._domainkey.${REPLIES}.`),
      `MX ${REPLIES}.`,
    ]);
    const bucket = aws.replies.bucket!;
    expect(bucket.tags).toEqual([TAG]);
    expect(bucket["put-public-access-block"]).not.toContain("false");
    // The test mail is gone again; what SES has left there the service clears away.
    expect(Object.keys(bucket.objects as object)).toEqual([
      `${INBOX}AMAZON_SES_SETUP_NOTIFICATION`,
    ]);
    // Folders and days are those of the service.
    const { Rules } = JSON.parse(bucket["put-bucket-lifecycle-configuration"] as string) as {
      Rules: { Filter: { Prefix: string }; Expiration: { Days: number } }[];
    };
    expect(Rules.map((r) => [r.Filter.Prefix, r.Expiration.Days])).toEqual([
      [INBOX, 14],
      [PUBLIC_INBOX, 14],
      [KEPT, MAIL_DAYS],
      [TALKS, MAIL_DAYS],
      [HELD, 14],
    ]);
  });

  it("changes nothing when it runs once more, and --check agrees", () => {
    const first = run(untouched()).aws;
    const again = run(first);
    expect(again.ok).toBe(true);
    expect(again.aws.changes).toEqual([]);
    const { said } = run(first, "--check");
    expect(said).toContain("switched on: yes");
    expect(said).toContain("DNS: there");
    expect(said).toContain("receipt rule: there,");
    expect(said).toContain("permission: there");
  });

  it("stops before any change where something is not ours", () => {
    const other = (change: (aws: Aws) => void): Aws => {
      const aws = untouched();
      change(aws);
      return aws;
    };
    const MX = { Name: `${REPLIES}.`, Type: "MX", ResourceRecords: [{ Value: "10 other.test" }] };
    for (const [aws, words] of [
      [other((a) => (a.arn = "arn:aws:iam::123456789012:user/crawl-agent")), "admin session"],
      [other((a) => (a.replies.bucket = { objects: {}, tags: [] })), "without the project tag"],
      [other((a) => (a.identity = { Tags: [] })), "without the project tag"],
      [other((a) => a.zones.ZNEW.records.push(MX)), "says something else"],
      [other((a) => (a.settings = {})), "cannot read the settings"],
      [
        other((a) => Object.assign(a.replies, { active: "theirs", sets: { theirs: [] } })),
        "--shared-rule-set",
      ],
    ] as const) {
      const { ok, said, aws: after } = run(aws);
      expect(ok).toBe(false);
      expect(said).toContain(words);
      expect(after.changes).toEqual([]);
    }
  });

  it("adds its rule to another project's set only when told to", () => {
    const aws = untouched();
    const theirs = { Name: "theirs", Recipients: ["other.test"] };
    Object.assign(aws.replies, { active: "default", sets: { default: [theirs] } });
    const first = run(aws, "--shared-rule-set");
    expect(first.ok).toBe(true);
    expect(first.aws.replies.active).toBe("default");
    expect(first.aws.replies.sets).toEqual({
      default: [expect.objectContaining({ Name: "crawl-replies" }), theirs],
    });
    // Its own rule is there now: no need to say it again.
    expect(run(first.aws).aws.changes).toEqual([]);
  });

  it("switches nothing on wherever it breaks off, and goes on in the next run", () => {
    for (const fail of [
      "s3api put-bucket-tagging",
      "s3api put-bucket-policy",
      "sesv2 create-email-identity",
      "iam put-role-policy",
      "ses create-receipt-rule",
      "ses set-active-receipt-rule-set",
      "route53 change-resource-record-sets",
      "sesv2 send-email",
      "ssm put-parameter",
    ]) {
      const broken = run({ ...untouched(), fail });
      expect(broken.ok, fail).toBe(false);
      expect(broken.aws.settings, fail).toEqual(untouched().settings);
      if (fail === "s3api put-bucket-tagging") {
        // The one step after which it cannot know its own bucket: it says so.
        expect(run({ ...broken.aws, fail: undefined }).said).toContain("without the project tag");
        continue;
      }
      expect(run({ ...broken.aws, fail: undefined }).ok, fail).toBe(true);
    }
  });

  it("does not switch on while mails do not arrive", () => {
    const aws = untouched();
    aws.replies.delivers = false;
    const { ok, said, aws: after } = run(aws);
    expect(ok).toBe(false);
    expect(said).toContain("has not arrived");
    expect(after.settings).toEqual(untouched().settings);
    expect(after.replies.parameter).toBeNull();
  });

  it("--off leaves the way for answers to earlier mails", () => {
    expect(run(untouched(), "--off").aws.changes).toEqual([]);
    const on = run(untouched()).aws;
    const off = run(on, "--off");
    expect(off.ok).toBe(true);
    expect(off.aws.settings).toEqual({
      ...untouched().settings,
      MAIL_BUCKET: "crawl-mail-couchcrawl",
    });
    expect(off.aws.replies.parameter).toBe("off");
    expect(run(off.aws, "--check").said).toContain("switched on: no, but answers");
    const back = run(off.aws);
    expect(back.ok).toBe(true);
    expect(back.aws.settings).toEqual(on.settings);
  });

  it("adds nothing beside a rule that takes the mails to every name", () => {
    const aws = untouched();
    Object.assign(aws.replies, { active: "theirs", sets: { theirs: [{ Name: "all" }] } });
    const { ok, said, aws: after } = run(aws, "--shared-rule-set");
    expect(ok).toBe(false);
    expect(said).toContain("the rule all in the set theirs has no recipients");
    expect(after.changes).toEqual([]);
  });

  describe("the public address", () => {
    const INFO = "info@wickwardens.com";
    const SITE_MX = { Name: "wickwardens.com.", Type: "MX" };
    const rulesOf = (aws: Aws) =>
      Object.fromEntries((aws.replies.sets["crawl-mail"] ?? []).map((r) => [r.Name, r.Recipients]));
    const ANSWERS = { "crawl-replies": [REPLIES] };
    const BOTH = { ...ANSWERS, "crawl-contact": [INFO] };
    const mx = (aws: Aws) => aws.zones.ZNEW.records.filter((r) => r.Name === SITE_MX.Name);
    let ready: Aws;
    beforeEach(() => (ready = run(untouched()).aws));
    const other = (change: (aws: Aws) => void, from = ready): Aws => {
      const aws = structuredClone(from);
      change(aws);
      return aws;
    };

    it("gets a rule and a folder of its own and its MX record, and nothing else changes", () => {
      expect(run(ready, "--check").said).toContain(`mail to ${INFO}: not set up\n`);
      const { ok, said, aws } = run(ready, "--contact");
      expect(ok).toBe(true);
      expect(said).toContain("Done.");
      expect(said.indexOf("name servers")).toBeLessThan(said.indexOf("the test mail"));
      expect(rulesOf(aws)).toEqual(BOTH);
      expect(aws.replies.sets["crawl-mail"]![0]).toMatchObject({
        ...{ ScanEnabled: true, Actions: [{ S3Action: { ObjectKeyPrefix: PUBLIC_INBOX } }] },
      });
      expect(mx(aws)).toEqual([
        expect.objectContaining({
          ...{
            ...SITE_MX,
            ResourceRecords: [{ Value: expect.stringMatching(/^10 inbound-smtp\./) }],
          },
        }),
      ]);
      expect(aws.changes).toEqual([
        ...["ses create-receipt-rule", "route53 change-resource-record-sets"],
        ...["sesv2 send-email", "s3api delete-object"],
      ]);
      expect(aws.settings).toEqual(ready.settings);
      expect(run(aws, "--check").said).toContain(`mail to ${INFO}: arrives\n`);
      // Once more only tries it again, and the other runs leave it as it is.
      expect(run(aws, "--contact").aws.changes).toEqual([
        "sesv2 send-email",
        "s3api delete-object",
      ]);
      expect(run(aws).aws.changes).toEqual([]);
      expect(rulesOf(run(aws, "--off").aws)).toEqual(BOTH);
    });

    it("lets SES write with each rule into its own folder only", () => {
      const policy = JSON.parse(ready.replies.bucket!["put-bucket-policy"] as string) as {
        Statement: { Resource: string; Condition: { StringEquals: Record<string, string> } }[];
      };
      const pairs = policy.Statement.map(({ Resource, Condition }) => [
        Resource.split("/")[1],
        Condition.StringEquals["AWS:SourceArn"]!.split("/").at(-1),
      ]);
      expect(pairs).toEqual([
        ["inbox", "crawl-replies"],
        ["contact", "crawl-contact"],
      ]);
    });

    it("sends another test mail if the service was quicker, and says if none arrives", () => {
      const seen = run(
        other((a) => (a.replies.quick = 2)),
        "--contact",
      );
      expect(seen.ok).toBe(true);
      expect(seen.aws.changes.filter((c) => c === "sesv2 send-email")).toHaveLength(3);
      const { ok, said } = run(
        other((a) => (a.replies.delivers = false)),
        "--contact",
      );
      expect(ok).toBe(false);
      expect(said).toContain("Run this again then");
    });

    it("is refused again with --off, and answers still arrive", () => {
      expect(run(ready, "--contact", "--off").aws.changes).toEqual([]);
      const on = run(ready, "--contact").aws;
      const off = run(on, "--contact", "--off");
      expect(off.ok).toBe(true);
      expect(off.aws.changes).toEqual(["ses delete-receipt-rule"]);
      expect(rulesOf(off.aws)).toEqual(ANSWERS);
      expect(off.aws.settings).toEqual(on.settings);
      expect(run(off.aws, "--check").said).toContain(`mail to ${INFO}: refused`);
      expect(rulesOf(run(off.aws, "--contact").aws)).toEqual(BOTH);
    });

    it("--off takes only itself out of rules that were changed by hand", () => {
      const changed = other((a) => {
        const rules = a.replies.sets["crawl-mail"]!;
        const named = (name: string) => rules.find((r) => r.Name === name)!;
        Object.assign(named("crawl-contact"), {
          ...{ Recipients: ["help@wickwardens.com", "Info@Wickwardens.com"], TlsPolicy: "Require" },
        });
        named("crawl-replies").Recipients = [INFO, REPLIES];
        rules.push({ Name: "theirs", Recipients: ["other.test", ".wickwardens.com"] });
      }, run(ready, "--contact").aws);
      const off = run(changed, "--contact", "--off");
      expect(off.ok).toBe(true);
      expect(rulesOf(off.aws)).toEqual({
        ...{ ...ANSWERS, "crawl-contact": ["help@wickwardens.com"] },
        theirs: ["other.test", ".wickwardens.com"],
      });
      const rule = off.aws.replies.sets["crawl-mail"]!.find((r) => r.Name === "crawl-contact");
      expect(rule).toMatchObject({ TlsPolicy: "Require", ScanEnabled: true });
      expect(run(off.aws, "--contact", "--off").aws.changes).toEqual([]);
    });

    it("--off does not claim success while another way in is left", () => {
      const on = run(ready, "--contact").aws;
      const change = (name: string, Recipients: string[], Enabled = true) =>
        other((a) => {
          const rules = a.replies.sets["crawl-mail"]!;
          const rule = rules.find((r) => r.Name === name);
          if (rule) Object.assign(rule, { Recipients, Enabled });
          else rules.push({ Name: name, Recipients, Enabled } as Rule);
        }, on);
      for (const [aws, words] of [
        [
          change("crawl-replies", [REPLIES, "wickwardens.com"]),
          "crawl-replies takes wickwardens.com",
        ],
        [change("crawl-contact", [INFO, "Wickwardens.com"]), "crawl-contact takes wickwardens.com"],
        [change("crawl-replies", []), "crawl-replies has no recipients"],
        [change("crawl-contact", []), "crawl-contact has no recipients"],
        [change("theirs", [INFO]), `theirs takes ${INFO}`],
      ] as const) {
        const { ok, said, aws: after } = run(aws, "--contact", "--off");
        expect(ok, words).toBe(false);
        expect(said).toContain(words);
        expect(said).not.toContain("are refused from now on");
        // Nobody else's rule is touched, and --check says the same.
        expect(rulesOf(after).theirs).toEqual(rulesOf(aws).theirs);
        if (!rulesOf(after)["crawl-contact"]) {
          expect(run(after, "--check").said).toContain(`mail to ${INFO}: still taken: the rule`);
        }
      }
      // One that is switched off takes nothing.
      expect(run(change("theirs", [INFO], false), "--contact", "--off").ok).toBe(true);
    });

    it("--check does not pass off a part of the mails as all of them", () => {
      const filled = (held: number, inbox: number) =>
        other((a) => {
          const objects: Record<string, string> = {};
          for (let i = 0; i < held; i++) objects[`${HELD}spam/${i}`] = "";
          for (let i = 0; i < inbox; i++) objects[`${PUBLIC_INBOX}${i}`] = "";
          a.replies.bucket!.objects = objects;
        });
      const few = run(filled(99, 2), "--check").said;
      expect(few).toContain("mails held back: 99 (");
      expect(few).toContain("mails to be picked up: 2 (");
      const many = run(filled(150, 120), "--check").said;
      expect(many).toContain("mails held back: 100 or more (");
      expect(many).toContain("mails to be picked up: 100 or more (");
    });

    it("stops before any change where something is missing or not ours", () => {
      const foreign = { ...SITE_MX, ResourceRecords: [{ Value: "10 mail.other.test" }] };
      const before = untouched();
      Object.assign(before.replies, { active: "theirs", sets: { theirs: [] } });
      const shared = run(before, "--shared-rule-set").aws;
      const all = other(
        (a) => a.replies.sets.theirs!.push({ Name: "all", Recipients: [] }),
        shared,
      );
      for (const [aws, words, ...more] of [
        [other((a) => (a.arn = "arn:aws:iam::123456789012:user/crawl-agent")), "admin session"],
        [other((a) => a.zones.ZNEW.records.push(foreign)), "says something else"],
        [other((a) => (a.replies.site = null)), "run setup_domain.py first"],
        [other((a) => (a.replies.site = { VerifiedForSendingStatus: true })), "project tag"],
        [other((a) => (a.settings.SITE_URL = "https://old.test/play/")), "setup_domain.py first"],
        [other((a) => (a.replies.active = null)), "without --contact first"],
        [other((a) => (a.replies.release = { busy: false })), "publish the release"],
        [other((a) => (a.replies.release = null)), "does not answer"],
        [untouched(), "without --contact first"],
        [shared, "--shared-rule-set"],
        [all, "has no recipients", "--shared-rule-set"],
      ] as const) {
        const { ok, said, aws: after } = run(aws, "--contact", ...more);
        expect(ok, words).toBe(false);
        expect(said).toContain(words);
        expect(after.changes, words).toEqual([]);
      }
      const old = other((a) => (a.replies.release = { busy: false }));
      expect(run(old, "--check").said).toContain(
        `live release knows ${INFO}: NO, publish it first`,
      );
      expect(run(shared, "--contact", "--shared-rule-set").ok).toBe(true);
    });

    it("goes on in the next run wherever it breaks off", () => {
      for (const fail of [
        "s3api put-bucket-policy",
        "ses create-receipt-rule",
        "route53 change-resource-record-sets",
        "route53 wait",
        "sesv2 send-email",
      ]) {
        const broken = run({ ...ready, fail }, "--contact");
        expect(broken.ok, fail).toBe(false);
        expect(run({ ...broken.aws, fail: undefined }, "--contact").ok, fail).toBe(true);
      }
    });
  });

  describe("answering as the public address", () => {
    const INFO = "info@wickwardens.com";
    const ROLE = "crawl-pass-account";
    let ready: Aws;
    beforeEach(() => (ready = run(run(untouched()).aws, "--contact").aws));
    const other = (change: (aws: Aws) => void): Aws => {
      const aws = structuredClone(ready);
      change(aws);
      return aws;
    };

    it("gives the right to send as that address alone, and nothing else changes", () => {
      expect(run(ready, "--check").said).toContain(`may answer as ${INFO}: no: run this with`);
      const { ok, said, aws } = run(ready, "--answer");
      expect(said).toContain("Done.");
      expect(ok).toBe(true);
      // No receipt rule, no DNS record, no mail.
      expect(aws.changes).toEqual([
        ...["iam put-role-policy", "ssm put-parameter", "lambda update-function-configuration"],
      ]);
      expect(aws.settings).toEqual({ ...ready.settings, ANSWER_FROM: INFO });
      expect(aws.replies.answers).toBe(INFO);
      expect(aws.policies[ROLE]).toEqual(ready.policies[ROLE]);
      const ses = "arn:aws:ses:eu-central-1:123456789012";
      expect(aws.policies[`${ROLE} answers`]).toEqual({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: ["ses:SendEmail", "ses:SendRawEmail"],
            Resource: [
              `${ses}:identity/wickwardens.com`,
              `${ses}:configuration-set/crawl-invitations`,
            ],
            Condition: { StringEquals: { "ses:FromAddress": INFO } },
          },
        ],
      });
      expect(run(aws, "--check").said).toContain(`may answer as ${INFO}: yes\n`);
      for (const again of [["--answer"], []]) expect(run(aws, ...again).aws.changes).toEqual([]);
    });

    it("has the bucket delete the texts also where it was set up before there were any", () => {
      const before = other((a) => {
        const set = "put-bucket-lifecycle-configuration";
        a.replies.bucket![set] = (a.replies.bucket![set] as string).replace("talks/", "older/");
      });
      const { aws } = run(before, "--answer");
      expect(aws.changes[0]).toBe("s3api put-bucket-lifecycle-configuration");
      expect(aws.replies.bucket).toEqual(ready.replies.bucket);
    });

    it("is taken back with --off, and mails still arrive", () => {
      expect(run(ready, "--answer", "--off").aws.changes).toEqual([]);
      const on = run(ready, "--answer").aws;
      const off = run(on, "--answer", "--off");
      expect(off.ok).toBe(true);
      expect(off.aws.settings).toEqual(ready.settings);
      expect(off.aws.policies).toEqual(ready.policies);
      expect(off.aws.replies).toEqual({ ...ready.replies, answers: "off" });
      const back = run(off.aws, "--answer").aws;
      expect(back.settings).toEqual(on.settings);
    });

    it("stops before any change where something is missing or not ours", () => {
      for (const [aws, words] of [
        [other((a) => (a.arn = "arn:aws:iam::123456789012:user/crawl-agent")), "admin session"],
        [other((a) => delete a.settings.MAIL_BUCKET), "without --answer first"],
        [other((a) => (a.replies.site = null)), "run setup_domain.py first"],
        [other((a) => (a.replies.site = { VerifiedForSendingStatus: true })), "project tag"],
        [other((a) => (a.settings.MAIL_CONFIGURATION_SET = "x")), "another configuration set"],
        // The one that is live when this is written.
        [
          other((a) => (a.replies.release = { busy: false, publicMail: true })),
          "publish the release",
        ],
        [other((a) => (a.replies.release = null)), "does not answer"],
      ] as const) {
        const { ok, said, aws: after } = run(aws, "--answer");
        expect(ok, words).toBe(false);
        expect(said).toContain(words);
        expect(after.changes, words).toEqual([]);
      }
      expect(run(ready, "--answer", "--contact").ok).toBe(false);
    });

    it("offers nothing that is not allowed, wherever it breaks off, and goes on", () => {
      for (const fail of ["iam put-role-policy", "ssm put-parameter"]) {
        const broken = run({ ...ready, fail }, "--answer");
        expect(broken.ok, fail).toBe(false);
        expect(broken.aws.settings, fail).toEqual(ready.settings);
        expect(run({ ...broken.aws, fail: undefined }, "--answer").ok, fail).toBe(true);
      }
      const on = run(ready, "--answer").aws;
      const broken = run({ ...on, fail: "iam delete-role-policy" }, "--answer", "--off");
      expect(broken.ok).toBe(false);
      expect(broken.aws.settings).toEqual(ready.settings);
    });
  });

  it("is kept by create.py, which writes all settings anew", () => {
    const program = [
      "import json, sys",
      `sys.path.insert(0, ${JSON.stringify(here("."))})`,
      "sys.dont_write_bytecode = True",
      "from create import answer_settings, reply_settings",
      `print(json.dumps([reply_settings(d) for d in (None, "off", "${REPLIES}")]`,
      '  + [answer_settings(a) for a in (None, "off", "info@x.test")]))',
    ].join("\n");
    const MAIL_BUCKET = "crawl-mail-couchcrawl";
    expect(JSON.parse(execFileSync("python3", ["-c", program], { encoding: "utf8" }))).toEqual([
      {},
      { MAIL_BUCKET },
      { MAIL_BUCKET, REPLY_DOMAIN: REPLIES },
      ...[{}, {}, { ANSWER_FROM: "info@x.test" }],
    ]);
  });
});
