import { Button, HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  ARENA,
  addHero,
  createWorld,
  dummyEnemy,
  generateFloor,
  hashWorld,
  packWorld,
  removeHero,
  step,
  takeFelt,
  unpackWorld,
  type HeroInput,
  type World,
} from "../src/index";

const { Warrior, Cleric, Ranger } = HeroClass;
const press = (buttons: number, target?: number): HeroInput => ({
  ...{ stickX: 0, stickY: 0, buttons, aimX: 1, aimY: 0 },
  ...(target === undefined ? {} : { target }),
});

function party(...classes: (0 | 1 | 2)[]): World {
  const world = createWorld(1, ARENA, "normal");
  classes.forEach((heroClass, slot) => {
    addHero(world, slot, heroClass);
    Object.assign(world.heroes[slot]!, { x: 200, y: 100 + slot * 60 });
  });
  world.felt = [];
  return world;
}
function run(world: World, inputs: Record<number, HeroInput>, ticks: number): void {
  const all = new Map(Object.entries(inputs).map(([slot, input]) => [Number(slot), input]));
  for (let t = 0; t < ticks; t++) step(world, t === 0 ? all : new Map());
}

describe("what a hero's own blows and heals have done", () => {
  it("is told once, with whose it was, whom it was for and where", () => {
    const world = party(Warrior, Ranger);
    world.enemies.push(dummyEnemy(500, 240, 100, 1000), dummyEnemy(501, 300, 160, 1000));
    run(world, { 0: press(Button.Attack), 1: press(Button.Attack) }, 30);
    const felt = takeFelt(world);
    expect(felt).toHaveLength(2);
    expect(felt).toContainEqual({ by: 0, heal: false, of: 500, x: 240, y: 100, amount: 12 });
    expect(felt).toContainEqual({ by: 1, heal: false, of: 501, x: 300, y: 160, amount: 11 });
    expect(takeFelt(world)).toEqual([]);
  });

  it("counts the whole of the last blow, and nothing against a shield", () => {
    const world = party(Warrior);
    const [weak, shielded] = [dummyEnemy(500, 240, 100, 3), dummyEnemy(501, 235, 110, 1000)];
    shielded.immune = true;
    world.enemies.push(weak, shielded);
    run(world, { 0: press(Button.Attack) }, 20);
    expect(takeFelt(world).map(({ of, amount }) => [of, amount])).toEqual([[500, 12]]);
  });

  it("is the healer's heal, as much as there was to heal", () => {
    const world = party(Cleric, Warrior);
    const [healer, hurt] = [world.heroes[0]!, world.heroes[1]!];
    hurt.health = 170;
    world.enemies.push(dummyEnemy(500, 500, 500, 1000));
    run(world, { 0: press(Button.Skill1, 1) }, 40);
    expect(takeFelt(world)).toEqual([
      { by: 0, heal: true, of: 1, x: hurt.x, y: hurt.y, amount: 10 },
    ]);
    // A potion is one's own. What comes back by itself is nobody's.
    healer.health = 5;
    run(world, { 0: press(Button.Potion) }, 60);
    expect(takeFelt(world)).toMatchObject([{ by: 0, heal: true, of: 0 }]);
  });

  it("is nobody's once the Cleric of a circle has left, whoever comes into the slot", () => {
    for (const next of [undefined, Ranger]) {
      const world = party(Cleric, Warrior);
      const hurt = world.heroes[1]!;
      hurt.health = 20;
      world.enemies.push(dummyEnemy(500, 500, 500, 1000));
      run(world, { 0: press(Button.Skill2) }, 30);
      expect(world.zones).toHaveLength(1);
      expect(takeFelt(world).every(({ by }) => by === 0)).toBe(true);
      removeHero(world, 0);
      if (next !== undefined) addHero(world, 0, next);
      const before = hurt.health;
      run(world, {}, 60);
      expect(hurt.health).toBeGreaterThan(before);
      expect(takeFelt(world)).toEqual([]);
      expect(world.heroes[0]?.stats.healing ?? 0).toBe(0);
      // The potion of whoever is still there is their own.
      run(world, { 1: press(Button.Potion) }, 1);
      expect(takeFelt(world)).toMatchObject([{ by: 1, heal: true, of: 1 }]);
    }
  });

  it("changes neither the run nor its save, and is not kept where nobody asks", () => {
    const [told, plain] = [true, false].map((asks) => {
      const world = createWorld(5, generateFloor(5, 2), "normal");
      addHero(world, 0, Warrior);
      world.spawnPacks = true;
      const { x, y } = world.heroes[0]!;
      world.enemies.push(dummyEnemy(500, x + 40, y, 1000));
      if (asks) world.felt = [];
      run(world, { 0: press(Button.Attack) }, 30);
      return world;
    }) as [World, World];
    expect(told.felt).toHaveLength(1);
    expect(plain.felt).toBeUndefined();
    expect(hashWorld(told)).toBe(hashWorld(plain));
    expect(packWorld(told)).toEqual(packWorld(plain));
    expect(unpackWorld(packWorld(told))?.felt).toBeUndefined();
  });
});
