import { Button } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  CLEARED_TICKS,
  DropKind,
  TRAP_WARN_TICKS,
  TrapPhase,
  addHero,
  breakContainer,
  createWorld,
  generateFloor,
  isSolidAt,
  step,
  type World,
} from "../src/index";

const IDLE = { stickX: 0, stickY: 0, buttons: 0 };

function setup(seed = 8): World {
  const world = createWorld(seed, generateFloor(seed));
  addHero(world, 0);
  return world;
}

const run = (world: World, ticks: number, buttons = 0): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map([[0, { ...IDLE, buttons }]]));
};

describe("barrels, crates and drops", () => {
  it("places them the same for everybody", () => {
    const floor = generateFloor(8);
    expect(floor.containers.length).toBeGreaterThan(5);
    expect(floor.containers).toEqual(generateFloor(8).containers);
    expect(floor.traps).toEqual(generateFloor(8).traps);
  });

  it("breaks one with a swing, once", () => {
    const world = setup();
    const hero = world.heroes[0]!;
    const at = world.room.containers[0]!;
    const [dx, dy] = [
      [-20, 0],
      [20, 0],
      [0, -20],
      [0, 20],
    ].find(([x, y]) => !isSolidAt(world.room, at.x + x!, at.y + y!))!;
    [hero.x, hero.y] = [at.x + dx!, at.y + dy!];
    run(world, 1, Button.Attack);
    expect(world.broken[0]).toBe(true);
    const left = world.drops.length;
    breakContainer(world, 0);
    expect(world.drops).toHaveLength(left);
  });

  it("gives gold to the party and keeps a potion for the hurt", () => {
    const world = setup();
    const hero = world.heroes[0]!;
    const { x, y } = hero;
    world.drops = [
      { x, y, kind: DropKind.Gold },
      { x, y, kind: DropKind.Potion },
    ];
    run(world, 1);
    expect(world.gold).toBeGreaterThan(0);
    expect(world.drops.map((d) => d.kind)).toEqual([DropKind.Potion]);
    hero.health = 50;
    run(world, 1);
    expect(hero.health).toBeGreaterThan(50);
    expect(world.drops).toEqual([]);
  });
});

describe("a wipe", () => {
  it("takes back what was found on the floor", () => {
    const world = setup();
    world.spawnPacks = true;
    world.gold = 50;
    world.broken[0] = true;
    world.heroes[0]!.health = 0;
    run(world, CLEARED_TICKS + 1);
    expect([world.gold, world.broken[0]]).toEqual([0, false]);
  });
});

describe("traps", () => {
  it("warn first, and hurt only who stays", () => {
    for (const stays of [true, false]) {
      const world = setup();
      const hero = world.heroes[0]!;
      const trap = world.room.traps[0]!;
      const home = { x: hero.x, y: hero.y };
      [hero.x, hero.y] = [trap.x, trap.y];
      run(world, 1);
      expect(world.traps[0]!.phase).toBe(TrapPhase.Warning);
      if (!stays) Object.assign(hero, home);
      run(world, TRAP_WARN_TICKS);
      expect(world.traps[0]!.phase).toBe(TrapPhase.Up);
      expect(hero.health).toBe(stays ? 80 : 100);
    }
  });
});
