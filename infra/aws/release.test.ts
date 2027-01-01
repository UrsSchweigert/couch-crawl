import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { WAIT_AGAIN_MS, WAIT_MS, askOver, waitUntilFits, waitUntilFree } from "./release.mjs";

type Answer = { status: number; body: Record<string, unknown> };
const MINUTE = 60_000;
const NEW = "a".repeat(40);
const OLD = "b".repeat(40);
const ACCOUNT = "https://account.example.test/";

const ok = (body: Record<string, unknown>): Answer => ({ status: 200, body });
const quiet = ok({ busy: false, release: OLD, protocol: 50 });
const busy = ok({ busy: true, release: OLD, protocol: 50 });
const empty = ok({ players: 0, empty: true, release: OLD, protocol: 50 });
/** Only the proxy in front of the game. */
const down = { status: 502, body: {} };
const before = { status: 401, body: { error: "signed-out" } };

interface World {
  account?: Answer | undefined;
  server?: Answer | undefined;
  pages?: Answer | undefined;
}

/** `at`: what is live after so many minutes; undefined: no answer. */
async function run(
  what: "wait" | "again" | "fits",
  at: (minutes: number) => World,
  account: string | undefined = ACCOUNT,
) {
  let now = 0;
  const said: string[] = [];
  const asked = new Set<string>();
  const options = {
    account,
    ask: async (url: string) => {
      asked.add(url);
      const world = at(now / MINUTE);
      if (url.endsWith("/health")) return world.server;
      return url.endsWith("/release.json") ? world.pages : world.account;
    },
    sleep: async (ms: number) => void (now += ms),
    now: () => now,
    say: (line: string) => void said.push(line),
  };
  const done =
    what === "fits"
      ? waitUntilFits(NEW, options)
      : waitUntilFree({ ...options, most: what === "wait" ? WAIT_MS : WAIT_AGAIN_MS });
  const outcome = await done.then(
    () => "good",
    (error: Error) => error.message,
  );
  return { outcome, minutes: now / MINUTE, said: said.join("\n"), asked: [...asked] };
}

describe("before a deploy", () => {
  it("goes on at once when nobody plays and nothing is due", async () => {
    const found = await run("again", () => ({ account: quiet, server: empty }));
    expect(found).toMatchObject({ outcome: "good", minutes: 0 });
    expect(found.asked).toContain("https://account.example.test/release");
  });

  it("asks a silent game server twice before it takes it for off", async () => {
    for (const server of [undefined, down]) {
      const off = await run("again", () => ({ account: quiet, server }));
      expect(off).toMatchObject({ outcome: "good", minutes: 1 / 3 });
      // It was only starting again, and people play.
      const blip = await run("again", (m) => ({
        account: quiet,
        server: m === 0 ? server : ok({ players: 3 }),
      }));
      expect(blip.outcome).toContain("running or due");
    }
  });

  it("waits while a session is running or due, and says so once", async () => {
    const found = await run("wait", (m) => ({ account: m < 100 ? busy : quiet, server: empty }));
    expect(found).toMatchObject({ outcome: "good", minutes: 100 });
    expect(found.said.match(/Waiting/g)).toHaveLength(1);
  });

  it("stops at last, shortly before the upload after 12 minutes", async () => {
    const world = () => ({ account: busy, server: undefined });
    const again = await run("again", world);
    expect(again.outcome).toContain("running or due");
    expect(again.outcome).toContain("once the session is over");
    expect(again.minutes).toBe(12);
    const { outcome, minutes } = await run("wait", world);
    expect(outcome).toContain("running or due");
    // GitHub ends the job after 355 minutes, of which CI may have taken 60.
    expect(minutes).toBeGreaterThan(280);
    expect(minutes).toBeLessThan(290);
  });

  it("lets a connection test shortly before the upload end", async () => {
    const found = await run("again", (m) => ({
      account: quiet,
      server: ok({ players: 0, empty: m >= 5 }),
    }));
    expect(found).toMatchObject({ outcome: "good", minutes: 6 });
  });

  it("sees a session that no booking knows of", async () => {
    for (const body of [{ players: 3 }, { players: 0, empty: false }]) {
      const found = await run("again", () => ({ account: quiet, server: ok(body) }));
      expect(found.outcome).toContain("running or due");
    }
  });

  it("deploys nothing without an answer of the account service", async () => {
    for (const account of [undefined, down, { status: 429, body: {} }, ok({ busy: "no" })]) {
      const { outcome, minutes } = await run("wait", () => ({ account, server: empty }));
      expect(outcome).toContain("does not say");
      // What to do about it is not to wait for the end of a session.
      expect(outcome).toContain("sign in to the operator panel");
      expect(outcome).not.toContain("session is over");
      expect(outcome).toContain("to go back to an earlier release");
      expect(minutes).toBe(6);
    }
    const blip = await run("again", (m) => ({ account: m < 3 ? undefined : quiet, server: empty }));
    expect(blip.outcome).toBe("good");
  });

  it("does not hold the release that brings the question, nor one after going back", async () => {
    const found = await run("again", () => ({ account: before, server: ok({ players: 0 }) }));
    expect(found.outcome).toBe("good");
    expect(found.said).toContain("::warning::");
    const playing = await run("again", () => ({ account: before, server: ok({ players: 1 }) }));
    expect(playing.outcome).toContain("running or due");
  });

  it("asks only the game server where there is no account service", async () => {
    const found = await run("again", () => ({ server: empty }), "");
    expect(found.outcome).toBe("good");
    expect(found.said).toContain("::warning::");
    expect((await run("fits", () => ({ pages: ok({ release: NEW }) }), "")).outcome).toBe("good");
  });
});

