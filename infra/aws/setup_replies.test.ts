/** The owner's script for received mails, against the stand-in for the AWS CLI. */
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HELD, INBOX, KEPT } from "../../services/account/src/mails";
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
  settings: { ACCOUNT_SECRET: SECRET, MAIL_FROM: "x" } as Record<string, string>,
  replies: {
    bucket: null as Record<string, unknown> | null,
    active: null as string | null,
    sets: {} as Record<string, Rule[]>,
    parameter: null as string | null,
    /** Mails reach the bucket. */
    delivers: true,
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
  chmodSync(join(dir, "aws"), 0o755);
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
      [KEPT, MAIL_DAYS],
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

  it("is kept by create.py, which writes all settings anew", () => {
    const program = [
      "import json, sys",
      `sys.path.insert(0, ${JSON.stringify(here("."))})`,
      "sys.dont_write_bytecode = True",
      "from create import reply_settings",
      `print(json.dumps([reply_settings(d) for d in (None, "off", "${REPLIES}")]))`,
    ].join("\n");
    const MAIL_BUCKET = "crawl-mail-couchcrawl";
    expect(JSON.parse(execFileSync("python3", ["-c", program], { encoding: "utf8" }))).toEqual([
      {},
      { MAIL_BUCKET },
      { MAIL_BUCKET, REPLY_DOMAIN: REPLIES },
    ]);
  });
});
