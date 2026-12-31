/** Trouble is told once when it begins and once when it is over (docs/operator-alerts.md). */
import { readFileSync } from "node:fs";
import { noCredits } from "@couch-crawl/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryDatabase, type Booking, type Step } from "../src/database";
import { DynamoWatch, type Stored } from "../src/dynamo";
import { askGame, createFunction } from "../src/lambda";
import { MailRefused, type Mail } from "../src/mail";
import { Refusal } from "../src/refusal";
import {
  BEAT,
  KINDS,
  LARGE_BYTES,
  MemoryWatch,
  TROUBLES,
  Watch,
  alertMail,
  type ServerHealth,
  type Trouble,
} from "../src/watch";
import { FAKE_KEYS } from "../src/stripe/fake";
import { sign } from "../src/stripe/signature";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const START = Date.parse("2027-01-05T10:00:00Z");
const OPERATOR = "boss@example.test";
const UP: ServerHealth = {
  ...{ idleSeconds: 0, players: 4, upSeconds: 900 },
  ...{ interrupted: 0, mailsFailed: 0 },
};

let errors: string[];
let beats: number;
beforeEach(() => {
  errors = [];
  beats = 0;
  vi.spyOn(console, "error").mockImplementation((text: string) => void errors.push(text));
  vi.spyOn(console, "log").mockImplementation(
    (text: string) => void (beats += Number(text === BEAT)),
  );
});
afterEach(() => void vi.restoreAllMocks());

class Sized extends MemoryDatabase {
  bytes = 1000;
  broken: Error | undefined;
  override atomically<T>(work: Parameters<MemoryDatabase["atomically"]>[0]): Promise<T> {
    return this.broken ? Promise.reject(this.broken) : (super.atomically(work) as Promise<T>);
  }
}

function setup() {
  const s = {
    time: START,
    server: UP as ServerHealth | null,
    machine: "running" as string | Error,
    asked: 0,
    mailDown: false,
    keys: FAKE_KEYS as typeof FAKE_KEYS | undefined,
    mails: [] as { to: string; mail: Mail }[],
    database: new Sized(),
    store: new MemoryWatch(),
    /** What the mails since the last look are about. */
    news: (): string[] =>
      s.mails.splice(0).map(({ mail }) => mail.subject.slice("Wickwardens, ".length)),
    book: (booking: Partial<Booking> = {}) =>
      s.database.atomically((tx) =>
        tx.putBooking({
          ...{ id: "b", email: "lead@example.test", kind: "play", size: "small", start: START },
          ...{ code: "ABCDEFGH", state: "booked", held: [] },
          ...booking,
        } as Booking),
      ),
    account: () =>
      s.database.atomically((tx) =>
        tx.putAccount({
          email: "lead@example.test",
          credits: noCredits(),
          created: 0,
        }),
      ),
    tick: (minutes = 0): Promise<unknown> => {
      s.time += minutes * MINUTE;
      return handler({ source: "aws.events" });
    },
    call: (method: string, path: string, headers = {}, body?: unknown) =>
      handler({
        requestContext: { http: { method, sourceIp: "192.0.2.1" } },
        ...{ rawPath: path, headers },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }) as Promise<{ statusCode: number }>,
  };
  const handler = createFunction({
    ...{ database: s.database, watch: s.store, now: () => s.time, operators: [OPERATOR] },
    ...{ key: "k", serverKey: "server key", site: "https://x.test/play/" },
    accountPage: "https://x.test/admin/account.html",
    stripe: {
      mode: "test",
      // Nobody listens there.
      url: "http://127.0.0.1:1",
      keys: async () => s.keys ?? Promise.reject(new Error("no parameter")),
    },
    mail: {
      send: async (to, mail) => {
        if (s.mailDown) throw new MailRefused("no");
        s.mails.push({ to, mail });
      },
    },
    wake: async () => {
      if (s.machine instanceof Error) throw s.machine;
      return s.machine;
    },
    askServer: async () => {
      s.asked++;
      return s.server;
    },
  });
  return s;
}
const trouble = (id: Trouble): string => `trouble: ${KINDS[id].title}`;
const over = (id: Trouble): string => `over: ${KINDS[id].title}`;

