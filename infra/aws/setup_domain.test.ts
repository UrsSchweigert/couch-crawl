import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NEW_SITE } from "../../apps/admin/src/config";

const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
const OLD_SITE = "couchcrawl.derschweigert.de";
const SECRET = "a-secret-that-nobody-may-see";

const untouched = () => ({
  arn: "arn:aws:iam::123456789012:root",
  zones: {
    ZOLD: { name: "derschweigert.de.", records: [] as DnsRecord[] },
    ZNEW: { name: "wickwardens.com.", records: [] as DnsRecord[] },
  },
  identity: null as unknown,
  certificates: [] as unknown[],
  distribution: {
    Comment: "crawl",
    Aliases: { Quantity: 1, Items: [OLD_SITE] },
    DefaultRootObject: "index.html",
    DefaultCacheBehavior: { TargetOriginId: "web", Compress: true },
    ViewerCertificate: { ACMCertificateArn: "arn:cert:old" },
  } as Record<string, unknown>,
  functions: {} as Record<string, { comment: string; code: string }>,
  policies: {} as Record<string, unknown>,
  cors: {
    "crawl-start": { AllowOrigins: [`https://${OLD_SITE}`], AllowMethods: ["POST"] },
    "crawl-account": { AllowOrigins: [`https://${OLD_SITE}`], MaxAge: 600 },
  } as Record<string, { AllowOrigins: string[]; MaxAge?: number }>,
  settings: {
    ACCOUNT_SECRET: SECRET,
    SITE_URL: `https://${OLD_SITE}/play/`,
    ACCOUNT_PAGE: `https://${OLD_SITE}/admin/account.html`,
    MAIL_FROM: `Wickwardens <invite@${OLD_SITE}>`,
  } as Record<string, string>,
  site: null as string | null,
  domainFile: null as string | null,
  /** The live release knows the address. */
  released: true,
  server: "stopped",
  /** The game server answers at its new name. */
  knows: false,
  players: 0,
  changes: [] as string[],
  fail: undefined as string | undefined,
});
interface DnsRecord {
  Name: string;
  Type: string;
  ResourceRecords?: { Value: string }[];
}
type Aws = ReturnType<typeof untouched>;

let dir: string;
let file: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "crawl-domain-"));
  file = join(dir, "state.json");
  copyFileSync(here("./test/aws"), join(dir, "aws"));
  // The site and the game server, as far as they are there.
  writeFileSync(
    join(dir, "curl"),
    `#!/usr/bin/env node
const s = JSON.parse(require("fs").readFileSync(process.env.FAKE_AWS));
const url = process.argv.at(-1);
if (url === "https://${NEW_SITE}/address.txt" && s.released &&
  s.distribution.Aliases.Items.includes("${NEW_SITE}")) console.log("${NEW_SITE}");
else if (url === "https://game.${NEW_SITE}/health" && s.server === "running" && s.knows)
  console.log(JSON.stringify({ idleSeconds: 0, players: s.players }));
else process.exit(22);
`,
  );
  for (const name of ["aws", "curl"]) chmodSync(join(dir, name), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true }));

const state = (): Aws => JSON.parse(readFileSync(file, "utf8")) as Aws;

function run(aws: Aws, ...args: string[]) {
  writeFileSync(file, JSON.stringify({ ...aws, changes: [] }));
  const { status, stdout, stderr } = spawnSync(
    "python3",
    ["-I", here("./setup_domain.py"), ...args],
    {
      env: { PATH: `${dir}:${process.env.PATH}`, FAKE_AWS: file, CRAWL_POLL: "0", TMPDIR: dir },
      encoding: "utf8",
    },
  );
  expect(stdout + stderr).not.toContain(SECRET);
  expect(stdout + stderr).not.toContain("123456789012");
  expect(stderr).not.toContain("Traceback");
  return { ok: status === 0, said: stdout + stderr, aws: state() };
}

/** What an old visitor meets: the old address serves by itself, and mails lead there. */
function expectOldAddressToWork(aws: Aws): void {
  expect((aws.distribution.Aliases as { Items: string[] }).Items).toContain(OLD_SITE);
  expect(aws.functions.LIVE?.code ?? "").not.toContain(OLD_SITE);
  expect(aws.settings).toEqual(untouched().settings);
  for (const { AllowOrigins } of Object.values(aws.cors)) {
    expect(AllowOrigins).toContain(`https://${OLD_SITE}`);
  }
  expect(aws.site).toBeNull();
}

