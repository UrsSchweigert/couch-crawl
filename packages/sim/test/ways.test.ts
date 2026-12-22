import { describe, expect, it } from "vitest";
import { HeroWays, distanceMap, generateFloor, nextStep } from "../src/index";

describe("kept ways across a floor", () => {
  it("are the same as worked out afresh, also after a change of floor", () => {
    const ways = new HeroWays(2);
    for (const seed of [1, 2]) {
      const room = generateFloor(seed);
      const paths = { ...room, solid: room.walls as boolean[] };
      // More targets than are kept, and one of them again.
      for (const to of [room.exit!, room.packs[2]!, room.packs[3]!, room.exit!]) {
        const fresh = distanceMap(paths, to);
        expect(ways.map(room, to)).toEqual(fresh);
        expect(ways.next(room, room.spawn, to)).toEqual(nextStep(paths, fresh, room.spawn));
      }
    }
  });
});
