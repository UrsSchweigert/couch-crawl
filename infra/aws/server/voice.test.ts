/**
 * What the game server's machine prepares for voice chat, with stand-ins for the programs. That the
 * real ones understand it: infra/aws/README.md, "Voice chat".
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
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
import { mediaFromEnv } from "../../../services/game/src/livekit";

const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
const RELAY = "voice.wickwardens.com";
const NAMES = ["game.couchcrawl.derschweigert.de", "game.wickwardens.com", RELAY, "203.0.113.10"];

let root: string;
const at = (path: string): string => join(root, path);
const read = (path: string): string => readFileSync(at(path), "utf8");
const program = (name: string, body: string): void => {
  writeFileSync(at(`bin/${name}`), `#!/bin/bash\n${body}\n`);
  chmodSync(at(`bin/${name}`), 0o755);
};
const run = (script: string, args: string[] = [], env: Record<string, string> = {}) => {
  const { status, stdout, stderr } = spawnSync("bash", [here(script), ...args], {
    env: { PATH: `${at("bin")}:${process.env.PATH}`, CRAWL_ROOT: root, TMPDIR: root, ...env },
    encoding: "utf8",
  });
  return { ok: status === 0, said: stdout + stderr };
};
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "crawl-voice-"));
  for (const dir of ["bin", "etc/crawl", "etc/caddy", "usr/local/bin", "run/crawl-voice"])
    mkdirSync(at(dir), { recursive: true });
  for (const name of ["haproxy", "dnf", "id", "useradd", "sleep"]) program(name, "exit 0");
  // The user of the media server is not on this computer.
  program(
    "install",
    'args=(); while [ $# -gt 0 ]; do [ "$1" = -g ] && shift 2 || { args+=("$1"); shift; }; done; exec /usr/bin/install "${args[@]}"',
  );
  for (const name of ["caddy", "livekit-server-1.14.1"]) {
    program(name, "exit 0");
    execFileSync("mv", [at(`bin/${name}`), at(`usr/local/bin/${name}`)]);
  }
});
afterEach(() => rmSync(root, { recursive: true }));

describe("preparing voice chat on the game server", () => {
  it("gives the game and the media server the same new keys, shown to nobody", () => {
    const keys = new Set<string>();
    for (let start = 0; start < 2; start++) {
      const { ok, said } = run("./voice.sh", NAMES);
      expect(ok, said).toBe(true);
      const env = Object.fromEntries(
        read("etc/crawl/voice-game.env")
          .trim()
          .split("\n")
          .map((line) => line.split(/=(.*)/).slice(0, 2)),
      ) as Record<string, string>;
      const { LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = env;
      expect(read("etc/crawl/voice-keys.env")).toBe(`LIVEKIT_KEYS="${key}: ${secret}"\n`);
      expect(secret).toMatch(/^[0-9a-f]{64}$/);
      expect(said).not.toContain(secret);
      // The game server takes them.
      expect(mediaFromEnv(env)?.url).toBe("wss://game.wickwardens.com");
      keys.add(secret!);
    }
    expect(keys.size).toBe(2);
    for (const file of ["voice-game.env", "voice-keys.env"])
      expect(execFileSync("ls", ["-l", at(`etc/crawl/${file}`)], { encoding: "utf8" })).toMatch(
        /^-rw-------/,
      );
  });

  it("lets only the game server make rooms, and sends one name of port 443 to the relay", () => {
    expect(run("./voice.sh", NAMES).ok).toBe(true);
    const media = read("etc/crawl/voice.yaml");
    expect(media).toContain("auto_create: false");
    expect(media).toContain("node_ip: 203.0.113.10");
    expect(media).toContain('bind_addresses: ["127.0.0.1"]');
    // With a list of codecs the browser refuses the media server's offer.
    expect(media).not.toContain("enabled_codecs");
    const front = read("etc/crawl/front.cfg");
    expect(front).toContain(`use_backend relay if { req.ssl_sni -i ${RELAY} }`);
    expect(front).toContain("default_backend game");
    const caddy = read("etc/caddy/Caddyfile.voice");
    for (const name of NAMES.slice(0, 3)) expect(caddy).toContain(`https://${name} {`);
    expect(caddy).toContain("disable_tlsalpn_challenge");
  });

  it("fails, so that the game starts without voice, when something does not fit", () => {
    program("haproxy", "exit 1");
    expect(run("./voice.sh", NAMES).ok).toBe(false);
  });

  it("takes no download with another checksum", () => {
    rmSync(at("usr/local/bin/livekit-server-1.14.1"));
    program("curl", 'while [ "$1" != -o ]; do shift; done; echo something else > "$2"');
    expect(run("./voice.sh", NAMES).ok).toBe(false);
    expect(existsSync(at("usr/local/bin/livekit-server-1.14.1"))).toBe(false);
  });
});

describe("the certificate of the relay", () => {
  const folder = `var/lib/caddy/caddy/certificates/acme/${RELAY}`;
  const certificate = (days: number): void => {
    mkdirSync(at(folder), { recursive: true });
    execFileSync(
      "openssl",
      ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-subj", `/CN=${RELAY}`].concat(
        ["-days", String(days), "-out", at(`${folder}/${RELAY}.crt`)],
        ["-keyout", at(`${folder}/${RELAY}.key`)],
      ),
      { stdio: "ignore" },
    );
  };
  const start = () => run("./crawl-voice-cert", [], { CRAWL_TRIES: "2" });
  beforeEach(() => void run("./voice.sh", NAMES));

  it("reaches the media server, which then offers its relay", () => {
    certificate(30);
    const { ok, said } = start();
    expect(ok, said).toBe(true);
    expect(read("run/crawl-voice/voice.yaml")).toContain(
      `turn:\n  enabled: true\n  domain: ${RELAY}`,
    );
    expect(read("run/crawl-voice/relay.crt")).toBe(read(`${folder}/${RELAY}.crt`));
  });

  it("is waited for when it is about to run out, and then used while it is good", () => {
    certificate(1);
    program("sleep", `touch "${at("waited")}"`);
    expect(start().ok).toBe(true);
    expect(existsSync(at("waited"))).toBe(true);
    expect(read("run/crawl-voice/voice.yaml")).toContain("turn:");
  });

  it("missing does not stop voice: it starts without the relay", () => {
    const { ok, said } = start();
    expect(ok).toBe(true);
    expect(said).toContain("VOICE WITHOUT ITS RELAY");
    expect(read("run/crawl-voice/voice.yaml")).not.toContain("turn:");
  });
});
