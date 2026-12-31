import { describe, expect, it, vi } from "vitest";
import {
  ASK_ACCOUNT_AGAIN_MS,
  laterOf,
  untilOpen,
  type AccountAnswer,
  type Later,
  type ServerAnswer,
} from "../src/waiting";

const START = new Date("2027-01-05T10:00:00Z");
/** One that opens at its start, as an older server or account service says it. */
const AT_START: Later = { opens: START, start: START };

/** A server that is up from `up` on (seconds before the start), with the clock moved by sleeping. */
async function wait(options: {
  from: number;
  up: number;
  account?: () => AccountAnswer;
}): Promise<{ titles: string[]; accountCalls: number; serverCalls: number; at: number }> {
  let now = START.getTime() - options.from * 1000;
  const titles: string[] = [];
  let accountCalls = 0;
  let serverCalls = 0;
  const { account } = options;
  await untilOpen({
    server: async (): Promise<ServerAnswer> => {
      if (++serverCalls > 1000) return "join";
      if (now < START.getTime() - options.up * 1000) return undefined;
      return now < START.getTime() ? AT_START : "join";
    },
    account: account && (async () => (accountCalls++, account())),
    show: (title) => {
      if (titles.at(-1) !== title) titles.push(title);
    },
    starting: () => {
      if (titles.at(-1) !== "Starting") titles.push("Starting");
    },
    sleep: async (ms) => void (now += ms),
    now: () => now,
  });
  return { titles, accountCalls, serverCalls, at: (now - START.getTime()) / 1000 };
}

describe("waiting for a booked session", () => {
  it("shows the time while the server is stopped and asks the account service seldom", async () => {
    const run = await wait({ from: 3600, up: 600, account: () => AT_START });
    expect(run.titles).toEqual(["Not yet open"]);
    expect(run.accountCalls).toBe(Math.ceil((3000 * 1000) / ASK_ACCOUNT_AGAIN_MS));
    expect(run.at).toBeLessThan(30);
  });

  it("keeps trying when the time has begun and the server is not up yet", async () => {
    const run = await wait({ from: 60, up: -60, account: () => AT_START });
    expect(run.titles).toEqual(["Not yet open", "Starting"]);
    expect(run.at).toBe(60);
  });

  it("says why a link is dead, and still asks the server", async () => {
    for (const [why, title] of [
      ["not-found", "This link does not work"],
      ["link-waiting", "Not confirmed yet"],
      ["link-cancelled", "This session does not take place"],
      ["link-over", "This session is over"],
    ] as const) {
      const run = await wait({ from: 700, up: 600, account: () => why });
      expect(run.titles).toEqual([title, "Not yet open"]);
      expect(run.accountCalls).toBe(1);
    }
  });

  it("does not let anybody join a session that the server does not know", async () => {
    const show = vi.fn();
    const answers: ServerAnswer[] = ["none", "none", "ended"];
    const server = async (): Promise<ServerAnswer> => answers.shift();
    const waiting = { server, show, starting: () => {}, sleep: async () => {}, now: () => 0 };
    expect(await untilOpen(waiting)).toBe("ended");
    expect(show.mock.calls.map(([title]) => title)).toEqual(
      Array(2).fill("This link does not work"),
    );
    // No account service here to say more, so this is all that is known.
    expect(show.mock.calls[0]![1]).toContain("ask your team lead");
  });

  it("opens ten minutes before the start, and says so", async () => {
    const early = laterOf({ start: START.toISOString(), opens: "2027-01-05T09:50:00.000Z" })!;
    let now = START.getTime() - 3600_000;
    const show = vi.fn();
    const starting = vi.fn();
    await untilOpen({
      // Woken in time; until then the account service says the same.
      server: async () =>
        now < START.getTime() - 1200_000 ? undefined : now < early.opens.getTime() ? early : "join",
      account: async () => early,
      ...{ show, starting },
      sleep: async (ms) => void (now += ms),
      now: () => now,
    });
    expect((START.getTime() - now) / 60_000).toBeCloseTo(10, 0);
    expect(show.mock.calls[0]![1]).toMatch(
      /^Your session begins on .*2027.* You can join 10 minutes before\. Leave this page open/,
    );
    expect(starting).not.toHaveBeenCalled();
  });

  it("takes an answer without an opening time for one that opens at the start", () => {
    expect(laterOf({ start: START.toISOString() })).toEqual(AT_START);
    expect(laterOf({ pictures: true })).toBeUndefined();
  });

  it("connects at once without an account service, or without its answer", async () => {
    expect((await wait({ from: 3600, up: 600 })).serverCalls).toBe(1);
    const run = await wait({ from: 3600, up: 600, account: () => undefined });
    expect(run).toMatchObject({ titles: [], serverCalls: 1, accountCalls: 1 });
  });
});
