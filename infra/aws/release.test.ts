import { describe, expect, it } from "vitest";
import { askOver, waitUntilFits, waitUntilFree } from "./release.mjs";

type Answer = { status: number; body: Record<string, unknown> };
const MINUTE = 60_000;
const NEW = "a".repeat(40);
const OLD = "b".repeat(40);
const ACCOUNT = "https://account.example.test/";

const ok = (body: Record<string, unknown>): Answer => ({ status: 200, body });
const quiet = ok({ busy: false, release: OLD, protocol: 50 });
const busy = ok({ busy: true, release: OLD, protocol: 50 });
const empty = ok({ players: 0, empty: true, release: OLD, protocol: 50 });
const before = { status: 401, body: { error: "signed-out" } };

interface World {
  account?: Answer | undefined;
  server?: Answer | undefined;
  pages?: Answer | undefined;
}

/** `at`: what is live after so many minutes; undefined: no answer. */
async function run(
  what: "wait" | "now" | "fits",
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
      : waitUntilFree({ ...options, patient: what === "wait" });
  const outcome = await done.then(
    () => "good",
    (error: Error) => error.message,
  );
  return { outcome, minutes: now / MINUTE, said: said.join("\n"), asked: [...asked] };
}

describe("before a deploy", () => {
  it("goes on at once when nobody plays and nothing is due", async () => {
    for (const server of [empty, undefined]) {
      const found = await run("now", () => ({ account: quiet, server }));
      expect(found).toMatchObject({ outcome: "good", minutes: 0 });
      expect(found.asked).toContain("https://account.example.test/release");
    }
  });

  it("waits while a session is running or due, and says so once", async () => {
    const found = await run("wait", (m) => ({ account: m < 100 ? busy : quiet, server: empty }));
    expect(found).toMatchObject({ outcome: "good", minutes: 100 });
    expect(found.said.match(/Waiting/g)).toHaveLength(1);
  });

  it("stops at once where it may not wait, and at last also where it may", async () => {
    const world = () => ({ account: busy, server: undefined });
    const now = await run("now", world);
    expect(now.outcome).toContain("running or due");
    expect(now.minutes).toBe(0);
    const { outcome, minutes } = await run("wait", world);
    expect(outcome).toContain("running or due");
    // GitHub ends the job after 355 minutes, of which CI may have taken 60.
    expect(minutes).toBeGreaterThan(280);
    expect(minutes).toBeLessThan(290);
  });

  it("sees a session that no booking knows of", async () => {
    for (const body of [{ players: 3 }, { players: 0, empty: false }]) {
      const found = await run("now", () => ({ account: quiet, server: ok(body) }));
      expect(found.outcome).toContain("running or due");
    }
  });

  it("deploys nothing without an answer of the account service", async () => {
    for (const account of [undefined, { status: 429, body: {} }, ok({ busy: "no" })]) {
      const { outcome, minutes } = await run("wait", () => ({ account, server: empty }));
      expect(outcome).toContain("does not say");
      expect(minutes).toBe(6);
    }
    const blip = await run("now", (m) => ({ account: m < 3 ? undefined : quiet }));
    expect(blip.outcome).toBe("good");
  });

  it("does not hold the release that brings the question, nor one after going back", async () => {
    const found = await run("now", () => ({ account: before, server: ok({ players: 0 }) }));
    expect(found.outcome).toBe("good");
    expect(found.said).toContain("::warning::");
    const playing = await run("now", () => ({ account: before, server: ok({ players: 1 }) }));
    expect(playing.outcome).toContain("running or due");
  });

  it("asks only the game server where there is no account service", async () => {
    const found = await run("now", () => ({ server: empty }), "");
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
    expect(said).toContain("next start");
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
  });
});
