import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(new URL("./crawl-idle", import.meta.url));
const HOUR = 3600;

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "crawl-idle-"))));
afterEach(() => rmSync(dir, { recursive: true }));

/** One look of the script, `up` seconds after the start. No `health`: the game does not answer. */
function look(up: number, health?: { idleSeconds: number; players: number }): "on" | "off" {
  const program = (name: string, body: string): void => {
    writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(dir, name), 0o755);
  };
  program("curl", health ? `echo '${JSON.stringify(health)}'` : "exit 7");
  // The name is given up before the machine stops.
  program("crawl-park", `touch "${dir}/parked"`);
  program("shutdown", `[ -e "${dir}/parked" ] && touch "${dir}/off"`);
  writeFileSync(join(dir, "uptime"), `${up}.42 1.00\n`);
  execFileSync("bash", [SCRIPT], {
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      CRAWL_UPTIME: join(dir, "uptime"),
      CRAWL_SEEN: join(dir, "seen"),
      CRAWL_LOG: join(dir, "log"),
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