describe("after a deploy", () => {
  const pages = ok({ release: NEW, protocol: 51 });
  const account = ok({ busy: false, release: NEW, protocol: 51 });
  const server = ok({ players: 0, empty: true, release: NEW, protocol: 51 });

  it("is content when all three are of the release, also if that takes minutes", async () => {
    expect(await run("fits", () => ({ pages, account, server }))).toMatchObject({
      outcome: "good",
      minutes: 0,
    });
    const slow = await run("fits", (m) => ({
      pages: m < 1 ? undefined : pages,
      account,
      // It starts again.
      server: m < 1 ? empty : m < 1.3 ? undefined : server,
    }));
    expect(slow.outcome).toBe("good");
    expect(slow.said).toContain("runs this release");
  });

  it("is content with a server that is off", async () => {
    const { outcome, said } = await run("fits", () => ({ pages, account }));
    expect(outcome).toBe("good");
    expect(said).toContain("has not been started yet");
  });

  it("fails when the new program does not run, and names the way back", async () => {
    for (const broken of [down, undefined]) {
      const crashed = await run("fits", (m) => ({
        ...{ pages, account, server: m < 1 ? empty : broken },
      }));
      expect(crashed.outcome).toContain("go back");
      expect(crashed.outcome).toContain('tick "during_session"');
      expect(crashed.outcome).toContain("able to read the data");
      expect(crashed.minutes).toBe(6);
    }
    // From the first look on.
    expect((await run("fits", () => ({ pages, account, server: down }))).outcome).toContain("back");
  });

  it("gives a server that starts again its time, however it is silent meanwhile", async () => {
    const found = await run("fits", (m) => ({
      ...{ pages, account },
      server: m < 1 ? empty : m < 2 ? down : m < 4 ? undefined : server,
    }));
    expect(found).toMatchObject({ outcome: "good", minutes: 4 });
  });

  it("does not take a server for broken that was about to switch itself off", async () => {
    const tired = ok({ players: 0, idleSeconds: 1790, protocol: 50, release: OLD });
    const found = await run("fits", (m) => ({
      ...{ pages, account, server: m < 1 ? tired : undefined },
    }));
    expect(found.outcome).toBe("good");
  });

  it("says which part is of another release", async () => {
    const old = await run("fits", () => ({ pages: quiet, account, server }));
    expect(old.outcome).toBe("The pages are not those of this release.");
    const service = await run("fits", () => ({ pages, account: quiet, server }));
    expect(service.outcome).toBe("The account service is not that of this release.");
  });

  it("minds an older server only if it speaks another protocol", async () => {
    const other = await run("fits", () => ({ pages, account, server: empty }));
    expect(other.outcome).toContain("cannot talk to");
    expect(other.minutes).toBe(6);
    const same = ok({ release: OLD, protocol: 51 });
    const fine = await run("fits", () => ({ pages, account, server: same }));
    expect(fine.outcome).toBe("good");
    expect(fine.said).toContain("same protocol");
  });

  it("does not fail for a server from before this check", async () => {
    const found = await run("fits", () => ({ pages, account, server: ok({ players: 0 }) }));
    expect(found).toMatchObject({ outcome: "good", minutes: 0 });
    expect(found.said).toContain("::warning::");
  });
});