// Each run starts some fifty small programs.
describe("the switch to the new address", { timeout: 60_000 }, () => {
  it("only looks with --check", () => {
    const { ok, said, aws } = run(untouched(), "--check");
    expect(ok).toBe(true);
    expect(aws.changes).toEqual([]);
    expect(said).toContain("switched: no");
    expect(said).not.toContain("cannot tell");
  });

  it("does everything in one run after the release", () => {
    const { ok, said, aws } = run(untouched());
    expect(said).toContain("Done.");
    expect(ok).toBe(true);
    expect(aws.settings).toEqual({
      ACCOUNT_SECRET: SECRET,
      SITE_URL: `https://${NEW_SITE}/play/`,
      ACCOUNT_PAGE: `https://${NEW_SITE}/admin/account.html`,
      MAIL_FROM: expect.stringContaining(`<invite@${NEW_SITE}>`) as string,
    });
    expect(aws.distribution).toMatchObject({
      Comment: "crawl",
      Aliases: { Quantity: 3, Items: [OLD_SITE, NEW_SITE, `www.${NEW_SITE}`] },
      DefaultCacheBehavior: { TargetOriginId: "web", Compress: true },
      ViewerCertificate: { ACMCertificateArn: "arn:cert:new" },
    });
    expect(aws.cors["crawl-account"]).toEqual({
      AllowOrigins: [`https://${OLD_SITE}`, `https://${NEW_SITE}`],
      MaxAge: 600,
    });
    expect(aws.functions.LIVE!.code).toContain(`www.${NEW_SITE} ${OLD_SITE}`);
    expect(aws.domainFile).toBe(`NEW_SITE=${NEW_SITE}\nNEW_ZONE_ID=ZNEW\n`);
    expect(aws.site).toBe(NEW_SITE);
    const names = aws.zones.ZNEW.records.map((r) => `${r.Type} ${r.Name}`);
    expect(names).toEqual(
      expect.arrayContaining([
        "TXT wickwardens.com.",
        "TXT _dmarc.wickwardens.com.",
        "MX mail.wickwardens.com.",
        "CNAME t1._domainkey.wickwardens.com.",
        "A wickwardens.com.",
        "AAAA www.wickwardens.com.",
        "A game.wickwardens.com.",
      ]),
    );
    // Only the certificate's check goes into the owner's other zone.
    expect(aws.zones.ZOLD.records.map((r) => r.Name)).toEqual([`_check.${OLD_SITE}.`]);
  });

  it("changes nothing when it runs once more, and --check agrees", () => {
    const first = run(untouched()).aws;
    // The server has taken a real address since.
    const game = first.zones.ZNEW.records.find((r) => r.Name === "game.wickwardens.com.")!;
    game.ResourceRecords = [{ Value: "198.51.100.4" }];
    const again = run(first);
    expect(again.ok).toBe(true);
    expect(again.aws.changes).toEqual([]);
    const { said } = run(first, "--check");
    expect(said).toContain("switched: yes");
    expect(said).toContain(`old address leads to the new one: yes`);
    expect(said).toContain("DNS: there");
  });

  it("prepares before the release, and switches in a second run after it", () => {
    const early = run({ ...untouched(), released: false });
    expect(early.ok).toBe(false);
    expect(early.said).toContain("publish the release");
    expectOldAddressToWork(early.aws);
    expect(early.aws.server).toBe("stopped");
    const late = run({ ...early.aws, released: true });
    expect(late.ok).toBe(true);
    expect(late.aws.site).toBe(NEW_SITE);
  });

  it("waits for a game server that knows only its first name, and for players", () => {
    const old = run({ ...untouched(), server: "running" });
    expect(old.said).toContain("settings from before");
    expectOldAddressToWork(old.aws);
    const busy = run({ ...untouched(), server: "running", knows: true, players: 4 });
    expect(busy.said).toContain("4 players");
    expectOldAddressToWork(busy.aws);
  });

  it("stops before any change if a record of the name says something else", () => {
    const aws = untouched();
    const Name = `${NEW_SITE}.`;
    aws.zones.ZNEW.records = [{ Name, Type: "TXT", ResourceRecords: [{ Value: '"other"' }] }];
    const { ok, said, aws: after } = run(aws);
    expect(ok).toBe(false);
    expect(said).toContain("says something else");
    expect(after.changes).toEqual([]);
  });

  it("leaves the old address working wherever it breaks off", () => {
    for (const fail of [
      "acm request-certificate",
      "cloudfront update-distribution",
      "iam put-role-policy",
      "s3api put-object",
      "ec2 start-instances",
    ]) {
      const broken = run({ ...untouched(), fail });
      expect(broken.ok, fail).toBe(false);
      expectOldAddressToWork(broken.aws);
    }
    // In the middle of the switch: mails lead to the new address, the old one still serves too.
    const { ok, aws } = run({ ...untouched(), fail: "cloudfront update-function" });
    expect(ok).toBe(false);
    expect(aws.settings.SITE_URL).toContain(NEW_SITE);
    expect(aws.functions.LIVE!.code).not.toContain(OLD_SITE);
    expect(run({ ...aws, fail: undefined }).aws.functions.LIVE!.code).toContain(OLD_SITE);
  });

  it("goes back: the old address stands for itself, the new one keeps working", () => {
    const { ok, aws } = run(run(untouched()).aws, "--back");
    expect(ok).toBe(true);
    expect(aws.settings).toEqual(untouched().settings);
    expect(aws.functions.LIVE!.code).not.toContain(OLD_SITE);
    expect((aws.distribution.Aliases as { Items: string[] }).Items).toContain(NEW_SITE);
    expect(aws.site).toBeNull();
    expect(run(aws).aws.site).toBe(NEW_SITE);
  });
});

