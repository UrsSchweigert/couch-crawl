import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  ARENA,
  BOON_COUNT,
  Boon,
  CAMP_TICKS,
  HEALTH_CAP,
  HERO_SPEED,
  REVIVE_HEALTH,
  REVIVE_TICKS,
  Rng,
  STAIR_TICKS,
  TICK_RATE,
  addHero,
  catchUp,
  createWorld,
  dummyEnemy,
  gainBoon,
  generateFloor,
  hashWorld,
  maxHealth,
  pickBoon,
  rollOffer,
  step,
  type Hero,
  type World,
} from "../src/index";

const { Warrior, Cleric, Ranger } = HeroClass;
const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
};

function descend(world: World): void {
  const { x, y } = world.room.exit!;
  for (const hero of world.heroes) if (hero) Object.assign(hero, { x, y, ready: true });
  run(world, STAIR_TICKS + 1);
}

function party(...classes: HeroClassValue[]): World {
  const world = createWorld(3, generateFloor(3, 0));
  world.spawnPacks = true;
  classes.forEach((c, i) => addHero(world, i, c));
  return world;
}

/** One hero in the open with the given boons, and somebody to hit. */
function lone(heroClass: HeroClassValue, boons: number[]): { world: World; hero: Hero } {
  const world = createWorld(1, ARENA, "normal");
  addHero(world, 0, heroClass);
  const hero = world.heroes[0]!;
  for (const boon of boons) gainBoon(hero, boon);
  Object.assign(hero, { x: 200, y: 200 });
  return { world, hero };
}

describe("offers", () => {
  it("are three different boons, one of the class at least, none held three times", () => {
    const rng = new Rng(1);
    for (const heroClass of [Warrior, Cleric, Ranger]) {
      const { hero } = lone(heroClass, []);
      const first = 4 + heroClass * 3;
      for (let n = 0; n < 8; n++) {
        for (let i = 0; i < 40; i++) {
          const offer = rollOffer(hero, rng);
          expect(new Set(offer).size).toBe(3);
          expect(offer.some((b) => b >= first && b < first + 3)).toBe(true);
          expect(offer.every((b) => b < 4 || (b >= first && b < first + 3))).toBe(true);
          expect(offer.every((b) => hero.boons[b]! < 3)).toBe(true);
        }
        gainBoon(hero, rollOffer(hero, rng)[0]!);
      }
    }
  });
});

describe("the camp", () => {
  it("comes on every new floor from the second, and only there", () => {
    const world = party(Warrior);
    descend(world);
    expect([world.room.level, world.campTicks]).toEqual([1, 0]);
    descend(world);
    expect([world.room.level, world.campTicks]).toEqual([2, CAMP_TICKS]);
    pickBoon(world, 0, 0);
    run(world, 1);
    expect(world.campTicks).toBe(0);
    Object.assign(world.heroes[0]!, world.room.up!, { ready: true });
    run(world, STAIR_TICKS + 1);
    descend(world);
    expect([world.room.level, world.campTicks]).toEqual([2, 0]);
  });

  it("stops everything and ends when all at the controls have picked", () => {
    const world = party(Warrior, Cleric, Ranger);
    descend(world);
    descend(world);
    const [a, b, c] = world.heroes as Hero[];
    c!.away = true;
    a!.potionCooldown = 500;
    const { x } = a!;
    for (let t = 0; t < 60; t++) {
      step(world, new Map([[0, { stickX: 1, stickY: 0, buttons: Button.Attack }]]));
    }
    expect([a!.x, a!.potionCooldown, world.enemies.length]).toEqual([x, 500, 0]);
    const [, taken] = a!.offer;
    expect(pickBoon(world, 0, 1)).toBe(true);
    expect(pickBoon(world, 0, 2)).toBe(false);
    expect(pickBoon(world, 1, 3)).toBe(false);
    run(world, 1);
    expect(world.campTicks).toBeGreaterThan(0);
    pickBoon(world, 1, 0);
    run(world, 1);
    expect(world.campTicks).toBe(0);
    expect(a!.boons[taken!]).toBe(1);
    // Nobody at the controls: the first card.
    for (const hero of [a!, b!, c!]) expect(hero.boons.reduce((s, n) => s + n)).toBe(1);
  });

  it("gives who does not pick the first card after 30 seconds", () => {
    const world = party(Ranger);
    descend(world);
    descend(world);
    const [first] = world.heroes[0]!.offer;
    run(world, CAMP_TICKS - 1);
    expect(world.campTicks).toBe(1);
    run(world, 1);
    expect(world.campTicks).toBe(0);
    expect(world.heroes[0]!.boons[first!]).toBe(1);
  });

  it("waits as long as it takes for somebody who plays alone", () => {
    const world = party(Ranger);
    world.patient = true;
    descend(world);
    descend(world);
    run(world, 10 * CAMP_TICKS);
    // All of its time is still there, and nothing was picked for them.
    expect(world.campTicks).toBe(CAMP_TICKS);
    expect(world.heroes[0]!.picked).toBe(-1);
    pickBoon(world, 0, 1);
    run(world, 1);
    expect(world.campTicks).toBe(0);
  });

  it("is made up for by who comes later", () => {
    const world = createWorld(1, generateFloor(1, 5));
    addHero(world, 0, Cleric);
    const hero = world.heroes[0]!;
    catchUp(world, hero);
    catchUp(world, hero);
    expect(hero.boons).toHaveLength(BOON_COUNT);
    expect(hero.boons.reduce((s, n) => s + n)).toBe(4);
  });

  it("is deterministic", () => {
    const play = (): number => {
      const world = party(Warrior, Cleric, Ranger);
      descend(world);
      descend(world);
      pickBoon(world, 1, 2);
      run(world, 100);
      return hashWorld(world);
    };
    expect(play()).toBe(play());
  });
});

