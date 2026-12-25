import { describe, expect, it } from "vitest";
import { Button, HeroClass } from "@couch-crawl/protocol";
import {
  addHero,
  createWorld,
  distanceMap,
  EBB_STEP_TICKS,
  EBB_STEPS,
  ebbOf,
  FINAL_FLOOR,
  generateFloor,
  questSpots,
  Shrine,
  SHRINE_TICKS,
  shrinesFor,
  shrineUsed,
  standingShrines,
  step,
  type World,
} from "../src/index";
import { armour, circleSize, heroSpeed, might, swingArc, volleyArrows } from "../src/strength";

const press = (world: World, slot: number, buttons = Button.Use): void => {
  step(world, new Map([[slot, { stickX: 0, stickY: 0, buttons }]]));
  step(world, new Map());
};

describe("where shrines stand", () => {
  it("has five reachable places of five kinds on floors 1 to 9, and none elsewhere", () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (let level = 0; level <= FINAL_FLOOR; level++) {
        const room = generateFloor(seed * 100, level);
        if (level === 0 || level === FINAL_FLOOR) {
          expect(room.shrines).toBeUndefined();
          continue;
        }
        const shrines = room.shrines!;
        expect(shrines.length, `seed ${seed} floor ${level}`).toBe(5);
        expect(new Set(shrines.map((s) => s.type)).size).toBe(5);
        const open = { ...room, solid: room.walls as boolean[] };
        for (const shrine of shrines) {
          const steps = distanceMap(open, shrine);
          const start =
            Math.floor(room.spawn.y / room.tile) * room.columns +
            Math.floor(room.spawn.x / room.tile);
          expect(steps[start]).toBeGreaterThanOrEqual(0);
          for (const spot of questSpots(room)) {
            expect(Math.hypot(spot.x - shrine.x, spot.y - shrine.y)).toBeGreaterThan(40);
          }
        }
      }
    }
  }, 60_000);

  it("stands about one for two heroes, and never fewer than there were", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(shrinesFor)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    const world = createWorld(1, generateFloor(100, 1));
    for (let i = 0; i < 3; i++) addHero(world);
    step(world, new Map());
    expect(standingShrines(world)).toHaveLength(2);
    world.heroes[2] = undefined;
    world.heroes[1] = undefined;
    step(world, new Map());
    expect(standingShrines(world)).toHaveLength(2);
    // As after the stairs away and back.
    world.shrineCount = 0;
    step(world, new Map());
    expect(standingShrines(world)).toHaveLength(2);
  });
});

describe("taking a shrine", () => {
  const beside = (type: number, heroClass: (typeof HeroClass)[keyof typeof HeroClass]) => {
    const world = createWorld(1, generateFloor(100, 1));
    const slot = addHero(world, undefined, heroClass);
    step(world, new Map());
    const spot = world.room.shrines![0]!;
    spot.type = type;
    const hero = world.heroes[slot]!;
    [hero.x, hero.y] = [spot.x, spot.y];
    return { world, hero, slot };
  };

  it("gives the one who presses Use the boon for three minutes, once", () => {
    const { world, hero, slot } = beside(Shrine.Hare, HeroClass.Warrior);
    const pace = hero.speed;
    press(world, slot);
    expect(hero.shrine).toBe(Shrine.Hare);
    expect(shrineUsed(world, 0)).toBe(true);
    expect(hero.speed).toBeGreaterThan(pace);
    for (let t = 0; t < SHRINE_TICKS; t++) step(world, new Map());
    expect(hero.shrine).toBe(Shrine.None);
    expect(hero.speed).toBe(pace);
    press(world, slot);
    expect(hero.shrine).toBe(Shrine.None);
  });

  it("gives nothing to who is too far or down", () => {
    const far = beside(Shrine.Hare, HeroClass.Warrior);
    far.hero.x += 45;
    press(far.world, far.slot);
    expect(far.hero.shrine).toBe(Shrine.None);
    const down = beside(Shrine.Hare, HeroClass.Warrior);
    down.hero.health = 0;
    press(down.world, down.slot);
    expect(shrineUsed(down.world, 0)).toBe(false);
  });

  it("does what each one says", () => {
    const plain = { heroClass: HeroClass.Warrior };
    expect(might({ ...plain, shrine: Shrine.Ember })).toBe(might(plain) + 20);
    expect(armour({ ...plain, shrine: Shrine.Tortoise }, false)).toBe(20);
    expect(heroSpeed({ ...plain, shrine: Shrine.Hare })).toBeGreaterThan(heroSpeed(plain));
    expect(swingArc({ ...plain, shrine: Shrine.Knack })).toBe(-1);
    const cleric = { heroClass: HeroClass.Cleric };
    expect(circleSize({ ...cleric, shrine: Shrine.Knack }).radius).toBe(
      circleSize(cleric).radius + 40,
    );
    const ranger = { heroClass: HeroClass.Ranger };
    expect(volleyArrows({ ...ranger, shrine: Shrine.Knack })).toBe(volleyArrows(ranger) + 4);
  });
});

describe("the end of a boon", () => {
  it("is told in steps of five seconds over the last fifteen", () => {
    expect(ebbOf(SHRINE_TICKS)).toBe(EBB_STEPS);
    expect(ebbOf(3 * EBB_STEP_TICKS + 1)).toBe(4);
    expect([3, 2, 1].map((n) => ebbOf(n * EBB_STEP_TICKS))).toEqual([3, 2, 1]);
    expect(ebbOf(1)).toBe(1);
    expect(ebbOf(0)).toBe(0);
  });
});
