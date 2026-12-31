import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetLater, lostWords } from "../src/parts";
import { askSession } from "../src/ready";

/** Draws a page for a while, one picture every `every` ms. */
let every = 16;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  vi.stubGlobal("requestAnimationFrame", (look: () => void) => setTimeout(look, every));
  vi.stubGlobal("cancelAnimationFrame", (next: number) => clearTimeout(next));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a first tap that waits for the second", () => {
  it("is forgotten after 4 seconds", () => {
    every = 16;
    const done = vi.fn();
    forgetLater(done);
    vi.advanceTimersByTime(3900);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    vi.advanceTimersByTime(10_000);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("waits longer on a computer that draws two pictures a second, but not for ever", () => {
    every = 500;
    const done = vi.fn();
    forgetLater(done);
    vi.advanceTimersByTime(14_000);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(done).toHaveBeenCalledTimes(1);

    every = 3000;
    const slower = vi.fn();
    forgetLater(slower);
    vi.advanceTimersByTime(21_000);
    expect(slower).toHaveBeenCalledTimes(1);
  });

  it("is not forgotten once it is stopped", () => {
    every = 16;
    const done = vi.fn();
    forgetLater(done)();
    vi.advanceTimersByTime(30_000);
    expect(done).not.toHaveBeenCalled();
  });
});

describe("controls that lost their session", () => {
  const still = { over: false, gone: false, moved: false, early: false };

  it("ask the server, which names the start of one that opens later", async () => {
    vi.stubGlobal("window", { location: { hostname: "localhost" } });
    const asked = (status: number, body: unknown) =>
      askSession("ABCDEFGH", async () => new Response(JSON.stringify(body), { status }));
    const start = "2027-01-05T10:00:00.000Z";
    expect(await asked(200, { start, opens: start })).toBe("later");
    expect(await asked(200, { pictures: true })).toBe("there");
    expect(await asked(200, { ended: true })).toBe("there");
    expect(await asked(404, {})).toBe("gone");
    expect(await asked(503, {})).toBe("silent");
    const down = askSession("ABCDEFGH", () => Promise.reject(new TypeError("no network")));
    expect(await down).toBe("silent");
  });

  it("say why, and nothing while the server may only be away", () => {
    const title = (more: object) => lostWords({ ...still, ...more })?.[0];
    expect(title({})).toBeUndefined();
    expect(title({ early: true })).toBeUndefined();
    expect(title({ moved: true, early: true })).toBe("This session was moved");
    expect(title({ gone: true, early: true })).toBe("This session is closed");
    expect(title({ gone: true })).toBe("Nobody answers");
    expect(title({ gone: true, over: true })).toBe("This session is over");
  });
});
