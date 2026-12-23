import { describe, expect, it } from "vitest";
import { SIGNAL_SHOWN_MS } from "@couch-crawl/protocol";
import { Calls, edgePoint, freeHeight, oneEach } from "../src/signals";

describe("calls", () => {
  it("shows one of each kind from a player and lets it go after a while", () => {
    const calls = new Calls();
    calls.add(1, "here", 0);
    calls.add(1, "help", 0);
    calls.add(1, "here", 1000);
    expect(calls.active(1000)).toHaveLength(2);
    expect(calls.active(SIGNAL_SHOWN_MS).map((c) => c.signal)).toEqual(["here"]);
    expect(calls.active(SIGNAL_SHOWN_MS + 1000)).toEqual([]);
  });

  it("points at the border only to what is off the screen", () => {
    expect(edgePoint(10, -10, 100, 50)).toBeUndefined();
    expect(edgePoint(400, 0, 100, 50)).toMatchObject({ x: 100, y: 0, angle: 0 });
    expect(edgePoint(50, -200, 100, 50)).toMatchObject({ x: 12.5, y: -50 });
  });

  it("shows one word for each player, help first, and none on top of another", () => {
    const calls = new Calls();
    calls.add(1, "help", 0);
    calls.add(1, "here", 0);
    calls.add(2, "here", 0);
    expect(oneEach(calls.active(0)).map((c) => [c.slot, c.signal])).toEqual([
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