describe("a game server that does not answer", () => {
  it("is told before the start, once, and once more when it answers again", async () => {
    const s = setup();
    await s.book();
    s.time = START - 24 * MINUTE;
    s.server = null;
    s.machine = "pending";
    await s.tick();
    expect(s.asked).toBe(0);
    // It has had five minutes: now it should be there.
    s.machine = "running";
    await s.tick(5);
    expect(s.news()).toEqual([trouble("server-silent")]);
    await s.tick(5);
    await s.tick(5);
    expect(s.news()).toEqual([]);
    s.server = UP;
    await s.tick(5);
    expect(s.news()).toEqual([]);
    await s.tick(5);
    expect(s.news()).toEqual([over("server-silent")]);
    await s.tick(5);
    expect(s.news()).toEqual([]);
  });

  it("is no trouble without a session, or while it wakes up again from its sleep", async () => {
    const s = setup();
    s.server = null;
    await s.tick();
    expect(s.asked).toBe(0);
    await s.book();
    s.server = { ...UP, players: 0, idleSeconds: 1700 };
    await s.tick();
    // It is just going to sleep, then it is started, then it is there.
    s.server = null;
    await s.tick(5);
    s.machine = "pending";
    await s.tick(3);
    s.server = { ...UP, players: 0, upSeconds: 200 };
    await s.tick(5);
    expect(s.news()).toEqual([]);
  });

  it("is told if it goes on starting, or cannot be started", async () => {
    const s = setup();
    await s.book();
    s.server = null;
    s.machine = "pending";
    await s.tick();
    expect(s.news()).toEqual([]);
    await s.tick(5);
    await s.tick(5);
    expect(s.news()).toEqual([trouble("server-silent")]);
    const other = setup();
    await other.book();
    other.server = null;
    other.machine = new Error("no start function");
    // AWS calls again: the start is tried once more within a minute.
    await expect(other.tick()).rejects.toThrow("no start function");
    expect(other.news()).toEqual([trouble("server-silent")]);
  });
});

describe("a session that was confirmed, paid or moved shortly before its start", () => {
  const at = (minutes: number): number => START - minutes * MINUTE;
  const steps = (...told: [Step["what"], number][]): Partial<Booking> => ({
    history: told.map(([what, minutes]) => ({ what, at: at(minutes) })),
  });
  /** What the timer tells at each of these minutes before the start; the machine runs, silent. */
  async function told(looks: number[], ...bookings: Partial<Booking>[]): Promise<string[][]> {
    const s = setup();
    for (const [i, more] of bookings.entries()) await s.book({ id: `b${i}`, ...more });
    s.server = null;
    s.machine = "running";
    const news: string[][] = [];
    for (const minutes of looks) {
      s.time = at(minutes);
      await s.tick();
      news.push(s.news());
    }
    return news;
  }
  const silent = [trouble("server-silent")];

  it.each<[string, [Step["what"], number][]]>([
    [
      "confirmed",
      [
        ["requested", 60],
        ["confirmed", 15],
      ],
    ],
    [
      "paid",
      [
        ["requested", 90],
        ["confirmed", 60],
        ["paid", 15],
      ],
    ],
    [
      "moved",
      [
        ["requested", 900],
        ["confirmed", 800],
        ["moved", 15],
      ],
    ],
  ])("%s: the server has time to start, and is missed after that", async (_, was) => {
    expect(await told([13, 8, 3], steps(...was))).toEqual([[], [], silent]);
  });

  it("confirmed as the server falls due, or once the session is on", async () => {
    expect(await told([17, 12, 7], steps(["confirmed", 19]))).toEqual([[], [], silent]);
    expect(await told([-1, -6, -11], steps(["paid", 1]))).toEqual([[], [], silent]);
  });

  it("does not excuse a server that cannot be started", async () => {
    const s = setup();
    await s.book(steps(["confirmed", 15]));
    s.time = at(13);
    s.server = null;
    s.machine = new Error("no start function");
    await expect(s.tick()).rejects.toThrow("no start function");
    expect(s.news()).toEqual(silent);
  });

  it("does not excuse a server that another session needs, nor one with time enough", async () => {
    const other = { start: at(-15), ...steps(["confirmed", 15]) };
    expect(await told([13], steps(["confirmed", 600]), other)).toEqual([silent]);
    expect(await told([20], steps(["confirmed", 30]))).toEqual([silent]);
    // From before there was a history.
    expect(await told([13], {})).toEqual([silent]);
  });
});

