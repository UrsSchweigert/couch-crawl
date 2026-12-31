/** What a secret and a boss give at once: health, and chests with a name on them (issue #166). */
import { HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  ARENA,
  CHEST_GOLD,
  CHEST_REACH,
  CHEST_WAIT,
  DropKind,
  GEAR_TICKS,
  RING_TICKS,
  STAIR_TICKS,
  addHero,
  breakContainer,
  chestCount,
  createWorld,
  generateFloor,
  hashWorld,
  isBoss,
  leaveGear,
  lineOfSight,
  maxHealth,
  packWorld,
  removeHero,
  resumeRun,
  reward,
  saveRun,
  secretFound,
  step,
  unpackWorld,
  type World,
} from "../src/index";
import { bossWorld } from "./bossBots";

const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
};
const MIDDLE = { x: 400, y: 300 };
/** Heroes far from the middle, with this gear. */
function party(...gear: number[][]): World {
  const world = createWorld(5, ARENA);
  gear.forEach((worn, i) => {
    addHero(world, i, HeroClass.Warrior);
    Object.assign(world.heroes[i]!, { x: 100, y: 60 + i * 50, gear: [...worn] });
  });
  return world;
}
const names = (world: World): number[] => world.chests.map(({ owner }) => owner);

describe("chests with a name", () => {
  it("are for the heroes whose gear is weakest, more of them in a larger party", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(chestCount)).toEqual([
      ...[1, 1, 1, 1, 2, 2, 2, 3, 3, 3],
    ]);
    const four = party([3, 3, 3], [2, 2, 3], [4, 0, 4], [3, 3, 2]);
    reward(four, MIDDLE);
    expect(names(four)).toEqual([1]);
    // As much in all: whoever has the weakest single piece, then the first.
    const six = party([2, 2, 2], [0, 3, 3], [1, 1, 4], [5, 5, 5], [1, 4, 1], [5, 5, 5]);
    reward(six, MIDDLE);
    expect(names(six)).toEqual([1, 2]);
    const [a, b] = six.chests;
    expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeCloseTo(64);
  });

  it("count what already waits for somebody, so that the next is for another", () => {
    const world = party([1, 1, 1], [1, 1, 2]);
    reward(world, MIDDLE);
    reward(world, MIDDLE);
    leaveGear(world, world.heroes[0]!, { x: 700, y: 60 }, 5);
    reward(world, MIDDLE);
    reward(world, MIDDLE);
    expect(names(world)).toEqual([0, 0, 1, 1]);
  });

  it("never stand behind a wall, wherever on a floor they come", () => {
    let hidden = 0;
    for (const level of [2, 5, 8]) {
      const room = generateFloor(40 + level, level);
      const world = createWorld(5, room);
      for (let i = 0; i < 10; i++) addHero(world, i);
      const { columns, tile, walls } = room;
      (walls as boolean[]).forEach((wall, i) => {
        if (wall) return;
        world.chests = [];
        const at = {
          x: ((i % columns) + 0.5) * tile,
          y: (Math.floor(i / columns) + 0.5) * tile,
        };
        reward(world, at);
        hidden += world.chests.filter((chest) => !lineOfSight(room, at, chest)).length;
      });
    }
    expect(hidden).toBe(0);
  });

  it("are not for bots while somebody is at the controls", () => {
    const world = party([0, 0, 0], [3, 3, 3]);
    world.heroes[0]!.away = true;
    reward(world, MIDDLE);
    expect(names(world)).toEqual([1]);
  });

  it("open to that hero alone, once everybody could read the name", () => {
    const world = party([2, 1, 3], [4, 4, 4]);
    const [own, other] = world.heroes;
    reward(world, MIDDLE);
    Object.assign(other!, MIDDLE);
    run(world, CHEST_WAIT + 10);
    expect(world.chests[0]!.opened).toBe(false);
    Object.assign(own!, { x: MIDDLE.x + CHEST_REACH + 5, y: MIDDLE.y });
    run(world, 1);
    expect(world.chests[0]!.opened).toBe(false);
    own!.x -= 10;
    own!.health = 0;
    run(world, 1);
    expect(world.chests[0]!.opened).toBe(false);
    own!.health = 120;
    const most = maxHealth(own!);
    run(world, 1);
    expect([world.chests[0]!.opened, own!.gear, other!.gear]).toEqual([true, [2, 2, 3], [4, 4, 4]]);
    expect(own!.health).toBe(120 + maxHealth(own!) - most);
    run(world, 60);
    expect(own!.gear).toEqual([2, 2, 3]);

    const early = party([0, 0, 0]);
    Object.assign(early.heroes[0]!, MIDDLE);
    reward(early, MIDDLE);
    run(early, CHEST_WAIT);
    expect(early.chests[0]!.opened).toBe(false);
    run(early, 1);
    expect(early.chests[0]!.opened).toBe(true);
  });

  it("are better than what lies there for the same hero already", () => {
    const world = party([4, 1, 4]);
    leaveGear(world, world.heroes[0]!, { x: 700, y: 500 }, 3);
    const { slot, rarity } = world.drops[0]!;
    expect([slot, rarity]).toEqual([1, 3]);
    Object.assign(world.heroes[0]!, MIDDLE);
    reward(world, MIDDLE);
    run(world, CHEST_WAIT + 1);
    expect(world.heroes[0]!.gear).toEqual([4, 4, 4]);
    run(world, GEAR_TICKS);
    expect([world.heroes[0]!.gear, world.gold]).toEqual([[4, 4, 4], 10]);
  });

  it("hold gold for the party when everything is legendary", () => {
    const world = party([5, 5, 5]);
    Object.assign(world.heroes[0]!, MIDDLE);
    reward(world, MIDDLE);
    run(world, CHEST_WAIT + 1);
    expect([world.heroes[0]!.gear, world.gold]).toEqual([[5, 5, 5], CHEST_GOLD]);
  });

  it("pass to the next when somebody leaves, and are had by the last to go", () => {
    const world = party([0, 0, 0], [3, 3, 3], [2, 2, 2]);
    reward(world, MIDDLE);
    run(world, CHEST_WAIT);
    removeHero(world, 0);
    expect(world.chests).toMatchObject([{ owner: 2, wait: CHEST_WAIT, opened: false }]);
    removeHero(world, 2);
    const last = world.heroes[1]!;
    removeHero(world, 1);
    expect(world.chests).toEqual([]);
    expect(last.gear).toEqual([4, 3, 3]);
  });

  it("are not lost when the party goes on, nor in a run taken up again", () => {
    const world = createWorld(3, generateFloor(3, 1));
    addHero(world, 0);
    const hero = world.heroes[0]!;
    world.spawnPacks = world.exitOpen = true;
    reward(world, world.room.secret!.chamber);
    const saved = saveRun(world);
    expect([hero.gear, saved.heroes[0]!.gear]).toEqual([
      [0, 0, 0],
      [1, 0, 0],
    ]);
    expect(world.chests[0]!.opened).toBe(false);
    const party = [{ slot: 0, heroClass: HeroClass.Warrior, kept: saved.heroes[0] }];
    const again = resumeRun(saved, world, party);
    expect([again.chests, again.heroes[0]!.gear]).toEqual([[], [1, 0, 0]]);
    Object.assign(hero, world.room.exit!, { ready: true });
    run(world, STAIR_TICKS + 1);
    expect([world.room.level, world.chests, hero.gear]).toEqual([2, [], [1, 0, 0]]);
  });

  it("are saved in the middle of it, and the hash knows them", () => {
    const world = createWorld(3, generateFloor(3, 1));
    addHero(world, 0);
    const before = hashWorld(world);
    reward(world, world.room.secret!.chamber);
    expect(hashWorld(world)).not.toBe(before);
    const back = unpackWorld(JSON.parse(JSON.stringify(packWorld(world))))!;
    expect(back.chests).toEqual(world.chests);
    expect(hashWorld(back)).toBe(hashWorld(world));
  });
});

