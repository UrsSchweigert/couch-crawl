/** The host of a kick-off: a ghost who walks along and is nothing to the game. */
import { HOST_SLOT, HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  HERO_RADIUS,
  addGhost,
  addHero,
  createWorld,
  generateFloor,
  hashWorld,
  heroCount,
  isSolidAt,
  moveGhost,
  removeGhost,
  standIn,
  step,
  HeroWays,
  type HeroInput,
  type World,
} from "../src/index";
import { resetRoom } from "../src/world";

const CLASSES = Object.values(HeroClass);

/** Ten heroes played by bots, from the yard or on a floor with everything on it. */
function party(level: number, ghost: boolean): World {
  const world = createWorld(5, generateFloor(77, level));
  world.spawnPacks = true;
  world.quests = 3;
  for (let i = 0; i < 10; i++) {
    const hero = world.heroes[addHero(world, undefined, CLASSES[i % CLASSES.length])]!;
    hero.away = hero.bot = i > 0;
  }
  if (ghost) addGhost(world);
  return world;
}

/** Everything but the ghost, as one number. */
const without = (world: World): number => hashWorld({ ...world, ghost: undefined });

describe("the host's ghost", () => {
  it.each([0, 1, 5, 7, 10])("changes nothing for ten heroes on floor %i", (level) => {
    const [plain, haunted] = [party(level, false), party(level, true)];
    const ways = [new HeroWays(), new HeroWays()];
    for (let t = 0; t < 1500; t++) {
      [plain, haunted].forEach((world, i) => {
        const inputs = new Map<number, HeroInput>();
        for (const hero of world.heroes)
          if (hero) inputs.set(hero.slot, standIn(world, hero, ways[i]!));
        // Into everything, with every button.
        const [stickX, stickY] = [Math.cos(t / 90), Math.sin(t / 140)];
        inputs.set(HOST_SLOT, { stickX, stickY, buttons: 0xffff });
        step(world, inputs);
      });
      if (t % 50 === 0) expect(without(haunted)).toBe(without(plain));
    }
    expect(without(haunted)).toBe(without(plain));
    expect(heroCount(haunted)).toBe(10);
    expect(haunted.ghost).toBeDefined();
  });

  it("does nothing where it stands: no pack, trap, secret, shrine, gold or door", () => {
    for (const level of [1, 4, 8]) {
      const world = createWorld(1, generateFloor(9, level));
      world.spawnPacks = true;
      addGhost(world);
      step(world, new Map());
      const before = without(world);
      const { tick } = world;
      const { packs, traps, containers, doors, secret, exit, up } = world.room;
      const spots = [
        ...packs,
        ...traps,
        ...containers,
        ...doors,
        ...(secret?.spots ?? []),
        exit,
        up,
      ];
      for (const spot of spots) {
        if (!spot) continue;
        Object.assign(world.ghost!, { x: spot.x, y: spot.y });
        for (let t = 0; t < 5; t++) {
          step(world, new Map([[HOST_SLOT, { stickX: 0, stickY: 0, buttons: 0xffff }]]));
        }
      }
      world.tick = tick;
      expect(world.enemies).toEqual([]);
      expect(world.packsSpawned.some(Boolean)).toBe(false);
      expect(world.explored.size).toBe(0);
      world.runTicks = 1;
      world.floorTicks[level] = 1;
      expect(without(world)).toBe(before);
    }
  });

  it("starts on the stage and comes along by the stairs, into no wall", () => {
    const world = createWorld(1, generateFloor(3, 0));
    addGhost(world);
    expect(world.ghost).toMatchObject(world.room.stage!);
    for (let floor = 1; floor <= 10; floor++) {
      resetRoom(world);
      const { ghost, room } = world;
      expect(room.level).toBe(floor);
      for (const side of [-1, 1]) {
        expect(isSolidAt(room, ghost!.x + side * (HERO_RADIUS - 1), ghost!.y)).toBe(false);
        expect(isSolidAt(room, ghost!.x, ghost!.y + side * (HERO_RADIUS - 1))).toBe(false);
      }
      const { x, y } = room.up ?? room.spawn;
      expect(Math.hypot(ghost!.x - x, ghost!.y - y)).toBeLessThan(150);
    }
    removeGhost(world);
    resetRoom(world);
    expect(world.ghost).toBeUndefined();
  });

  it("goes through closed doors and not through walls, at a hero's pace", () => {
    const room = generateFloor(9, 1);
    const door = room.doors[0]!;
    const world = createWorld(1, room);
    addGhost(world);
    const [dx, dy] = isSolidAt(room, door.x + 40, door.y) ? [0, 1] : [1, 0];
    const ghost = Object.assign(world.ghost!, { x: door.x - 40 * dx!, y: door.y - 40 * dy! });
    for (let t = 0; t < 60; t++) moveGhost(ghost, { stickX: dx!, stickY: dy! }, world.room);
    expect((ghost.x - door.x) * dx! + (ghost.y - door.y) * dy!).toBeGreaterThan(20);
    expect(world.doorsOpen.some(Boolean)).toBe(false);
    for (let t = 0; t < 3000; t++) moveGhost(ghost, { stickX: -1, stickY: -1 }, world.room);
    expect(ghost.x).toBeGreaterThan(HERO_RADIUS);
    expect(ghost.y).toBeGreaterThan(HERO_RADIUS);
  });
});