describe("a game server that restarted", () => {
  it("is told if people were playing, and once for each time", async () => {
    const s = setup();
    await s.book();
    await s.tick();
    s.server = { ...UP, upSeconds: 100, interrupted: 4 };
    await s.tick(5);
    expect(s.news()).toEqual([trouble("server-restarted")]);
    s.server = { ...UP, upSeconds: 400, interrupted: 4 };
    await s.tick(5);
    s.server = { ...UP, upSeconds: 2200, interrupted: 4 };
    await s.tick(30);
    expect(s.news()).toEqual([over("server-restarted")]);
    s.server = { ...UP, upSeconds: 20, interrupted: 2 };
    await s.tick(5);
    expect(s.news()).toEqual([trouble("server-restarted")]);
  });

  it("is no news if nobody played, if it is long ago, or from an older server", async () => {
    for (const server of [
      { ...UP, upSeconds: 100 },
      { ...UP, upSeconds: 5000, interrupted: 4 },
      { idleSeconds: 0, players: 3 },
    ]) {
      const s = setup();
      await s.book();
      s.server = server;
      await s.tick();
      expect(s.news()).toEqual([]);
    }
  });
});

describe("the account service itself", () => {
  it("tells of repeated failures, not of one", async () => {
    const s = setup();
    s.database.broken = new Error("no table");
    await s.call("GET", "/link/ABCDEFGH");
    s.database.broken = undefined;
    await s.tick();
    expect(s.news()).toEqual([]);
    s.database.broken = new Error("no table");
    for (let i = 0; i < 2; i++) await s.call("GET", "/link/ABCDEFGH");
    s.database.broken = undefined;
    await s.tick(5);
    expect(s.news()).toEqual([trouble("service-failing")]);
    await s.tick(30);
    expect(s.news()).toEqual([over("service-failing")]);
  });

  it("shows no sign of life while the timer cannot do its work, and tells of the second time", async () => {
    const s = setup();
    await s.tick();
    expect(beats).toBe(1);
    s.database.broken = new Error("no table");
    await expect(s.tick(5)).rejects.toThrow("no table");
    expect(s.news()).toEqual([]);
    await expect(s.tick(1)).rejects.toThrow("no table");
    expect(s.news()).toEqual([trouble("service-failing")]);
    expect(beats).toBe(1);
  });

  it("writes little, however much fails", async () => {
    const s = setup();
    const save = vi.spyOn(s.store, "save");
    s.database.broken = new Error("no table");
    for (let i = 0; i < 50; i++) await s.call("GET", "/link/ABCDEFGH");
    expect(save).toHaveBeenCalledTimes(3);
  });

  it("tells that the store is large, and that it is full", async () => {
    const s = setup();
    s.database.bytes = LARGE_BYTES;
    await s.tick();
    expect(s.news()).toEqual([]);
    s.database.bytes = LARGE_BYTES + 1;
    await s.tick(5);
    expect(s.news()).toEqual([trouble("store-large")]);
    s.database.broken = new Refusal(503, "store-full");
    expect((await s.call("GET", "/link/ABCDEFGH")).statusCode).toBe(503);
    s.database.broken = undefined;
    await s.tick(5);
    expect(s.news()).toEqual([trouble("store-full")]);
  });

  it("tells of refused mails once mails go out again, and has the alarm go off until then", async () => {
    const s = setup();
    s.mailDown = true;
    await s.call("POST", "/signin/code", {}, { email: "lead@example.test" });
    await s.tick();
    await s.tick(5);
    expect(beats).toBe(0);
    s.mailDown = false;
    await s.tick(5);
    expect(s.news()).toEqual([trouble("mails-refused")]);
    expect(beats).toBe(1);
    await s.tick(60);
    expect(s.news()).toEqual([over("mails-refused")]);
  });

  it("tells of invitations that the game server could not send", async () => {
    const s = setup();
    await s.book();
    await s.tick();
    s.server = { ...UP, upSeconds: 1200, mailsFailed: 2 };
    await s.tick(5);
    expect(s.news()).toEqual([trouble("mails-refused")]);
  });

  describe("with a message for /stripe", () => {
    const about = (id: unknown) => ({
      livemode: false,
      data: { object: { object: "invoice", id } },
    });
    const post = async (s: ReturnType<typeof setup>, body: unknown, secret = "whsec_wrong") => {
      const seconds = Math.floor(s.time / 1000);
      const signature = `t=${seconds},v1=${sign(JSON.stringify(body), secret, seconds)}`;
      return (await s.call("POST", "/stripe", { "stripe-signature": signature }, body)).statusCode;
    };
    const billed = async () => {
      const s = setup();
      const bill = { id: "a", booking: "b", invoice: "in_ours", state: "paid", wanted: "open" };
      await s.database.atomically((tx) =>
        tx.putBill({ ...bill, made: START, fetched: START, fee: 1, products: [] } as never),
      );
      return s;
    };

    it("tells of a wrong signature only if it is about an invoice of ours", async () => {
      const s = await billed();
      for (const body of [{}, null, 7, about("in_none"), about({ id: 1 }), { data: "x" }]) {
        expect(await post(s, body)).toBe(400);
      }
      await s.tick();
      expect(s.news()).toEqual([]);
      expect(await post(s, about("in_ours"))).toBe(400);
      await s.tick(5);
      expect(s.news()).toEqual([trouble("stripe-unheard")]);
      // Junk does not keep it up.
      for (let hour = 0; hour < 6; hour++) {
        expect(await post(s, about("in_none"))).toBe(400);
        await s.tick(60);
      }
      expect(s.news()).toEqual([over("stripe-unheard")]);
    });

    it("says nothing of the setup script asking before the keys can be read", async () => {
      const s = await billed();
      s.keys = undefined;
      const probe = { object: "event", type: "crawl.setup", livemode: false, data: { object: {} } };
      for (let n = 0; n < 4; n++) expect(await post(s, probe)).toBe(503);
      await s.tick();
      expect(s.news()).toEqual([]);
    });

    it("says nothing of the setup script's test message, whatever refuses it", async () => {
      const s = await billed();
      // Made for the other mode, as if the service had not switched yet.
      const probe = { object: "event", type: "crawl.setup", livemode: true, data: { object: {} } };
      expect(await post(s, probe)).toBe(400);
      await s.tick();
      expect(s.news()).toEqual([]);
    });

    it("tells if the keys cannot be read, or if a signed one cannot be followed up", async () => {
      const s = await billed();
      s.keys = undefined;
      expect(await post(s, {})).toBe(503);
      await s.tick();
      expect(s.news()).toEqual([trouble("stripe-unheard")]);
      const other = await billed();
      expect(await post(other, about("in_ours"), FAKE_KEYS.webhooks[0])).toBe(503);
      await other.tick();
      expect(other.news()).toEqual([trouble("stripe-unheard")]);
    });
  });

  it("does not fail at whatever anybody sends", async () => {
    const s = setup();
    const email = "lead@example.test";
    const odd = [{ toString: 1, valueOf: 1 }, [{ toString: 1 }], [[]], null, 7, true, "", "\0"];
    for (const value of odd) {
      const codes = await s.call("POST", "/signin/code", {}, { email, known: [value, value] });
      expect([202, 429]).toContain(codes.statusCode);
      for (const body of [
        { email, code: value, ticket: "a" },
        { email, code: "123456", ticket: value },
        { email: value, code: "123456", ticket: "a" },
      ]) {
        const { statusCode } = await s.call("POST", "/signin", {}, body);
        const isText = [body.email, body.code, body.ticket].every((v) => typeof v === "string");
        expect(isText ? [400, 401] : [400]).toContain(statusCode);
      }
      for (const [method, path] of [
        ["POST", "/signin/code"],
        ["POST", "/signin"],
        ["POST", "/stripe"],
      ] as const) {
        expect((await s.call(method, path, {}, value)).statusCode).toBe(400);
      }
    }
    expect((await s.store.load())?.data.notes ?? {}).toEqual({});
  });
});

