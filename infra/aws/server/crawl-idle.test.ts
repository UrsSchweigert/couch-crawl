import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(new URL("./crawl-idle", import.meta.url));
const HOUR = 3600;
// The server runs Linux, and these parts of its scripts need GNU's date, stat and timeout, which a
// Mac does not have. They run on GitHub and wherever Linux is.
const onLinux = process.platform === "linux";

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "crawl-idle-"))));
afterEach(() => rmSync(dir, { recursive: true }));

interface Health {
  idleSeconds: number;
  players: number;
  empty?: boolean;
}

/** When the program in the bucket was published; undefined: S3 does not answer. */
let published: number | undefined;
beforeEach(() => void (published = undefined));

/** One look of the script, `up` seconds after the start. No `health`: the game does not answer. */
function look(up: number, health?: Health, boot = "inactive"): "on" | "off" {
  const program = (name: string, body: string): void => {
    writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(dir, name), 0o755);
  };
  program("curl", health ? `echo '${JSON.stringify(health)}'` : "exit 7");
  // The name is given up before the machine stops.
  program("crawl-park", `touch "${dir}/parked"`);
  program("shutdown", `[ -e "${dir}/parked" ] && touch "${dir}/off"`);
  program(
    "aws",
    `echo "$@" >> "${dir}/asked"; ` +
      (published === undefined ? "exit 254" : `echo ${new Date(published * 1000).toISOString()}`),
  );
  program("systemctl", `[ $1 = is-active ] && echo ${boot} || echo "$@" >> "${dir}/started"`);
  writeFileSync(join(dir, "env"), "BUCKET=bucket\n");
  writeFileSync(join(dir, "uptime"), `${up}.42 1.00\n`);
  execFileSync("bash", [SCRIPT], {
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      CRAWL_UPTIME: join(dir, "uptime"),
      CRAWL_SEEN: join(dir, "seen"),
      CRAWL_LOG: join(dir, "log"),
      CRAWL_ETC: dir,
      CRAWL_PROGRAM: join(dir, "server.tar.gz"),
      CRAWL_TRIED: join(dir, "tried"),
    },
  });
  return existsSync(join(dir, "off")) ? "off" : "on";
}

describe("switching the game server off", () => {
  it("never happens while players are connected, however many sessions follow each other", () => {
    for (const hours of [1, 5.9, 6, 6.1, 9, 14, 23.9]) {
      expect(look(hours * HOUR, { idleSeconds: 0, players: 4 })).toBe("on");
    }
  });

  it("leaves a short break alone, also after six hours", () => {
    expect(look(7 * HOUR, { idleSeconds: 29 * 60, players: 0 })).toBe("on");
  });

  it("happens after 30 minutes without players", () => {
    expect(look(HOUR, { idleSeconds: 1800, players: 0 })).toBe("off");
  });

  it("happens after 30 minutes without an answer", () => {
    expect(look(HOUR, { idleSeconds: 0, players: 2 })).toBe("on");
    expect(look(HOUR + 1799)).toBe("on");
    expect(look(HOUR + 1800)).toBe("off");
  });

  it("happens when the game has never answered since the start", () => {
    expect(look(1799)).toBe("on");
    expect(look(1800)).toBe("off");
  });

  it("happens after a day whatever the server says: its count may be stuck", () => {
    expect(look(24 * HOUR, { idleSeconds: 0, players: 1 })).toBe("off");
  });
});

describe.runIf(onLinux)("taking a new program", () => {
  const FETCHED = 1_800_000_000;
  const nobody: Health = { idleSeconds: 60, players: 0, empty: true };
  const starts = (): number => {
    const file = join(dir, "started");
    return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").length : 0;
  };
  beforeEach(() => {
    writeFileSync(join(dir, "server.tar.gz"), "");
    utimesSync(join(dir, "server.tar.gz"), FETCHED, FETCHED);
    published = FETCHED + 1;
  });

  it("starts again once when nobody is there", () => {
    expect(look(HOUR, nobody)).toBe("on");
    expect(readFileSync(join(dir, "started"), "utf8")).toBe("start --no-block crawl-boot\n");
    expect(readFileSync(join(dir, "asked"), "utf8")).toContain("--bucket bucket --key server.tar");
    // It could not be fetched: not again every minute, but the one after it.
    look(HOUR + 60, nobody);
    expect(starts()).toBe(1);
    published = FETCHED + 100;
    look(HOUR + 120, nobody);
    expect(starts()).toBe(2);
  });

  it("does nothing while the program is the one that runs, or S3 does not say", () => {
    for (published of [FETCHED, FETCHED - 100, undefined]) look(HOUR, nobody);
    expect(starts()).toBe(0);
  });

  it("never disturbs a session, a test or a start", () => {
    look(HOUR, { idleSeconds: 0, players: 4, empty: false });
    look(HOUR, { idleSeconds: 300, players: 0, empty: false });
    look(HOUR, { idleSeconds: 300, players: 0 });
    look(HOUR, nobody, "activating");
    expect(starts()).toBe(0);
    look(HOUR, nobody);
    expect(starts()).toBe(1);
  });

  it("replaces a game that has not answered for five minutes, not one that is short of breath", () => {
    look(HOUR, { idleSeconds: 0, players: 4, empty: false });
    look(HOUR + 60);
    look(HOUR + 299);
    expect(starts()).toBe(0);
    look(HOUR + 300);
    expect(starts()).toBe(1);
  });

  it("switches off rather than starting again", () => {
    expect(look(HOUR, { ...nobody, idleSeconds: 1800 })).toBe("off");
    expect(starts()).toBe(0);
  });
});

