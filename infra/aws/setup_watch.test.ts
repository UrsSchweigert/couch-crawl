/** The owner's script for the backup and the alarm, against a stand-in for the AWS CLI. */
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { emptyData, encodeData } from "../../services/account/src/database";
import { BEAT } from "../../services/account/src/watch";

const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
const ADDRESS = "boss@example.test";
const CUSTOMER = "lead@example.test";
const COPY = "crawl-account-rehearsal";
const COPY_ID = "/crawl/backup-rehearsal-table";

const item = (pk: string, data: Buffer) => ({
  ...{ pk: { S: pk }, version: { N: "3" } },
  data: { B: data.toString("base64") },
});
type Item = ReturnType<typeof item>;
interface Table {
  status: string;
  id?: string;
  from?: string;
  items: Record<string, Item>;
}
const bookings = (): Buffer => {
  const data = emptyData();
  data.accounts.set(CUSTOMER, { email: CUSTOMER, credits: {}, created: 1 } as never);
  return gzipSync(encodeData(data));
};
const untouched = () => ({
  arn: "arn:aws:iam::123456789012:root",
  watch: {
    /** What the live service writes into its log. */
    says: BEAT,
    parameters: { "/crawl/operator-emails": ADDRESS } as Record<string, string>,
    tables: {
      "crawl-account": {
        status: "ACTIVE",
        items: {
          state: item("state", bookings()),
          "invoice:1": item("invoice:1", Buffer.from("a document")),
        },
      },
    } as Record<string, Table>,
    /** What comes out of the backup otherwise than it went in. */
    damage: {} as Record<string, Item | null>,
    backup: false,
    topic: null as Record<string, string> | null,
    filters: [] as Record<string, unknown>[],
    alarm: null as Record<string, unknown> | null,
    published: "",
    /** How often somebody has asked for the count. */
    looks: 0,
  },
  changes: [] as string[],
  fail: undefined as string | undefined,
  /** The call after which the script is killed. */
  dies: undefined as string | undefined,
});
type Aws = ReturnType<typeof untouched>;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "crawl-watch-"));
  copyFileSync(here("./test/aws"), join(dir, "aws"));
  chmodSync(join(dir, "aws"), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true }));

function run(aws: Aws, ...args: string[]) {
  const file = join(dir, "state.json");
  writeFileSync(file, JSON.stringify({ ...aws, changes: [] }));
  const { status, stdout, stderr } = spawnSync(
    "python3",
    ["-I", here("./setup_watch.py"), ...args],
    {
      env: { PATH: `${dir}:${process.env.PATH}`, FAKE_AWS: file, CRAWL_POLL: "0", TMPDIR: dir },
      encoding: "utf8",
    },
  );
  const said = stdout + stderr;
  for (const secret of [ADDRESS, CUSTOMER, "123456789012", "Traceback"]) {
    expect(said).not.toContain(secret);
  }
  return { ok: status === 0, said, aws: JSON.parse(readFileSync(file, "utf8")) as Aws };
}