describe("a trouble that keeps coming back", () => {
  const failing = async (s: ReturnType<typeof setup>) => {
    s.database.broken = new Error("no table");
    for (let i = 0; i < 3; i++) await s.call("GET", "/link/ABCDEFGH");
    s.database.broken = undefined;
  };

  it("is a few mails a day, and a later one is told again", async () => {
    const s = setup();
    const begun: number[] = [];
    // For a day: three failures, then silence until it is over.
    for (let minute = 0; minute < 24 * 60; minute += 40) {
      await failing(s);
      await s.tick(5);
      if (s.news().includes(trouble("service-failing"))) begun.push(minute / 60);
      await s.tick(35);
      s.news();
    }
    expect(begun).toHaveLength(5);
    expect(begun[1]).toBeLessThan(1);
    expect(beats).toBe(72);
    // Something real, once the last mail is six hours old.
    await s.tick(6 * 60);
    s.news();
    await failing(s);
    await s.tick(5);
    expect(s.news()).toEqual([trouble("service-failing")]);
  });

  it("is told later if it stays, and the panel knows that it is held back", async () => {
    const s = setup();
    for (let i = 0; i < 2; i++) {
      await failing(s);
      await s.tick(1);
      await s.tick(35);
    }
    expect(s.news()).toHaveLength(4);
    const watch = new Watch({
      ...{ store: s.store, now: () => s.time, operators: [], panel: "" },
      mail: { send: async () => {} },
    });
    await failing(s);
    await s.tick(5);
    expect(s.news()).toEqual([]);
    expect(await watch.view()).toMatchObject([{ told: false, held: true }]);
    // Another kind has nothing to do with it.
    s.database.bytes = LARGE_BYTES + 1;
    await s.tick(5);
    expect(s.news()).toEqual([trouble("store-large")]);
    for (let i = 0; i < 12 * 6; i++) {
      await failing(s);
      await s.tick(5);
    }
    expect(s.news()).toEqual([trouble("service-failing")]);
    expect(await watch.view()).toMatchObject([{ told: true }, { told: true }]);
  });

  it("does not hold back a game server that is silent for the third time", async () => {
    const s = setup();
    for (let i = 0; i < 3; i++) {
      await s.book({ start: s.time });
      s.server = null;
      await s.tick(1);
      expect(s.news()).toEqual([trouble("server-silent")]);
      s.server = UP;
      await s.tick(10);
      s.news();
    }
  });
});

