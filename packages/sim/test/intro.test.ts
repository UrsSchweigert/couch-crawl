import { describe, expect, it } from "vitest";
import {
  ALL_INTROS,
  EnemyState,
  EnemyType,
  FILMED,
  INTRO_TICKS,
  hashWorld,
  isIntroduced,
  resumeRun,
  saveRun,
  skipIntro,
  step,
  type World,
} from "../src/index";
import { bossWorld } from "./bossBots";

/** Three heroes in the arena of a boss who still sleeps. */
function waiting(level = 3): World {
  const world = bossWorld(level, 3);
  world.intros = ALL_INTROS;
  // The first tick puts the boss there; nobody counts yet.
  const places = world.heroes.map((h) => h && { x: h.x, y: h.y });
  for (const hero of world.heroes) if (hero) hero.away = true;
  step(world, new Map());
  world.heroes.forEach((hero, i) => hero && Object.assign(hero, places[i], { away: false }));
  return world;
}
const boss = (world: World) => world.enemies.find((e) => e.id === world.bosses[0]?.id)!;
const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map([[0, { stickX: 1, stickY: 0, buttons: 0 }]]));
};

describe("a boss's introduction", () => {
  it.each([3, 6, 9, 10])("comes when the party has reached the boss of floor %i", (level) => {
    const world = waiting(level);
    expect(world.introTicks).toBe(0);
    run(world, 1);
    expect(world.introTicks).toBe(INTRO_TICKS);
    expect(boss(world).state).not.toBe(EnemyState.Asleep);
  });

  it("holds everything still, so that nobody is hurt", () => {
    const world = waiting();
    run(world, 1);
    const hero = world.heroes[0]!;
    // A circle that would land on them at once.
    const shot = { id: 900, x: hero.x, y: hero.y, fuse: 1, targetSlot: 0, power: 100 };
    world.shots.push(shot);
    const before = structuredClone({ hero, boss: boss(world), ticks: world.runTicks });
    const { tick } = world;
    run(world, INTRO_TICKS);
    expect(world.tick).toBe(tick + INTRO_TICKS);
    expect(world.introTicks).toBe(0);
    expect({ hero, boss: boss(world), ticks: world.runTicks }).toEqual(before);
    run(world, 1);
    expect(hero.x).toBeGreaterThan(before.hero.x);
  });

  it.each(["dodgeTicks", "hopTicks"] as const)("ends a leap under way: %s", (leap) => {
    const world = waiting();
    world.heroes[1]![leap] = 10;
    run(world, 1);
    expect(world.introTicks).toBe(INTRO_TICKS);
    expect(world.heroes[1]![leap]).toBe(0);
  });

  it("can be skipped, and comes once a run and boss", () => {
    const world = waiting();
    expect(skipIntro(world)).toBe(false);
    run(world, 5);
    const hash = hashWorld(world);
    expect(skipIntro(world)).toBe(true);
    expect(hashWorld(world)).not.toBe(hash);
    expect(world.introTicks).toBe(0);
    boss(world).state = EnemyState.Asleep;
    run(world, 2);
    expect(boss(world).state).not.toBe(EnemyState.Asleep);
    expect(world.introTicks).toBe(0);
  });

  it("is not shown again after a restart from the last boss beaten", () => {
    const world = waiting();
    const saved = saveRun(world);
    world.introsSeen = 0b11;
    const again = resumeRun(saved, world, []);
    expect(again).toMatchObject({ intros: ALL_INTROS, introsSeen: 0b11, introTicks: 0 });
  });

  it("is shown in the released game for all four bosses", () => {
    const { Clapper, Morel, Hog, King } = EnemyType;
    const bosses = [Clapper, Morel, Hog, King];
    expect(bosses.filter((boss) => isIntroduced(boss, FILMED))).toEqual(bosses);
    expect(bosses.filter((boss) => isIntroduced(boss, ALL_INTROS))).toEqual(bosses);
    for (const level of [3, 6, 9, 10]) {
      const world = waiting(level);
      world.intros = FILMED;
      run(world, 1);
      expect(boss(world).state).not.toBe(EnemyState.Asleep);
      expect(world.introTicks).toBe(INTRO_TICKS);
    }
  });

  it("is left out for a boss without one", () => {
    const world = waiting();
    world.intros = ALL_INTROS & ~1;
    run(world, 1);
    expect(boss(world).state).not.toBe(EnemyState.Asleep);
    expect(world.introTicks).toBe(0);
  });
});
