import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetLater } from "../src/parts";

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
