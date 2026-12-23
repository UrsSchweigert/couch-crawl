import { describe, expect, it } from "vitest";
import {
  ELITE_NAMES,
  addHero,
  createWorld,
  eliteName,
  generateFloor,
  openSecret,
  step,
} from "../src/index";

/** The names a floor's elites have, by its elite packs. */
const on = (run: number, level: number): (string | undefined)[] => {
  const room = generateFloor(run + level, level);
  return room.packs.filter((p) => p.elite).map((_, nth) => eliteName(room, nth));
};

describe("the names of elites", () => {
  it("are all different, short and plain enough to be said", () => {
    const all = ELITE_NAMES.flat();
    expect(new Set(all.map((name) => name.toLowerCase())).size).toBe(all.length);
    for (const name of all) expect(name).toMatch(/^(?=.{5,17}$)[A-Z][a-z]+( [A-Z][a-z]+)?$/);
  });

  it("come once in a run, from the place of the floor", () => {
    for (let run = 1; run <= 25; run++) {
      const names = Array.from({ length: 9 }, (_, i) => on(run, i + 1));
      expect(names.map((n) => n.length)).toEqual([5, 5, 2, 5, 5, 2, 5, 5, 2]);
      expect(new Set(names.flat()).size).toBe(36);
      names.forEach((list, i) => {
        for (const name of list) expect(ELITE_NAMES[Math.floor(i / 3)]).toContain(name);
      });
    }
  });

  it("follow from the seed, also once a wall has fallen in, and differ between runs", () => {
    const room = generateFloor(12, 2);
    expect(eliteName(openSecret(room), 3)).toBe(eliteName(generateFloor(12, 2), 3));
    expect(new Set(Array.from({ length: 20 }, (_, run) => on(run, 1)[0])).size).toBeGreaterThan(5);
  });

  it("go with the packs, in whatever order the party meets them", () => {
    const room = generateFloor(8, 1);
    const packs = room.packs.filter((p) => p.elite);
    for (const nth of [4, 0, 2]) {
      const world = createWorld(7, room);
      world.spawnPacks = true;
      addHero(world);
      const { x, y } = packs[nth]!;
      Object.assign(world.heroes[0]!, { x, y });
      step(world, new Map());
      const leader = world.enemies.find((e) => e.elite && Math.hypot(e.x - x, e.y - y) < 100);
      expect(leader?.nth).toBe(nth);
    }
  });
});
