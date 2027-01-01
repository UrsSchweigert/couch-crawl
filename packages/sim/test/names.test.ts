import { describe, expect, it } from "vitest";
import {
  ELITE_NAMES,
  FOUNDRY_ELITES,
  RUNS_APART,
  RUN_STEP,
  addHero,
  createWorld,
  eliteName,
  firstSeed,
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
    for (const list of ELITE_NAMES.slice(0, 3)) expect(list.length).toBe(RUNS_APART * 12);
    expect(ELITE_NAMES[3]!.length).toBeGreaterThanOrEqual(2 * 2 * FOUNDRY_ELITES);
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

  it("come once in a session, however often it starts anew", { timeout: 60_000 }, () => {
    for (let session = 1; session <= 25; session++) {
      const base = firstSeed(session * 0x1234567, 0);
      const names = Array.from({ length: RUNS_APART }, (_, run) =>
        Array.from({ length: 9 }, (_, i) => on(base + run * RUN_STEP, i + 1)).flat(),
      ).flat();
      expect(names.length).toBe(RUNS_APART * 36);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it("come once in the Foundry, for two runs of a session", () => {
    const base = firstSeed(7, 0);
    const names = [0, RUN_STEP].flatMap((run) =>
      [11, 12].flatMap((level) => on(base + run, level)),
    );
    expect(names.length).toBe(48);
    expect(new Set(names).size).toBe(48);
    for (const name of names) expect(ELITE_NAMES[3]).toContain(name);
  });

  it("go with runs that share no floor", () => {
    const base = firstSeed(99, 0);
    const seeds = Array.from({ length: RUNS_APART }, (_, run) =>
      Array.from({ length: 11 }, (_, level) => base + run * RUN_STEP + level),
    ).flat();
    expect(new Set(seeds).size).toBe(seeds.length);
  });

  it("follow from the seed, also once a wall has fallen in, and differ between runs", () => {
    const room = generateFloor(12, 2);
    expect(eliteName(openSecret(room), 3)).toBe(eliteName(generateFloor(12, 2), 3));
    const firsts = Array.from({ length: 20 }, (_, n) => on(firstSeed(n, 0), 1)[0]);
    expect(new Set(firsts).size).toBeGreaterThan(5);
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