describe("a secret found and a boss beaten", () => {
  it("heal everybody who stands, and leave the downed to their friends", () => {
    const world = party([0, 0, 0], [0, 0, 0], [0, 0, 0]);
    const [hurt, down, whole] = world.heroes;
    hurt!.health = 7;
    down!.health = 0;
    reward(world, MIDDLE);
    expect([hurt!.health, down!.health, whole!.health]).toEqual([180, 0, 180]);
    // Nobody has healed anybody.
    expect(hurt!.stats.healing).toBe(0);
  });

  it("each bring a chest: the secret in its chamber", () => {
    for (let seed = 100; ; seed += 100) {
      const room = generateFloor(seed + 2, 2);
      if (room.secret?.kind !== "barrels") continue;
      const world = createWorld(1, room);
      for (let i = 0; i < 6; i++) addHero(world);
      const { chamber, containers } = room.secret;
      for (const hero of world.heroes) if (hero) Object.assign(hero, chamber, { health: 20 });
      for (const i of containers) breakContainer(world, i, world.heroes[0]);
      run(world, RING_TICKS - 1);
      expect([secretFound(world), world.chests.length]).toEqual([false, 0]);
      run(world, 1);
      expect(secretFound(world)).toBe(true);
      expect(names(world)).toEqual([0, 1]);
      for (const { x, y } of world.chests) {
        expect(Math.hypot(x - chamber.x, y - chamber.y)).toBeLessThan(40);
      }
      expect(world.heroes[3]!.health).toBe(180);
      // Once only.
      run(world, 300);
      expect(world.chests).toHaveLength(2);
      return;
    }
  });

  it.each([
    [3, 3],
    [6, 4],
    [9, 5],
  ])(
    "the boss of floor %i where it fell, with two pieces of %i at least for each",
    (level, least) => {
      const world = bossWorld(level, 3);
      for (let t = 0; t < 1200 && !world.enemies.some((e) => isBoss(e.type)); t++) run(world, 1);
      const boss = world.enemies.find((e) => isBoss(e.type))!;
      for (const hero of world.heroes)
        if (hero) Object.assign(hero, { health: 30, gear: [1, 2, 0] });
      boss.health = 0;
      run(world, 1);
      expect(world.chests).toHaveLength(1);
      const gear = world.drops.filter((d) => d.kind === DropKind.Gear);
      expect(gear).toHaveLength(6);
      for (const { slot, rarity } of gear) {
        expect(rarity).toBeGreaterThanOrEqual(least);
        // The two weakest places, not twice the same.
        expect([0, 2]).toContain(slot);
      }
      for (const hero of world.heroes) if (hero) expect(hero.health).toBe(maxHealth(hero));
    },
  );
});
