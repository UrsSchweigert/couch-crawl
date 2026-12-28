import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  answer,
  hasLines,
  itText,
  meaning,
  whyNot,
  type Found,
  type Game,
  type Here,
  type Voice,
} from "../src/check/answers";
import { isCurrent, isWhole, startFiles } from "../src/check/here";
import { figures, waitForServer, whyBroken } from "../src/check/server";
import { fits, only } from "../src/check/voice";

const HERE: Here = {
  ...{
    browser: "Edge 143 on Windows",
    phone: false,
    tablet: false,
    old: false,
    missing: [],
    webrtc: true,
    chip: "Intel Iris Xe",
  },
  ...{ noChip: false, art: "small", loadSeconds: 12, account: true },
};
const FAST: Game = { is: "works", median: 31.4, worst: 88 };
const ways = (udp: boolean, tcp: boolean, tls?: boolean | "none"): Voice => ({
  is: "tried",
  ways: { udp, tcp, ...(tls === undefined ? {} : { tls }) },
});
const say = (found: Partial<Found>, here: Partial<Here> = {}): string =>
  answer({ here: { ...HERE, ...here }, ...found }).words;

describe("the answer in one sentence", () => {
  it("is one of the three once all is tested", () => {
    expect(say({ game: FAST, voice: ways(true, true, true) })).toBe("Everything works");
    // One way is enough.
    expect(say({ game: FAST, voice: ways(false, false, true) })).toBe("Everything works");
    const deaf = { game: FAST, voice: ways(false, false, false) };
    expect(say(deaf)).toBe("The game works, voice will not");
    expect(say({ game: { is: "blocked", web: true } })).toBe("The game is blocked");
    expect(say(deaf, { art: "broken" })).toBe("The game is blocked");
  });

  it("blames the network only for what was really tried", () => {
    // The way for strict networks is the one that counts there.
    for (const voice of [
      ways(false, false),
      ways(false, false, "none"),
      { is: "off", ways: {} },
      { is: "late", ways: {} },
    ]) {
      expect(say({ game: FAST, voice: voice as Voice })).toMatch(/voice could not be tested/);
    }
    for (const is of ["silent", "unknown", "busy", "refused", "old"] as const) {
      expect(say({ game: { is } })).toBe("The game could not be tested now");
    }
    expect(say({})).toBe("This computer can show the game");
    expect(say({}, { tablet: true })).toBe("This tablet can show the game");
    expect(meaning({ here: HERE }).join()).toContain("not tested yet");
    const told = (is: "busy" | "refused"): string => meaning({ here: HERE, game: { is } }).join();
    expect(told("refused")).toContain("a fault on our side");
    expect(told("busy")).toContain("no more tests just now");
  });

  it("does not call a bad connection good", () => {
    const slow = { is: "works", median: 400, worst: 900 } as const;
    expect(say({ game: slow, voice: ways(true, true, true) })).toBe("The game works, but slowly");
    expect(say({ game: slow, voice: ways(false, false, false) })).toMatch(/voice will not work/);
    expect(say({ game: { is: "unsteady" } })).toMatch(/breaks off/);
    expect(say({ game: FAST }, { missing: ["graphics (WebGL)"] })).toMatch(/cannot show the game/);
  });

  it("does not blame the network for an old browser", () => {
    const old = { ...HERE, old: true, art: "untried", account: undefined } as const;
    expect(say({}, old)).toBe("This browser cannot show the game");
    const said = [...meaning({ here: old }), ...hasLines({ here: old }).map((l) => l.says)].join();
    expect(said).toContain("It is too old.");
    expect(said).not.toMatch(/do not arrive|does not answer|lacks/);
  });

  it("does not need voice for the game", () => {
    const mute = { ...HERE, webrtc: false };
    expect(say({}, mute)).toBe("This computer can show the game");
    expect(say({ game: FAST }, mute)).toBe("The game works, voice will not");
    expect(meaning({ here: mute, game: FAST }).join()).not.toContain("IT department");
    expect(hasLines({ here: mute }).at(-1)).toMatchObject({ name: "Voice", tone: "part" });
  });

  it("tells each way of voice apart", () => {
    const says = (voice: Voice): string[] =>
      hasLines({ here: HERE, voice })
        .filter(({ name }) => name.startsWith("Voice"))
        .map((line) => line.says);
    const other = "does not get through; not needed, another way works";
    expect(says(ways(false, true, true))).toEqual([other, "works", "works"]);
    expect(says(ways(false, false, false))).toEqual(Array(3).fill("does not get through"));
    expect(says(ways(false, true, "none")).at(-1)).toBe("not offered by our server now");
    // The connection broke before its turn: that is nothing our server has said.
    expect(says(ways(false, true)).at(-1)).toBe("not tested");
  });
});