describe("the backup and the alarm", { timeout: 60_000 }, () => {
  it("only looks with --check", () => {
    const { ok, said, aws } = run(untouched(), "--check");
    expect(ok).toBe(true);
    expect(aws.changes).toEqual([]);
    expect(said).toContain("backup of the account table: off\n");
    expect(said).toContain("signs of life: yes\n");
    expect(said).toContain("alarm: not there\n");
    expect(said).not.toContain("cannot tell");
  });

  it("switches both on, rehearses the backup and leaves only one table", () => {
    const { ok, said, aws } = run(untouched());
    expect(said).toContain("Done. 0 of 1 addresses are confirmed.");
    expect(said).toContain('press "Confirm subscription"');
    expect(said).toContain("1 invoice documents are the same");
    expect(ok).toBe(true);
    const { watch } = aws;
    expect(watch.backup).toBe(true);
    expect(watch.tables).toEqual(untouched().watch.tables);
    expect(watch.topic).toEqual({ [ADDRESS]: "PendingConfirmation" });
    expect(watch.parameters["/crawl/backup-rehearsed"]).toMatch(/^\d{4}-\d\d-\d\d$/);
    // The words of the program, or the alarm would never be quiet.
    expect(watch.filters[0]!.filterPattern).toBe(`"${BEAT}"`);
    const alarm = watch.alarm!;
    expect(alarm).toMatchObject({
      ...{ "treat-missing-data": "breaching", "comparison-operator": "LessThanThreshold" },
      ...{ "evaluation-periods": "8", "datapoints-to-alarm": "8" },
    });
    expect(alarm["alarm-actions"]).toBe(alarm["ok-actions"]);
    // As much as AWS takes.
    expect(String(alarm["alarm-description"]).length).toBeLessThan(1024);
    // Nobody is given a right.
    expect(aws.changes.filter((name) => name.startsWith("iam"))).toEqual([]);

    // Once more: nothing is made twice, and nobody who has confirmed is asked again.
    watch.topic![ADDRESS] = "arn:aws:sns:confirmed";
    const again = run(aws);
    expect(again.ok).toBe(true);
    expect(again.said).toContain("1 of 1 addresses are confirmed");
    expect(again.aws.changes).toEqual(["logs put-metric-filter", "cloudwatch put-metric-alarm"]);
    expect(run(aws, "--check").said).toContain("addresses for the alarm: 1 of 1 confirmed");
    expect(run(aws, "--sample").aws.watch.published).toContain("nothing is wrong");
    expect(run(aws, "--rehearse").aws.changes).toContain("dynamodb restore-table-to-point-in-time");

    const off = run(aws, "--off").aws.watch;
    expect([off.alarm, off.filters, off.topic, off.backup]).toEqual([null, [], null, true]);

    // On again: the count from before proves nothing, so it waits for a new one.
    const back = run({ ...aws, watch: off });
    expect(back.ok).toBe(true);
    expect(back.aws.watch.looks).toBe(off.looks + 3);
    expect(back.aws.watch.alarm).not.toBeNull();
  });

  it("makes the backup also before the release, and says that the alarm is missing", () => {
    const aws = untouched();
    aws.watch.says = "something else";
    const { ok, said, aws: after } = run(aws);
    expect(ok).toBe(false);
    expect(said).toContain("the alarm is NOT there");
    expect(after.watch.backup).toBe(true);
    expect(after.watch.parameters["/crawl/backup-rehearsed"]).toBeDefined();
    expect(after.watch.alarm).toBeNull();
  });

  it("says so if the backup is no good, and deletes the copy all the same", () => {
    for (const damage of [
      { state: null },
      { state: item("state", gzipSync("{}")) },
      { "invoice:1": item("invoice:1", Buffer.from("another")) },
    ]) {
      const aws = untouched();
      aws.watch.damage = damage;
      const { ok, said, aws: after } = run(aws);
      expect(ok).toBe(false);
      expect(said).toContain("the backup is NOT good");
      expect(Object.keys(after.watch.tables)).toEqual(["crawl-account"]);
      expect(after.watch.parameters["/crawl/backup-rehearsed"]).toBeUndefined();
    }
  });

  it("clears away a copy that was left, but no table that is not ours", () => {
    const left = untouched();
    left.watch.tables[COPY] = { status: "CREATING", from: "crawl-account", items: {} };
    expect(run(left, "--check").said).toContain(`${COPY} IS THERE, with customer data`);
    expect(run(untouched(), "--check").said).toContain("second table of a rehearsal: none");
    // Also if there is nothing to rehearse any more, and if it is taken away.
    left.watch.parameters["/crawl/backup-rehearsed"] = "2027-01-01";
    for (const option of [[], ["--off"]]) {
      const { ok, aws } = run(left, ...option);
      expect(ok).toBe(true);
      expect(Object.keys(aws.watch.tables)).toEqual(["crawl-account"]);
      expect(aws.changes).not.toContain("dynamodb restore-table-to-point-in-time");
    }
    // Without a note, with the note of an earlier copy, and restored from another table.
    for (const [note, table] of [
      [undefined, { status: "ACTIVE", items: {} }],
      ["an earlier one", { status: "ACTIVE", id: "another", items: {} }],
      [undefined, { status: "CREATING", from: "other-table", items: {} }],
    ] as [string | undefined, Table][]) {
      const other = untouched();
      other.watch.tables[COPY] = table;
      if (note) other.watch.parameters[COPY_ID] = note;
      for (const option of [[], ["--rehearse"], ["--off"]]) {
        const { ok, said, aws } = run(other, ...option, "--profile", "my admin");
        expect(ok).toBe(false);
        expect(said).toContain("cannot tell whether it made the table");
        expect(said).toContain("made at 2027-01-01T10:00:00+01:00");
        expect(said).toContain(
          `aws dynamodb delete-table --table-name ${COPY} --region eu-central-1 --profile 'my admin' --no-cli-pager\n`,
        );
        expect(aws.watch.tables[COPY]).toBeDefined();
        expect(aws.changes).toEqual([]);
      }
      const look = run(other, "--check");
      expect(look.said).toContain("leaves it alone");
      expect(look.said).not.toContain("it deletes it");
      expect(look.aws.changes).toEqual([]);
    }
  });

  it("knows its copy again after it was killed during the restore", () => {
    const killed = run({ ...untouched(), dies: "ssm put-parameter" });
    expect(killed.ok).toBe(false);
    const { watch } = killed.aws;
    expect(watch.parameters[COPY_ID]).toBe(watch.tables[COPY]!.id);
    // Still being restored, and long finished: then only the note tells whose it is.
    for (const status of ["CREATING", "ACTIVE"]) {
      watch.tables[COPY]!.status = status;
      const next = run({ ...killed.aws, dies: undefined });
      expect(next.said).toContain("the second table is deleted");
      expect(next.ok).toBe(true);
      expect(Object.keys(next.aws.watch.tables)).toEqual(["crawl-account"]);
      expect(next.aws.watch.parameters["/crawl/backup-rehearsed"]).toBeDefined();
    }
  });

  it("knows it also without the note, as long as AWS names the source", () => {
    const killed = run({ ...untouched(), dies: "dynamodb restore-table-to-point-in-time" });
    expect(killed.aws.watch.tables[COPY]).toBeDefined();
    expect(killed.aws.watch.parameters[COPY_ID]).toBeUndefined();
    expect(run({ ...killed.aws, dies: undefined }).ok).toBe(true);
    // Killed once more while it clears away: by then the note is made.
    const twice = run({ ...killed.aws, dies: "ssm put-parameter" });
    twice.aws.watch.tables[COPY]!.status = "ACTIVE";
    expect(run({ ...twice.aws, dies: undefined }).ok).toBe(true);
  });

  it("leaves no copy behind if the note cannot be made", () => {
    const { ok, said, aws } = run({ ...untouched(), fail: "ssm put-parameter" });
    expect(ok).toBe(false);
    expect(said).toContain("ssm put-parameter failed");
    expect(Object.keys(aws.watch.tables)).toEqual(["crawl-account"]);
  });

  it("does nothing as crawl-agent", () => {
    const { ok, aws } = run({ ...untouched(), arn: "arn:aws:iam::123456789012:user/crawl-agent" });
    expect(ok).toBe(false);
    expect(aws.changes).toEqual([]);
  });
});