describe.runIf(onLinux)("setting up beside a running game", () => {
  const nobody: Health = { idleSeconds: 60, players: 0, empty: true };
  const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));

  /** The real setup.sh as far as its first change, which fails here with 9. */
  function setUp(health?: Health): number | null {
    look(HOUR, health);
    for (const name of ["setup.sh", "crawl-stay"]) copyFileSync(here(name), join(dir, name));
    writeFileSync(join(dir, "install"), "#!/bin/sh\nexit 9\n");
    chmodSync(join(dir, "install"), 0o755);
    writeFileSync(join(dir, "env"), "BUCKET=bucket\nSITE=example.test\n");
    const env = { PATH: `${dir}:${process.env.PATH}`, CRAWL_ETC: dir };
    return spawnSync("bash", [join(dir, "setup.sh")], {
      env: { ...env, CRAWL_TRIED: join(dir, "tried") },
    }).status;
  }

  it("goes on at a real boot, and when nobody is there", () => {
    expect(setUp()).toBe(9);
    expect(setUp(nobody)).toBe(9);
  });

  it("leaves a session alone, and crawl-idle comes again once it is over", () => {
    // The new program has been fetched and noted as tried.
    published = 1_800_000_000;
    writeFileSync(join(dir, "server.tar.gz"), "");
    writeFileSync(join(dir, "tried"), String(published));
    look(HOUR, nobody);
    expect(existsSync(join(dir, "started"))).toBe(false);
    expect(setUp({ idleSeconds: 0, players: 1, empty: false })).toBe(0);
    look(HOUR + 60, { idleSeconds: 0, players: 1, empty: false });
    expect(existsSync(join(dir, "started"))).toBe(false);
    look(HOUR + 120, nobody);
    expect(existsSync(join(dir, "started"))).toBe(true);
  });

  it("asks again right before the first restart", () => {
    const script = readFileSync(here("setup.sh"), "utf8");
    const question = 'if bash "$here/crawl-stay"; then exit 0; fi\n';
    expect(script.split(question)).toHaveLength(3);
    // Whatever is indented is a function or comes later.
    expect(script.indexOf("\nsystemctl ")).toBe(script.lastIndexOf(question) + question.length - 1);
  });

  it.each(["game", "caddy"])(
    "empties the old %s log, but not before the agent has sent it",
    (name) => {
      const script = readFileSync(here("setup.sh"), "utf8");
      const from = script.indexOf("empty_sent() {");
      const [log, state] = [join(dir, `${name}.log`), join(dir, `_var_log_crawl_${name}.log`)];
      const other = join(dir, name === "game" ? "caddy.log" : "game.log");
      const part = script
      .slice(from, script.indexOf("# From a run before this one"))
      .replace(/^logs=.*$/m, `logs=${dir}`)
      .replace(/^states=.*$/m, `states=${dir}`)
      // The agent catches up during the second wait.
      .replace("sleep 1", `echo waited >> ${dir}/waits; [ $(wc -l < ${dir}/waits) -lt 2 ] || echo 9 > ${state}`); // prettier-ignore
      const run = (sent?: string): number => {
        writeFileSync(log, "old words");
        writeFileSync(other, "old words");
        rmSync(join(dir, "waits"), { force: true });
        rmSync(state, { force: true });
        if (sent !== undefined) writeFileSync(state, `${sent}\n${log}\n`);
        execFileSync("bash", ["-euo", "pipefail", "-c", part]);
        expect(readFileSync(log, "utf8")).toBe("");
        expect(readFileSync(other, "utf8")).toBe("");
        const waits = join(dir, "waits");
        return existsSync(waits) ? readFileSync(waits, "utf8").trim().split("\n").length : 0;
      };
      // Without a state that can be read there is nothing to wait for.
      expect([run("9"), run("4"), run(), run("what?")]).toEqual([0, 2, 0, 0]);
    },
  );

  it("has the question with it", () => {
    expect(readFileSync(here("../publish.sh"), "utf8")).toContain(",crawl-stay,");
  });
});