describe("the text for the IT department", () => {
  const hosts = {
    ...{ site: "site.test", game: "game.site.test", voice: "game.site.test" },
    ...{ relay: "voice.site.test", account: "abc.on.aws" },
  };
  it("has the answer, every address and every port", () => {
    const found = { here: HERE, game: { is: "blocked", web: true } } as Found;
    const text = itText(found, hosts, new Date("2027-01-04T10:00:00Z"), "60 frames a second: yes");
    for (const part of [
      "Result: The game is blocked.",
      "2027-01-04 10:00 UTC, Edge 143 on Windows",
      "the WebSocket (HTTP Upgrade) does not",
      "site.test, TCP 443",
      "game.site.test, TCP 443",
      "game.site.test, UDP 7882",
      "game.site.test, TCP 7881",
      "voice.site.test, TCP 443",
      "abc.on.aws, TCP 443",
      "players' pages while the game server is off",
      "- 60 frames a second: yes",
    ]) {
      expect(text).toContain(part);
    }
  });
});

describe("why the part with the server cannot run", () => {
  it("says when it can", () => {
    expect(whyNot({ left: 2 })).toBeUndefined();
    expect(whyNot("signed-out")).toContain("your team lead");
    expect(whyNot({ left: 3, why: "no-session" })).toContain("requested a session or a free trial");
    const again = "2027-01-05T10:15:00Z";
    expect(whyNot({ left: 0, why: "checks-used", again })).toMatch(/from Tuesday.* \d\d:15/);
  });
});

/** The clock goes on only with the waiting. */
function waiting(upFrom: number, hereFrom: number, tells = true) {
  let time = 0;
  let asked = 0;
  const done = waitForServer({
    now: () => time,
    sleep: async (ms) => void (time += ms),
    health: async () => {
      // A name that leads nowhere is noticed only after a while.
      if (time < hereFrom) time += 4000;
      return time >= hereFrom ? { checks: true } : undefined;
    },
    up: async () => {
      asked++;
      if (!tells) throw new Error("offline");
      return time >= upFrom;
    },
  });
  return done.then((is) => ({ is, time, asked }));
}
const MIN = 60_000;

describe("waiting for the game server", () => {
  it("goes on as soon as this browser reaches it, and asks our service seldom", async () => {
    expect(await waiting(0, 0)).toEqual({ is: "up", time: 0, asked: 0 });
    const { is, asked } = await waiting(3 * MIN, 3 * MIN);
    expect(is).toBe("up");
    expect(asked).toBeLessThan(12);
  });

  it("calls it blocked only if our service has reached it for a while", async () => {
    const { is, time } = await waiting(2 * MIN, Infinity);
    expect(is).toBe("blocked");
    // The network may remember for a minute that the name led nowhere.
    expect(time).toBeGreaterThan(3.5 * MIN);
    expect((await waiting(2 * MIN, 3 * MIN)).is).toBe("up");
  });

  it("blames nobody if it did not start, or nobody could tell", async () => {
    expect((await waiting(Infinity, Infinity)).is).toBe("silent");
    expect((await waiting(0, Infinity, false)).is).toBe("unknown");
  });

  it("asks whether the server has gone before it calls a connection unsteady", async () => {
    const why = (there: boolean, up: () => Promise<boolean>) =>
      whyBroken({ health: async () => (there ? {} : undefined), up });
    expect(await why(true, async () => false)).toBe("unsteady");
    expect(await why(false, async () => true)).toBe("unsteady");
    expect(await why(false, async () => false)).toBe("silent");
    expect(await why(false, () => Promise.reject(new Error("offline")))).toBe("unknown");
  });

  it("does not take a server from before the test for a blocked one", async () => {
    const wait = { up: async () => true, health: async () => ({}) };
    expect(await waitForServer(wait)).toBe("old");
  });
});