describe("the mails", () => {
  it("go to the operator only, name nobody, and a sample can be had", async () => {
    const s = setup();
    await s.book();
    s.server = null;
    await s.tick();
    const [{ to, mail }] = s.mails as [{ to: string; mail: Mail }];
    expect(to).toBe(OPERATOR);
    expect(mail.text).toContain("Tue, 5 January 2027, 11:00 CET");
    expect(mail.text).toContain("https://x.test/admin/operator.html");
    expect(mail.text).not.toMatch(/lead@|ABCDEFGH/);
    expect(mail.text).toMatch(/^Hello,\n\nYou receive this mail because/);
    expect(mail.text).toMatch(/\n\nWickwardens team$/);
  });

  it("are not sent twice by two timers at once", async () => {
    const s = setup();
    await s.book();
    s.server = null;
    await Promise.all([s.tick(), s.tick()]);
    expect(s.news()).toEqual([trouble("server-silent")]);
  });

  it("are explained on the operator's page, every one of them", () => {
    const page = readFileSync(new URL("../../../docs/operator-alerts.md", import.meta.url), "utf8");
    for (const id of TROUBLES as readonly Trouble[]) {
      expect(page).toContain(`## ${KINDS[id].title}\n`);
      expect(alertMail(id, START, false, "").body).toContain("What to do first:\n1. ");
    }
  });
});

