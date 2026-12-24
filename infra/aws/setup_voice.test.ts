/** The owner's script for voice chat, against the stand-in for the AWS CLI. */
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
const SETTING = "settings/voice.env";
const base64 = (text: string): string => Buffer.from(text).toString("base64");

let dir: string;
let file: string;

/** The released server program, with or without voice. */
function program(knows: boolean): string {
  const from = join(dir, `program-${knows}`);
  mkdirSync(from, { recursive: true });
  writeFileSync(join(from, knows ? "voice.sh" : "setup.sh"), "");
  return execFileSync("tar", ["-cz", "-C", from, "."]).toString("base64");
}

const untouched = () => ({
  arn: "arn:aws:iam::123456789012:root",
  zones: {
    ZNEW: {
      name: "wickwardens.com.",
      records: [] as { Name: string; Type: string; ResourceRecords: { Value: string }[] }[],
    },
  },
  server: "stopped",
  players: 0,
  idleSeconds: 900,
  voice: {
    objects: {
      "server.tar.gz": program(true),
      "secrets/domain.env": base64("NEW_SITE=wickwardens.com\nNEW_ZONE_ID=ZNEW\n"),
    } as Record<string, string>,
    ports: [
      ["tcp", 80],
      ["tcp", 443],
    ] as [string, number][],
    /** The game server that runs offers voice. */
    offered: false,
    /** It would, after a start with the setting. */
    works: true,
    /** It is stopping by the time its state is asked for a second time. */
    stopsMeanwhile: false,
    relay: true,
    /** Port 7881 can be reached from here. */
    direct: true,
  },
  changes: [] as string[],
  fail: undefined as string | undefined,
});
type Aws = ReturnType<typeof untouched>;
const other = (change: (aws: Aws) => void): Aws => {
  const aws = untouched();
  change(aws);
  return aws;
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "crawl-voice-setup-"));
  file = join(dir, "state.json");
  copyFileSync(here("./test/aws"), join(dir, "aws"));
  // The game server and its media server, as curl sees them.
  writeFileSync(
    join(dir, "curl"),
    `#!/usr/bin/env node
const { server, players, idleSeconds, voice } = JSON.parse(require("fs").readFileSync(process.env.FAKE_AWS));
const url = process.argv.at(-1);
const say = (text, code = 0) => { process.stdout.write(text); process.exit(code); };
if (server !== "running") say(url.includes("rtc") ? "000" : url.endsWith("/health") || url.endsWith("/voice") ? "" : "0", 7);
if (url === "https://game.wickwardens.com/health") say(JSON.stringify({ idleSeconds, players }));
if (url === "https://game.wickwardens.com/voice") say(JSON.stringify({ voice: voice.offered }));
if (url === "https://game.wickwardens.com/rtc/validate") say(voice.offered ? "401" : "404");
if (url === "https://voice.wickwardens.com/") voice.relay ? say("000 0.08", 28) : say("000 0", 35);
if (url === "http://game.wickwardens.com:7881/") voice.direct ? say("0.02", 56) : say("0", 28);
process.exit(6);
`,
  );
  for (const name of ["aws", "curl"]) chmodSync(join(dir, name), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true }));

function run(aws: Aws, ...args: string[]) {
  writeFileSync(file, JSON.stringify({ ...aws, changes: [] }));
  const { status, stdout, stderr } = spawnSync(
    "python3",
    ["-I", here("./setup_voice.py"), ...args],
    {
      env: { PATH: `${dir}:${process.env.PATH}`, FAKE_AWS: file, CRAWL_POLL: "0", TMPDIR: dir },
      encoding: "utf8",
    },
  );
  const said = stdout + stderr;
  expect(said).not.toContain("123456789012");
  expect(said).not.toContain("Traceback");
  return { ok: status === 0, said, aws: JSON.parse(readFileSync(file, "utf8")) as Aws };
}