describe("the parts on this computer", () => {
  it("call a browser too old whenever the game's own page does", () => {
    const able = readFileSync(join(import.meta.dirname, "../../game/public/able.js"), "utf8");
    /** Whether the game's page stops this browser. */
    const stopped = (page: Record<string, unknown>): boolean => {
      const part = { querySelector: () => ({}), hidden: true };
      const document = {
        ...{ documentElement: { className: "" }, getElementById: () => part },
        createElement: (tag: string) =>
          tag === "script" ? page.script : { getContext: () => ({ getExtension: () => null }) },
      };
      const window = { ...page, document, location: { href: "" } };
      new Function("window", "document", "navigator", "Object", able)(
        ...[window, document, { userAgent: "" }, page.Object],
      );
      return !part.hidden;
    };
    const whole = {
      ...{ script: { noModule: false }, WebSocket: 1, Object: { hasOwn: 1 } },
      ...{ AbortSignal: { timeout: 1 }, CSS: { supports: () => true } },
    };
    const current = (page: Record<string, unknown>): boolean =>
      isCurrent({ ...page, document: { createElement: () => page.script } } as never);
    expect([stopped(whole), current(whole)]).toEqual([false, true]);
    for (const lack of [
      ...[{ script: {} }, { Object: {} }, { AbortSignal: {} }, { AbortSignal: undefined }],
      ...[{ CSS: undefined }, { CSS: { supports: () => false } }],
    ]) {
      const page = { ...whole, ...lack };
      expect([stopped(page), current(page)], JSON.stringify(lack)).toEqual([true, false]);
    }
    const without: Record<string, unknown> = { ...whole };
    delete without.WebSocket;
    expect([stopped(without), current(without)]).toEqual([true, false]);
  });

  it("find the files of the start in the game's page", () => {
    const page =
      '<meta name="compressed-art"><meta name="art-sizes" content="atlas/a.webp:20 bc7/a.bc7:40 x:0">';
    expect(startFiles(page)).toEqual({
      compressed: true,
      sizes: new Map([
        ["atlas/a.webp", 20],
        ["bc7/a.bc7", 40],
      ]),
    });
    // What a proxy may show in its place.
    expect(startFiles("<h1>Blocked</h1>")).toEqual({ compressed: false, sizes: new Map() });
  });

  it("notice a file that was changed on the way", () => {
    const page = new Uint8Array(8 + 16);
    new Uint32Array(page.buffer, 0, 2).set([4, 4]);
    expect(isWhole(page.buffer, true)).toBe(true);
    expect(isWhole(page.buffer.slice(0, 20), true)).toBe(false);
    const text = (words: string): ArrayBuffer => new TextEncoder().encode(words).buffer;
    expect(isWhole(text("RIFF....WEBPVP8 "), false)).toBe(true);
    expect(isWhole(text("<html>Blocked</html>"), false)).toBe(false);
  });

  it("take the middle one and the longest of the round trips", () => {
    expect(figures([30, 200, 20, 25, 28])).toEqual({ median: 28, worst: 200 });
  });
});

describe("one way of the sound at a time", () => {
  const udp = "candidate:1 1 udp 2130706431 203.0.113.20 7882 typ host";
  const tcp = "candidate:2 1 tcp 1671430143 203.0.113.20 7881 typ host tcptype passive";
  it("knows which way an address is for", () => {
    expect([fits("udp", udp), fits("udp", tcp), fits("tcp", udp), fits("tcp", tcp)]).toEqual([
      ...[true, false, false, true],
    ]);
  });
  it("leaves the others out of the description", () => {
    const sdp = ["v=0", `a=${udp}`, `a=${tcp}`, "a=end-of-candidates", ""].join("\r\n");
    expect(only("tcp", sdp)).toBe(["v=0", `a=${tcp}`, "a=end-of-candidates", ""].join("\r\n"));
    // The relay sends to all of our server's addresses.
    expect(only("tls", sdp)).toBe(sdp);
  });
});
