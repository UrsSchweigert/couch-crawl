import { Button, HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  ARENA,
  DYING_TICKS,
  DropKind,
  GEAR_GOLD,
  GEAR_TICKS,
  Rng,
  STAIR_TICKS,
  addEnemy,
  addHero,
  breakContainer,
  catchUp,
  createWorld,
  generateFloor,
  leaveGear,
  lookOf,
  looksOf,
  maxHealth,
  might,
  rollRarity,
  step,
  takeGear,
  weaponLook,
  type World,
} from "../src/index";

const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
};
function pair(): World {
  const world = createWorld(5, ARENA);
  addHero(world, 0, HeroClass.Warrior);
  addHero(world, 1, HeroClass.Cleric);
  Object.assign(world.heroes[0]!, { x: 200, y: 200 });
  Object.assign(world.heroes[1]!, { x: 500, y: 200 });
  return world;
}

describe("gear", () => {
  it("looks plain, fine or grand by its rarity", () => {
    expect([0, 1, 2, 3, 4, 5].map(lookOf)).toEqual([0, 0, 1, 1, 2, 2]);
    const world = pair();
    expect(looksOf(world.heroes[0]!)).toEqual([0, 0]);
    takeGear(world, world.heroes[0]!, 0, 5);
    takeGear(world, world.heroes[0]!, 1, 2);
    expect(looksOf(world.heroes[0]!)).toEqual([2, 1]);
    expect([0, 1, 7].map((owner) => weaponLook(world, { owner }))).toEqual([2, 0, 0]);
  });

  it("replaces only what is worse; the rest is gold", () => {
    const world = pair();
    const hero = world.heroes[0]!;
    takeGear(world, hero, 1, 3);
    expect([hero.gear, maxHealth(hero), hero.health]).toEqual([[0, 3, 0], 196, 196]);
    for (const rarity of [3, 1]) takeGear(world, hero, 1, rarity);
    expect([hero.gear[1], world.gold]).toEqual([3, 2 * GEAR_GOLD]);
    takeGear(world, hero, 0, 5);
    expect(might(hero)).toBe(135);
  });

  it("is only for its owner, who gets it from afar after a while", () => {
    const world = pair();
    const [a, b] = world.heroes;
    leaveGear(world, b!, { x: 200, y: 200 });
    run(world, GEAR_TICKS - 1);
    expect(world.drops).toHaveLength(1);
    run(world, 1);
    expect(world.drops).toHaveLength(0);
    expect([a!.gear, b!.gear].map((g) => g.filter(Boolean).length)).toEqual([0, 1]);
  });

  it("comes from an elite for everybody near", () => {
    const world = pair();
    const enemy = addEnemy(world, 1, 260, 300)!;
    enemy.elite = true;
    enemy.health = 0;
    world.heroes[1]!.x = 900;
    run(world, 2);
    expect(world.drops.map((d) => d.owner)).toEqual([0]);
    run(world, DYING_TICKS + 5);
    expect(world.drops).toHaveLength(1);
  });

  it("in a barrel is for whoever broke it", () => {
    const world = createWorld(1, generateFloor(8));
    addHero(world, 0);
    addHero(world, 1);
    for (let i = 0; i < 400; i++) {
      world.broken[0] = false;
      breakContainer(world, 0, world.heroes[1]);
    }
    const gear = world.drops.filter((d) => d.kind === DropKind.Gear);
    expect(gear.length).toBeGreaterThan(20);
    expect(gear.length).toBeLessThan(60);
    expect(gear.every((d) => d.owner === 1)).toBe(true);
  });

  it("gets better from place to place", () => {
    const rng = new Rng(3);
    const seen = [0, 1, 2].map(
      (place) => new Set(Array.from({ length: 500 }, () => rollRarity(place, rng))),
    );
    expect(seen.map((s) => [...s].sort())).toEqual([
      [1, 2, 3],
      [1, 2, 3, 4],
      [2, 3, 4, 5],
    ]);
    expect(rollRarity(0, rng, 4)).toBe(4);
  });

  it("shortens the cooldowns with a charm, that of Stealth too", () => {
    const world = pair();
    const hero = world.heroes[0]!;
    hero.gear[2] = 5;
    const press = (buttons: number): void =>
      step(world, new Map([[0, { stickX: 0, stickY: 0, buttons }]]));
    press(Button.Skill1);
    expect(hero.skillCooldown[0]).toBe(240 * 0.8);
    hero.heroClass = HeroClass.Ranger;
    hero.stealthTicks = 1;
    press(0);
    expect(hero.skillCooldown[2]).toBe(1800 * 0.8);
  });

  it("is not lost on the stairs, and given to who starts further down", () => {
    const world = createWorld(3, generateFloor(3, 1));
    addHero(world, 0);
    const hero = world.heroes[0]!;
    world.spawnPacks = world.exitOpen = true;
    leaveGear(world, hero, { x: 0, y: 0 });
    Object.assign(hero, world.room.exit!, { ready: true });
    run(world, STAIR_TICKS + 1);
    expect(world.room.level).toBe(2);
    expect(hero.gear.filter(Boolean)).toHaveLength(1);
    const deep = createWorld(3, generateFloor(3, 7));
    addHero(deep, 0);
    catchUp(deep, deep.heroes[0]!);
    expect(deep.heroes[0]!.gear.every((rarity) => rarity >= 2)).toBe(true);
  });
});