describe("the redirect", () => {
  type Value = { value: string; multiValue?: Value[] };
  const code = readFileSync(here("./redirect.js"), "utf8")
    .replace("@SITE@", NEW_SITE)
    .replace("@OTHERS@", `www.${NEW_SITE} ${OLD_SITE}`);
  const handler = new Function(`${code}; return handler;`)() as (event: unknown) => {
    statusCode?: number;
    headers: { location?: Value };
  };
  const go = (host: string, uri: string, querystring: Record<string, Value> = {}) =>
    handler({ request: { uri, querystring, headers: { host: { value: host } } } });

  it("keeps the path and the query", () => {
    const answer = go(OLD_SITE, "/play/", {
      code: { value: "AB%20C" },
      online: { value: "" },
      x: { value: "1", multiValue: [{ value: "1" }, { value: "2" }] },
    });
    expect(answer.statusCode).toBe(301);
    expect(answer.headers.location!.value).toBe(
      `https://${NEW_SITE}/play/?code=AB%20C&online&x=1&x=2`,
    );
    expect(go(`www.${NEW_SITE}`, "/").headers.location!.value).toBe(`https://${NEW_SITE}/`);
  });

  it("lets the address itself through", () => {
    expect(go(NEW_SITE, "/play/").statusCode).toBeUndefined();
  });
});

describe("one address in every file", () => {
  it("is the same", () => {
    const text = (name: string): string => readFileSync(here(name), "utf8");
    expect(text("./address.txt").trim()).toBe(NEW_SITE);
    expect(text("./setup_domain.py")).toContain(`NEW = "${NEW_SITE}"`);
    expect(text("./create.py")).toContain(`NEW_SITE = "${NEW_SITE}"`);
  });
});

describe("the game's names when the server stops", () => {
  function parked(second: string): string {
    writeFileSync(join(dir, "aws"), `#!/bin/sh\necho "$@" >> "${dir}/calls"\n`);
    writeFileSync(join(dir, "env"), `ZONE_ID=ZOLD\nSITE=${OLD_SITE}\n`);
    writeFileSync(join(dir, "domain.env"), second);
    execFileSync("bash", [here("./server/crawl-park")], {
      env: { PATH: `${dir}:${process.env.PATH}`, CRAWL_ETC: dir },
    });
    return readFileSync(join(dir, "calls"), "utf8");
  }
  it("are given up, the second only once there is one", () => {
    expect(parked("").match(/game\.[a-z.]+/g)).toEqual([`game.${OLD_SITE}`]);
    rmSync(join(dir, "calls"));
    const both = parked(`NEW_SITE=${NEW_SITE}\nNEW_ZONE_ID=ZNEW\n`);
    expect(both.match(/game\.[a-z.]+/g)).toEqual([`game.${NEW_SITE}`, `game.${OLD_SITE}`]);
    expect(both).toContain("--hosted-zone-id ZNEW");
  });
});
