import { describe, expect, it, vi } from "vitest";
import {
  ASK_ACCOUNT_AGAIN_MS,
  untilOpen,
  type AccountAnswer,
  type ServerAnswer,
} from "../src/waiting";

const START = new Date("2027-01-05T10:00:00Z");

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
      return now < START.getTime() ? START : "join";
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
    const run = await wait({ from: 3600, up: 600, account: () => START });
    expect(run.titles).toEqual(["Not yet open"]);
    expect(run.accountCalls).toBe(Math.ceil((3000 * 1000) / ASK_ACCOUNT_AGAIN_MS));
    expect(run.at).toBeLessThan(30);
  });

  it("keeps trying when the time has begun and the server is not up yet", async () => {
    const run = await wait({ from: 60, up: -60, account: () => START });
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

  it("connects at once without an account service, or without its answer", async () => {
    expect((await wait({ from: 3600, up: 600 })).serverCalls).toBe(1);
    const run = await wait({ from: 3600, up: 600, account: () => undefined });
    expect(run).toMatchObject({ titles: [], serverCalls: 1, accountCalls: 1 });
  });
});