describe("a session during which the game server is away", () => {
  const kept = (s: ReturnType<typeof setup>) =>
    s.database.atomically<Booking>((tx) => tx.bookings()[0]!);

  it("has failed once its time is over, also when the machine cannot be started", async () => {
    const s = setup();
    await s.account();
    await s.book({ held: ["small"], signs: { asked: true, missed: true } });
    s.time = START - 10 * MINUTE;
    s.server = null;
    s.machine = new Error("no machine");
    for (let i = 0; i < 50; i++) await s.tick(5).catch(() => undefined);
    expect((await kept(s)).state).toBe("booked");
    s.machine = "running";
    s.mails.length = 0;
    // It ended four hours after the start, and is judged half an hour later.
    for (let i = 0; i < 6; i++) await s.tick(5);
    expect((await kept(s)).state).toBe("failed");
    const toLead = s.mails.filter(({ to }) => to === "lead@example.test");
    expect(toLead.map(({ mail }) => mail.subject)).toEqual([
      "We are sorry: your Wickwardens session failed",
    ]);
    await s.tick(5);
    expect(s.mails.filter(({ to }) => to === "lead@example.test")).toHaveLength(1);
  });

  it("has failed too if the server is back only after the last look of its time", async () => {
    const s = setup();
    await s.account();
    await s.book({ held: ["small"], signs: { asked: true, missed: true } });
    s.time = START - 10 * MINUTE;
    s.server = null;
    for (let i = 0; i < 49; i++) await s.tick(5);
    s.time += MINUTE;
    await s.call("GET", "/session/ABCDEFGH", { "x-server-key": "server key" });
    expect((await kept(s)).looks!.heard).toBe(true);
    s.server = UP;
    const asked = s.asked;
    for (let i = 0; i < 7; i++) await s.tick(5);
    // Once after the end, and no more.
    expect(s.asked).toBe(asked + 1);
    expect((await kept(s)).state).toBe("failed");
  });

  it("is told of again if the mail service refuses the mail, but not for ever", async () => {
    const s = setup();
    await s.account();
    await s.book({ held: ["small"], signs: { asked: true, missed: true } });
    s.time = START - 10 * MINUTE;
    s.server = null;
    for (let i = 0; i < 50; i++) await s.tick(5);
    s.mailDown = true;
    for (let i = 0; i < 6; i++) await s.tick(5);
    expect((await kept(s)).toTell).toMatchObject({ tries: 2 });
    const sorry = () => s.mails.filter(({ to }) => to === "lead@example.test");
    const copy = structuredClone(await kept(s));
    s.mailDown = false;
    await s.tick(5);
    await s.tick(5);
    expect(sorry()).toHaveLength(1);
    expect((await kept(s)).toTell).toBeUndefined();
    await s.database.atomically((tx) => tx.putBooking(copy));
    s.mailDown = true;
    for (let i = 0; i < 3; i++) await s.tick(5);
    expect((await kept(s)).toTell).toBeDefined();
    await s.tick(5);
    expect((await kept(s)).toTell).toBeUndefined();
    expect((await kept(s)).state).toBe("failed");
  });

  it("has not if the server answered all the time", async () => {
    const s = setup();
    await s.book({ signs: { opened: true } });
    s.time = START - 10 * MINUTE;
    for (let i = 0; i < 60; i++) await s.tick(5);
    const { state, judged } = await kept(s);
    expect([state, judged?.look]).toEqual(["booked", undefined]);
    expect(judged).toBeDefined();
  });
});

describe("asking the game server", () => {
  it("goes by its public name, tries twice, and takes only a proper answer", async () => {
    const asked: string[] = [];
    const answers = [new Response("<html>"), Response.json({ idleSeconds: 3, players: 0 })];
    const ask = async (url: unknown): Promise<Response> => {
      asked.push(String(url));
      return answers.shift() ?? Promise.reject(new Error("silent"));
    };
    const site = "https://wickwardens.example/play/";
    expect(await askGame(site, ask as typeof fetch, 0)).toMatchObject({ idleSeconds: 3 });
    expect(asked[0]).toBe("https://game.wickwardens.example/health");
    expect(await askGame(site, ask as typeof fetch, 0)).toBeNull();
    expect(asked).toHaveLength(4);
  });
  it("is told what the account service has signed, and nothing else", async () => {
    const heads: unknown[] = [];
    const ask = async (_url: unknown, init?: RequestInit): Promise<Response> => {
      heads.push(init?.headers);
      throw new Error("no answer");
    };
    const site = "https://wickwardens.example/play/";
    const once = { tries: 1, ms: 100 };
    await askGame(site, ask as typeof fetch, 0, { ...once, told: "ticket" });
    await askGame(site, ask as typeof fetch, 0, once);
    expect(heads).toEqual([{ "x-check": "ticket" }, undefined]);
  });
});

describe("on the table", () => {
  it("is an item of its own, written on condition", async () => {
    const items = new Map<string, Stored>();
    const store = new DynamoWatch({
      get: async (key) => items.get(key),
      put: async (key, item, seen) => {
        if ((items.get(key)?.version ?? 0) !== seen) return false;
        items.set(key, item);
        return true;
      },
    });
    expect(await store.load()).toBeUndefined();
    const data = { open: {}, notes: {}, silent: HOUR };
    expect(await store.save(data, 0)).toBe(true);
    expect(await store.save(data, 0)).toBe(false);
    expect(await store.load()).toEqual({ version: 1, data });
    expect([...items.keys()]).toEqual(["watch"]);
  });
});
