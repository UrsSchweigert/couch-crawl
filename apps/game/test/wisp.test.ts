import { describe, expect, it } from "vitest";
import { generateFloor, type Point } from "@couch-crawl/sim";
import { BACK_RANGE, WAIT_RANGE, Wisp } from "../src/wisp";

const room = generateFloor(101, 1);
const chamber = room.secret!.chamber;
const away = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

describe("the guide light", () => {
  it("waits for the party, and gets there if the party follows", () => {
    const wisp = new Wisp();
    let hero: Point = room.spawn;
    let at = wisp.step(room, [chamber], [hero], 16)!;
    // Nobody follows: it goes its distance and stays.
    for (let i = 0; i < 2000; i++) at = wisp.step(room, [chamber], [hero], 16)!;
    expect(away(at, hero)).toBeLessThanOrEqual(WAIT_RANGE + 5);
    // The hero keeps up.
    for (let i = 0; i < 20000 && away(at, chamber) > 60; i++) {
      hero = at;
      at = wisp.step(room, [chamber], [hero], 16)!;
    }
    expect(away(at, chamber)).toBeLessThanOrEqual(60);
  });

  it("comes back to a party that has strayed, and is gone with nothing left to show", () => {
    const wisp = new Wisp();
    wisp.step(room, [chamber], [room.spawn], 16);
    const elsewhere = { x: room.spawn.x + BACK_RANGE * 3, y: room.spawn.y };
    expect(away(wisp.step(room, [chamber], [elsewhere], 16)!, elsewhere)).toBeLessThan(5);
    expect(wisp.step(room, [], [elsewhere], 16)).toBeUndefined();
  });
});