describe("what boons do", () => {
  const { Hearty, Sharp, Fleet, HelpingHands, WideSwing, IronShout, ThickSkin } = Boon;
  const press = (world: World, buttons: number, ticks = 1): void => {
    const input = { stickX: 0, stickY: 0, buttons, aimX: 1, aimY: 0 };
    for (let t = 0; t < ticks; t++) step(world, new Map([[0, input]]));
  };

  it("health at once, and never more than the snapshot holds", () => {
    const { hero } = lone(Warrior, [Hearty]);
    expect([hero.health, maxHealth(hero)]).toEqual([194, 194]);
    expect(maxHealth({ heroClass: Warrior, boons: [9] })).toBe(HEALTH_CAP);
  });

  it("speed", () => {
    const { world, hero } = lone(Ranger, [Fleet, Fleet]);
    for (let t = 0; t < TICK_RATE; t++) {
      step(world, new Map([[0, { stickX: 1, stickY: 0, buttons: 0 }]]));
    }
    expect(hero.x - 200).toBeCloseTo(HERO_SPEED * 1.21, 5);
  });

  it("a longer and harder Swing", () => {
    const { world } = lone(Warrior, [Sharp, WideSwing]);
    const enemy = dummyEnemy(9, 200 + 56 + 12 + 8, 200, 100);
    world.enemies.push(enemy);
    press(world, Button.Attack);
    expect(enemy.health).toBe(100 - Math.round(12 * 1.13));
  });

  it("less damage, more so while the Taunt lasts", () => {
    const hurt = (boons: number[], shoutTicks: number): number => {
      const { world, hero } = lone(Warrior, boons);
      world.shots.push({ id: 1, x: 200, y: 200, fuse: 1, targetSlot: 0, power: 200 });
      hero.shoutTicks = shoutTicks;
      step(world, new Map());
      return 180 - hero.health;
    };
    expect(hurt([], 0)).toBe(20);
    expect(hurt([ThickSkin], 0)).toBe(19);
    expect(hurt([ThickSkin, IronShout], 100)).toBe(16);
  });

  it("bigger circles and nets, more arrows, and one in four of them double", () => {
    const cleric = lone(Cleric, [Boon.BroadCircle, Sharp]);
    cleric.hero.health = 10;
    press(cleric.world, Button.Skill2);
    expect(cleric.world.zones[0]).toMatchObject({ radius: 150, total: 360, might: 108 });
    const ranger = lone(Ranger, [Boon.FullQuiver, Boon.KeenArrows]);
    press(ranger.world, Button.Skill1);
    expect(ranger.world.bolts.map((b) => b.damage)).toEqual([12, 12, 12, 24, 12, 12, 12]);
  });

  it("quicker help with more health", () => {
    const { world, hero } = lone(Warrior, [HelpingHands]);
    addHero(world, 1, Ranger);
    const fallen = world.heroes[1]!;
    Object.assign(fallen, { x: hero.x, y: hero.y, health: 0 });
    run(world, REVIVE_TICKS / 1.25);
    expect(fallen.health).toBe(REVIVE_HEALTH + 15);
  });
});