describe("asking", () => {
  it("tries again after a fault, and takes a refusal as an answer", async () => {
    const answers = [new Response("", { status: 502 }), new Response('{"players":0}')];
    const found = await askOver("https://x.test", async () => answers.shift()!, 0);
    expect(found).toEqual({ status: 200, body: { players: 0 } });
    const refused = await askOver(
      "https://x.test",
      async () => new Response("<Error/>", { status: 403 }),
      0,
    );
    expect(refused).toEqual({ status: 403, body: {} });
    const silent = await askOver("https://x.test", () => Promise.reject(new Error("no")), 0);
    expect(silent).toBeUndefined();
    const proxy = async () => new Response("", { status: 502 });
    expect(await askOver("https://x.test", proxy, 0)).toEqual({ status: 502, body: {} });
  });
});

describe("as the workflow runs it", () => {
  /** Nothing real is asked, and waiting takes no time. */
  const world = (account: object, server: object) => `
    import timers from "node:timers";
    import { syncBuiltinESMExports } from "node:module";
    const wait = timers.setTimeout;
    let now = 0;
    Date.now = () => now;
    timers.setTimeout = (then, ms) => ((now += ms), wait(then, 0));
    syncBuiltinESMExports();
    globalThis.fetch = async (url) =>
      new Response(JSON.stringify(url.endsWith("/health") ? ${JSON.stringify(server)} : ${JSON.stringify(account)}));
  `;
  const start = (args: string[], account: object, server: object) => {
    const dir = mkdtempSync(join(tmpdir(), "release-"));
    const output = join(dir, "output");
    const preload = `data:text/javascript,${encodeURIComponent(world(account, server))}`;
    const script = fileURLToPath(new URL("./release.mjs", import.meta.url));
    const { status, stderr } = spawnSync("node", ["--import", preload, script, ...args], {
      encoding: "utf8",
      env: { PATH: process.env.PATH, ACCOUNT_URL: ACCOUNT, GITHUB_OUTPUT: output },
    });
    let written = "";
    try {
      written = readFileSync(output, "utf8");
    } catch {
      // It had nothing to hand on.
    }
    rmSync(dir, { recursive: true });
    return { status, stderr, written };
  };

  it("hands on why it stopped, in one line", () => {
    const held = start(["again"], busy.body, empty.body);
    expect(held.status).toBe(1);
    expect(held.written).toMatch(/^why=A session is running or due within two hours\. .+\n$/);
    expect(held.stderr).toContain(`::error::${held.written.slice("why=".length)}`);
    const unfit = start(["fits", NEW], quiet.body, empty.body);
    expect(unfit.status).toBe(1);
    expect(unfit.written).toMatch(/^why=The release is live, but not all of it fits .+\n$/);
  });

  it("hands on nothing when nobody is disturbed", () => {
    expect(start(["wait"], quiet.body, empty.body)).toMatchObject({ status: 0, written: "" });
  });
});
