import { describe, expect, it } from "vitest";
import { Calls, edgePoint, freeHeight, oneEach } from "../src/signals";

describe("calls", () => {
  it("keeps a call until it is turned off and shows nobody their own", () => {
    const calls = new Calls();
    expect(calls.set(1, "here", true)).toBe(true);
    expect(calls.set(1, "here", true)).toBe(false);
    calls.set(2, "help", true);
    expect(calls.others(2)).toEqual([{ slot: 1, signal: "here" }]);
    expect(calls.set(1, "here", false)).toBe(false);
    expect(calls.has(1, "here")).toBe(false);
  });

  it("points at the border only to what is off the screen", () => {
    expect(edgePoint(10, -10, 100, 50)).toBeUndefined();
    expect(edgePoint(400, 0, 100, 50)).toMatchObject({ x: 100, y: 0, angle: 0 });
    expect(edgePoint(50, -200, 100, 50)).toMatchObject({ x: 12.5, y: -50 });
  });

  it("shows one word for each player, help first, and none on top of another", () => {
    const calls = new Calls();
    calls.set(1, "help", true);
    calls.set(1, "here", true);
    calls.set(2, "here", true);
    expect(oneEach(calls.others(undefined)).map((c) => [c.slot, c.signal])).toEqual([
      [1, "help"],
      [2, "here"],
    ]);
    const taken = [
      { x: 0, y: 0 },
      { x: 0, y: 22 },
    ];
    expect(freeHeight(10, 0, taken)).toBe(44);
    expect(freeHeight(500, 0, taken)).toBe(0);
  });
});