// Each run starts many small programs.
describe("switching voice chat on", { timeout: 60_000 }, () => {
  it("only looks with --check", () => {
    const { ok, said, aws } = run(untouched(), "--check");
    expect(ok).toBe(true);
    expect(aws.changes).toEqual([]);
    expect(said).toContain("switched on: no\n");
    expect(said).toContain("ports: 7882/udp closed, 7881/tcp closed");
    expect(said).not.toContain("cannot tell");
  });

  it("adds two ports, a name and the setting, starts the server and tries it", () => {
    const { ok, said, aws } = run(untouched());
    expect(said).toContain("Done.");
    expect(ok).toBe(true);
    // Nothing that costs anything, and no server replaced.
    expect(aws.changes).toEqual([
      "ec2 authorize-security-group-ingress",
      "ec2 authorize-security-group-ingress",
      "route53 change-resource-record-sets",
      "s3api put-object",
      "ec2 start-instances",
    ]);
    expect(aws.voice.ports.slice(2)).toEqual([
      ["udp", 7882],
      ["tcp", 7881],
    ]);
    expect(aws.zones.ZNEW.records).toMatchObject([
      {
        Name: "voice.wickwardens.com.",
        Type: "CNAME",
        ResourceRecords: [{ Value: "game.wickwardens.com" }],
      },
    ]);
    expect(aws.voice.objects[SETTING]).toBe(base64("VOICE_SITE=wickwardens.com\n"));
  });

  it("changes nothing when it runs once more, and --check agrees", () => {
    const first = run(untouched()).aws;
    const again = run(first);
    expect(again.ok).toBe(true);
    expect(again.aws.changes).toEqual([]);
    const { said } = run(first, "--check");
    expect(said).toContain("switched on: yes");
    expect(said).toContain("voice now: answers, relay on port 443 included\n");
  });

  it("stops before any change where something is missing or not ours", () => {
    const TXT = {
      Name: "voice.wickwardens.com.",
      Type: "A",
      ResourceRecords: [{ Value: "192.0.2.9" }],
    };
    for (const [aws, words] of [
      [other((a) => (a.arn = "arn:aws:iam::123456789012:user/crawl-agent")), "admin session"],
      [other((a) => delete a.voice.objects["secrets/domain.env"]), "setup_domain.py first"],
      [other((a) => (a.voice.objects["server.tar.gz"] = program(false))), "publish the release"],
      [other((a) => a.zones.ZNEW.records.push(TXT)), "says something else"],
      [other((a) => (a.server = "stopping")), "just stopping"],
    ] as const) {
      const { ok, said, aws: after } = run(aws);
      expect(ok).toBe(false);
      expect(said).toContain(words);
      expect(after.changes).toEqual([]);
    }
  });

  it("never starts a server again while somebody plays, and says so", () => {
    const busy = other((a) => Object.assign(a, { server: "running", players: 3 }));
    for (const args of [[], ["--restart"]]) {
      const { ok, said, aws } = run(busy, ...args);
      expect(ok).toBe(true);
      expect(said).toContain("3 PLAYERS ARE IN THE GAME");
      expect(aws.changes.filter((c) => c.startsWith("ec2 re"))).toEqual([]);
      expect(aws.voice.objects[SETTING]).toBeDefined();
    }
  });

  it("starts an empty server again only when told to", () => {
    const empty = other((a) => (a.server = "running"));
    const left = run(empty);
    expect(left.said).toContain("--restart");
    expect(left.aws.changes).not.toContain("ec2 reboot-instances");
    const { ok, said, aws } = run(empty, "--restart");
    expect(ok).toBe(true);
    expect(said).toContain("nobody is in the game: starting the server again now");
    expect(aws.changes).toContain("ec2 reboot-instances");
  });

  it("starts no server again that was used a moment ago: a team may be about to join", () => {
    const opened = other((a) => Object.assign(a, { server: "running", idleSeconds: 60 }));
    const { ok, said, aws } = run(opened, "--restart");
    expect(ok).toBe(true);
    expect(said).toContain("IN THE LAST 5 MINUTES");
    expect(aws.changes).not.toContain("ec2 reboot-instances");
  });

  it("says so when the server stops just then", () => {
    const stopping = other((a) => (a.server = "running"));
    stopping.voice.stopsMeanwhile = true;
    const { ok, said } = run(stopping, "--restart");
    expect(ok).toBe(false);
    expect(said).toContain("just stopping");
  });

  it("leaves voice switched on when somebody came in before it was ready", () => {
    const { ok, said, aws } = run(
      other((a) => Object.assign(a, { players: 1, voice: { ...a.voice, works: false } })),
    );
    expect(ok).toBe(false);
    expect(said).toContain("comes with the server's next start");
    expect(aws.voice.objects[SETTING]).toBeDefined();
  });

  it("--off and --check go by the setting being there, whatever it says", () => {
    const odd = other((a) => (a.voice.objects[SETTING] = base64("VOICE_SITE=wickwardens.com\r\n")));
    expect(run(odd, "--check").said).toContain("switched on: yes");
    expect(run(odd, "--off").aws.voice.objects[SETTING]).toBeUndefined();
  });

  it("switches off again what does not work", () => {
    for (const [aws, words] of [
      [other((a) => (a.voice.works = false)), "without voice"],
      [other((a) => (a.voice.relay = false)), "the relay on port 443 does not answer"],
    ] as const) {
      const { ok, said, aws: after } = run(aws);
      expect(ok).toBe(false);
      expect(said).toContain(words);
      expect(after.voice.objects[SETTING]).toBeUndefined();
    }
  });

  it("does not take a network that blocks the direct way for a fault", () => {
    const { ok, said } = run(other((a) => (a.voice.direct = false)));
    expect(ok).toBe(true);
    expect(said).toContain("Port 7881 cannot be reached from this network");
  });

  it("goes on in the next run wherever it breaks off", () => {
    for (const fail of [
      "ec2 authorize-security-group-ingress",
      "route53 change-resource-record-sets",
      "s3api put-object",
      "ec2 start-instances",
    ]) {
      const broken = run({ ...untouched(), fail });
      expect(broken.ok, fail).toBe(false);
      expect(run({ ...broken.aws, fail: undefined }).ok, fail).toBe(true);
    }
  });

  it("--off cuts nobody off, and closes the ports once the server is off", () => {
    const on = run(untouched()).aws;
    const off = run(on, "--off");
    expect(off.ok).toBe(true);
    expect(off.aws.changes).toEqual(["s3api delete-object"]);
    expect(off.said).toContain("stay open until you run this again");
    const closed = run({ ...off.aws, server: "stopped" }, "--off");
    expect(closed.aws.voice.ports).toEqual(untouched().voice.ports);
    expect(run(closed.aws, "--check").said).toContain("switched on: no");
    expect(run(closed.aws).ok).toBe(true);
  });
});
