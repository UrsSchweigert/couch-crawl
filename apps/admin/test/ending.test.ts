import { describe, expect, it } from "vitest";
import { afterEnding, beforeEnding, canReopen, isOver } from "../src/ending";

const HOUR = 60 * 60 * 1000;

describe("ending a session", () => {
  it("says first that the booking ends, how much time is left, and what else there is", () => {
    const text = beforeEnding(true, 2.5 * HOUR, 0);
    expect(text).toContain("ends your booking for everybody");
    expect(text).toContain("2 h 30 min are left");
    expect(text).toContain("New run");
    expect(beforeEnding(false, undefined, 0)).toContain("ends the session for everybody:");
  });

  it("is known when the server no longer answers, by the last that was heard", () => {
    expect(isOver("running", undefined, 5)).toBe(false);
    expect(isOver("running", 6, 5)).toBe(false);
    expect(isOver("running", 5, 5)).toBe(true);
    expect(isOver("ended", 6, 5)).toBe(true);
  });

  it("can be taken back only while there is time", () => {
    expect([canReopen(undefined, 5), canReopen(6, 5), canReopen(5, 5)]).toEqual([
      true,
      true,
      false,
    ]);
    expect(afterEnding(HOUR, 0)).toContain("open the session again until");
    expect(afterEnding(HOUR, HOUR)).not.toContain("again");
  });
});
