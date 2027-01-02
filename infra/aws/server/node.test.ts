/** Which Node.js runs the game: setup.sh on a machine made before #156, which has only version 22. */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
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
const read = (name: string): string => readFileSync(here(name), "utf8");

/** Stands for the whole machine: setup.sh runs here with every path moved below it. */
let root: string;
const at = (path: string): string => join(root, path);
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "crawl-node-"));
  for (const folder of ["bin", "etc/crawl", "etc/systemd/system", "usr/local/bin", "bundle"]) {
    mkdirSync(at(folder), { recursive: true });
  }
});
afterEach(() => rmSync(root, { recursive: true }));

const program = (path: string, body: string): void =>
  writeFileSync(at(path), `#!/bin/bash\n${body}\n`, { mode: 0o755 });

interface Machine {
  /** The versions that are installed. */
  has: number[];
  /** What dnf does: installs version 24, cannot, does so while somebody joins, or ends too late. */
  dnf?: "works" | "fails" | "somebody joins" | "hangs";
  /** Whether a game runs already, with nobody there. Not at a real boot. */
  running?: boolean;
  /** The versions on which the game starts but never answers. */
  silentOn?: number[];
}

/** Runs the whole setup.sh, and says what it did, in order. */
function setUp({ has, dnf = "works", running = true, silentOn = [] }: Machine) {
  if (running) writeFileSync(at("answers"), "");
  const note = `>> "${at("calls")}"`;
  for (const version of has) program(`bin/node-${version}`, `echo v${version}.0.0`);
  program(
    "bin/dnf",
    [
      `echo "dnf $*" ${note}`,
      // Like a dnf that must not be interrupted; what it starts does not heed the signal either.
      dnf === "hangs" ? "trap '' TERM; sleep 4" : "",
      dnf === "fails"
        ? "exit 1"
        : `printf '#!/bin/sh\\necho v24.0.0\\n' > "${at("new")}"; chmod 755 "${at("new")}"; mv "${at("new")}" "${at("bin/node-24")}"`,
      dnf === "somebody joins" ? `touch "${at("joined")}"` : "",
    ].join("\n"),
  );
  // With what the game would be started at that moment.
  const unit = (name: string): string => at(`etc/systemd/system/crawl-${name}.service`);
  program(
    "bin/systemctl",
    `case "$*" in
      "restart crawl-game"*) file="${unit("game")}";;
      "restart crawl-mail") file="${unit("mail")}";;
      *) exit 0;;
    esac
    node=$(sed -n 's|^ExecStart=/usr/bin/env \\([^ ]*\\) .*|\\1|p' "$file")
    command -v "$node" >/dev/null && echo "$2 on $node" ${note} || echo "$2 DEAD: no $node" ${note}
    [ $2 = crawl-game ] || exit 0
    case " ${silentOn.map((version) => `node-${version}`).join(" ")} " in
      *" $node "*) rm -f "${at("answers")}";;
      *) touch "${at("answers")}";;
    esac`,
  );
  program(
    "bin/curl",
    `case "$*" in
      *8787/health*) [ -e "${at("answers")}" ] || exit 7
        [ -e "${at("joined")}" ] && empty=false || empty=true
        echo "{\\"idleSeconds\\":60,\\"players\\":0,\\"empty\\":$empty}";;
      *169.254.169.254*) echo 192.0.2.7;;
      *) exit 7;;
    esac`,
  );
  // No second address, no voice and no words for invitations; the create key is there.
  program(
    "bin/aws",
    `case "$*" in
      *server.env*) echo CREATE_KEY=test > "${at("etc/crawl/server.env")}";;
      *route53*) ;;
      *) exit 1;;
    esac`,
  );
  for (const name of ["id", "useradd"]) program(`bin/${name}`, "exit 0");
  const script = read("setup.sh");
  const caddy = /^caddy_version=(.*)$/m.exec(script)![1]!;
  program(`usr/local/bin/caddy-${caddy}`, "exit 0");

  for (const name of ["crawl-idle", "crawl-park", "crawl-stay", "Caddyfile"]) {
    copyFileSync(here(name), at(`bundle/${name}`));
  }
  for (const name of ["crawl-game", "crawl-mail", "caddy"]) {
    copyFileSync(here(`${name}.service`), at(`bundle/${name}.service`));
  }
  const moved = script.replace(
    /(^|[\s"'=>-])\/(?=(?:etc|usr\/local|var\/log|opt\/aws)\/)/gm,
    `$1${root}/`,
  );
  // Nothing of it may touch the computer that runs this test.
  expect(moved.replaceAll(`${root}/`, "")).not.toMatch(/\/(etc|usr\/local|var\/log|opt\/aws)\//);
  writeFileSync(at("bundle/setup.sh"), moved);
  mkdirSync(at("var/log/crawl"), { recursive: true });
  writeFileSync(at("etc/crawl/env"), "BUCKET=bucket\nZONE_ID=zone\nSITE=example.test\n");
  const done = spawnSync("bash", [at("bundle/setup.sh")], {
    env: {
      PATH: `${at("bin")}:/usr/bin:/bin`,
      CRAWL_ETC: at("etc/crawl"),
      CRAWL_TRIED: at("tried"),
      CRAWL_NODE_WAIT: dnf === "hangs" ? "1" : "20",
      CRAWL_NODE_GRACE: "1",
      CRAWL_GAME_WAIT: "1",
    },
    encoding: "utf8",
  });
  const calls = existsSync(at("calls")) ? readFileSync(at("calls"), "utf8").trim() : "";
  return { status: done.status, said: done.stdout, calls: calls ? calls.split("\n") : [] };
}

// It needs GNU's sed, date and timeout, like the server.
describe.runIf(process.platform === "linux")("the Node.js that the game is started with", () => {
  const install = "dnf install -y nodejs24";

  it("is installed on a machine from before, and only then is the game restarted", () => {
    const { status, calls } = setUp({ has: [22] });
    expect(calls).toEqual([install, "crawl-game on node-24", "crawl-mail on node-24"]);
    expect(status).toBe(0);
  });

  it("is not fetched again where it is", () => {
    const { status, calls } = setUp({ has: [22, 24] });
    expect(calls).toEqual(["crawl-game on node-24", "crawl-mail on node-24"]);
    expect(status).toBe(0);
  });

  it("is the old one if the new one cannot be had, and the log says so", () => {
    const { status, calls, said } = setUp({ has: [22], dnf: "fails" });
    expect(calls).toEqual([install, "crawl-game on node-22", "crawl-mail on node-22"]);
    expect(said).toContain("NODE.JS 24 IS MISSING");
    expect(status).toBe(0);
  });

  it("leaves everything as it runs if there is none at all", () => {
    const { status, calls } = setUp({ has: [], dnf: "fails" });
    expect(calls).toEqual([install]);
    expect(status).not.toBe(0);
    expect(existsSync(at("etc/systemd/system/crawl-game.service"))).toBe(false);
  });

  it("is not waited for longer than its limit, even if dnf ignores it", () => {
    const { status, calls } = setUp({ has: [22], dnf: "hangs" });
    expect(calls).toEqual([install, "crawl-game on node-22", "crawl-mail on node-22"]);
    expect(status).toBe(0);
  });

  it("is the old one at a real boot, and the new one is there for the next", () => {
    const first = setUp({ has: [22], running: false });
    const started = ["crawl-game on node-22", "crawl-mail on node-22", install];
    expect(first.calls).toEqual(started);
    expect(first.said).toContain("Node.js 24 is here, for the next start");
    expect(first.status).toBe(0);
    rmSync(at("answers"));
    const next = setUp({ has: [], running: false });
    expect(next.calls.slice(3)).toEqual(["crawl-game on node-24", "crawl-mail on node-24"]);
  });

  it("is fetched after a real boot without disturbing whoever has joined, or failing", () => {
    for (const dnf of ["somebody joins", "fails"] as const) {
      rmSync(at("calls"), { force: true });
      rmSync(at("answers"), { force: true });
      rmSync(at("bin/node-24"), { force: true });
      const { status, calls } = setUp({ has: [22], running: false, dnf });
      expect(calls).toEqual(["crawl-game on node-22", "crawl-mail on node-22", install]);
      // Otherwise crawl-boot would run all of it again.
      expect(status).toBe(0);
    }
  });

  it("is the old one, once, if the game does not answer on the new one", () => {
    const { status, calls, said } = setUp({ has: [22, 24], silentOn: [24] });
    expect(calls).toEqual([
      "crawl-game on node-24",
      "crawl-game on node-22",
      "crawl-mail on node-22",
    ]);
    expect(said).toContain("THE GAME DOES NOT ANSWER ON NODE.JS 24");
    expect(status).toBe(0);
  });

  it("is not changed for ever if the game answers on neither, or there is no other", () => {
    expect(setUp({ has: [22, 24], silentOn: [22, 24] }).calls).toHaveLength(3);
    for (const name of ["calls", "answers", "bin/node-22"]) rmSync(at(name), { force: true });
    const { status, calls } = setUp({ has: [24], silentOn: [24] });
    expect(calls).toEqual(["crawl-game on node-24", "crawl-mail on node-24"]);
    expect(status).toBe(0);
  });

  it("waits if somebody has joined during the installation", () => {
    const { status, calls } = setUp({ has: [22], dnf: "somebody joins" });
    expect(calls).toEqual([install]);
    expect(status).toBe(0);
  });
});

it("is the same version wherever a machine is made", () => {
  for (const name of ["crawl-game.service", "crawl-mail.service"]) {
    expect(read(name)).toContain("ExecStart=/usr/bin/env node-24 ");
  }
  const first = read("user-data.sh");
  expect(first).toMatch(/^dnf install -y nodejs24 amazon-cloudwatch-agent$/m);
  // 22 is for releases from before, which name it in their service files. A machine without it works.
  const old = first.split("\n").filter((line) => line.includes("nodejs22"));
  expect(old).toHaveLength(1);
  const has = (dnf: string): number | null =>
    spawnSync("bash", ["-euxo", "pipefail", "-c", `timeout() { ${dnf}; }\n${old[0]}`]).status;
  expect([has("true"), has("false")]).toEqual([0, 0]);
  // The capacity test takes crawl-game.service as it is, without setup.sh.
  expect(read("../capacity.py")).toMatch(/^dnf install .*\bnodejs24$/m);
  // The fallback has to be able to read the programs.
  expect(read("../publish.sh")).toContain("--target=node22 ");
});
