import { HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  CAMP_TICKS,
  DropKind,
  EVERYBODY,
  HEALTH_CAP,
  POLISH_PRICE,
  SECOND_WIND_TICKS,
  SHOP_TICKS,
  STAIR_TICKS,
  WARES,
  Ware,
  addHero,
  breakContainer,
  catchUp,
  createWorld,
  doneShopping,
  generateFloor,
  hashWorld,
  maxHealth,
  might,
  pickBoon,
  propose,
  removeHero,
  shopState,
  step,
  vote,
  windLeft,
  type Hero,
  type World,
} from "../src/index";

const { Soup, Wick, Polish } = Ware;
const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
};

function descend(world: World): void {
  const { x, y } = world.room.exit!;
  for (const hero of world.heroes) if (hero) Object.assign(hero, { x, y, ready: true });
  run(world, STAIR_TICKS + 1);
}

/** A party that has just come into the camp on floor 2, with this much in the pot. */
function camp(size: number, gold: number): World {
  const world = createWorld(3, generateFloor(3, 1));
  world.spawnPacks = true;
  for (let i = 0; i < size; i++) addHero(world, i, (i % 3) as 0 | 1 | 2);
  world.gold = gold;
  descend(world);
  return world;
}
const heroes = (world: World): Hero[] => world.heroes.filter((h): h is Hero => !!h);
const allPick = (world: World): void => heroes(world).forEach((h) => pickBoon(world, h.slot, 0));
const allDone = (world: World): void => heroes(world).forEach((h) => doneShopping(world, h.slot));
/** Bought by everybody saying yes. */
function buy(world: World, ware: number, target = EVERYBODY): void {
  const before = world.bought.length;
  propose(world, heroes(world)[0]!.slot, ware, target);
  for (const { slot } of heroes(world)) {
    if (world.bought.length === before) vote(world, slot, ware, target, true);
  }
}

describe("buying at the camp merchant's", () => {
  it.each([
    [1, 1],
    [2, 2],
    [3, 2],
    [10, 6],
  ])("with %i heroes takes %i yes", (size, needed) => {
    const world = camp(size, 1000);
    const price = WARES[Soup].price(world, EVERYBODY);
    expect(price).toBe(20 + 15 * size);
    expect(shopState(world).needed).toBe(needed);
    expect(propose(world, 0, Soup, EVERYBODY)).toBe(true);
    for (let yes = 1; yes < needed; yes++) {
      expect([world.gold, world.bought]).toEqual([1000, []]);
      // Saying it again changes nothing.
      vote(world, yes - 1, Soup, EVERYBODY, true);
      expect(world.bought).toEqual([]);
      vote(world, yes, Soup, EVERYBODY, true);
    }
    expect(world.bought).toEqual([{ ware: Soup, target: EVERYBODY, price }]);
    expect(world.gold).toBe(1000 - price);
  });

  it("does not ask who is away, nor count their yes", () => {
    const world = camp(3, 1000);
    propose(world, 2, Soup, EVERYBODY);
    world.heroes[2]!.away = true;
    run(world, 1);
    expect(shopState(world)).toMatchObject({ needed: 2, proposals: [[Soup, 2, EVERYBODY, 0]] });
    vote(world, 0, Soup, EVERYBODY, true);
    expect(world.bought).toEqual([]);
    // Another one goes: the one left has said yes, and that is more than half.
    world.heroes[1]!.away = true;
    run(world, 1);
    expect(world.bought).toHaveLength(1);
  });

  it("is refused outside a camp, without the gold, twice, and for what is not there", () => {
    const world = camp(1, 29);
    expect(propose(world, 0, Soup, EVERYBODY)).toBe(false);
    world.gold = 35;
    expect(propose(world, 1, Soup, EVERYBODY)).toBe(false);
    for (const [ware, target] of [
      [Soup, 0],
      [Polish, EVERYBODY],
      [Polish, 5],
      [Polish, 99],
      [Ware.ChalkNote, EVERYBODY],
      [Ware.CageKey, EVERYBODY],
      [Ware.DoorRubbing, EVERYBODY],
      [77, EVERYBODY],
      [-1, EVERYBODY],
    ] as const) {
      expect(propose(world, 0, ware, target)).toBe(false);
    }
    expect(propose(world, 0, Soup, EVERYBODY)).toBe(true);
    expect(world.gold).toBe(0);
    world.gold = 1000;
    expect(propose(world, 0, Soup, EVERYBODY)).toBe(false);
    expect(world.gold).toBe(1000);
    allPick(world);
    allDone(world);
    run(world, 1);
    expect(world.campTicks).toBe(0);
    expect(propose(world, 0, Wick, EVERYBODY)).toBe(false);
    expect(shopState(world).offers).toEqual([]);
  });

  it("drops what the pot can no longer pay, and never goes below zero", () => {
    const world = camp(2, 100);
    propose(world, 0, Soup, EVERYBODY);
    propose(world, 0, Wick, EVERYBODY);
    vote(world, 1, Wick, EVERYBODY, true);
    expect([world.gold, world.proposals]).toEqual([0, []]);
    expect(vote(world, 1, Soup, EVERYBODY, true)).toBe(false);
    expect(world.gold).toBe(0);
  });

  it("keeps one proposal for a ware: another target clears the votes", () => {
    const world = camp(5, 1000);
    propose(world, 0, Polish, 1);
    vote(world, 1, Polish, 1, true);
    propose(world, 2, Polish, 3);
    // Meant for the proposal that was there before.
    expect(vote(world, 4, Polish, 1, true)).toBe(false);
    expect(world.proposals).toEqual([{ ware: Polish, by: 2, target: 3, yes: 0b100 }]);
    // Proposing the same is a yes.
    propose(world, 0, Polish, 3);
    expect(world.proposals[0]!.yes).toBe(0b101);
    // Whoever still wants it takes it over; with nobody left it is gone.
    vote(world, 2, Polish, 3, false);
    expect(world.proposals).toEqual([{ ware: Polish, by: 0, target: 3, yes: 0b1 }]);
    vote(world, 0, Polish, 3, false);
    expect(world.proposals).toEqual([]);
  });

  it("forgets the votes of who leaves, and what was meant for them", () => {
    const world = camp(5, 1000);
    propose(world, 0, Soup, EVERYBODY);
    propose(world, 1, Polish, 0);
    vote(world, 1, Soup, EVERYBODY, true);
    removeHero(world, 0);
    expect(world.proposals).toEqual([{ ware: Soup, by: 1, target: EVERYBODY, yes: 0b10 }]);
  });
});

describe("the wares", () => {
  it("are not for the next one in a slot, and soup does not come back with who returns", () => {
    const world = camp(3, 1000);
    buy(world, Polish, 2);
    buy(world, Soup);
    const left = { ...world.heroes[2]! };
    removeHero(world, 2);
    addHero(world, 2);
    expect(shopState(world).offers.some(([w, t]) => w === Polish && t === 2)).toBe(true);
    world.bought = [];
    Object.assign(world.heroes[2]!, left);
    catchUp(world, world.heroes[2]!);
    expect(world.heroes[2]!.soup).toBe(false);
    expect(world.heroes[2]!.health).toBe(maxHealth(world.heroes[2]!));
  });

  it("soup: more health for everybody until the next floor, also for who comes later", () => {
    const world = camp(2, 1000);
    const [warrior, cleric] = heroes(world) as [Hero, Hero];
    // The cap holds.
    warrior.boons[0] = 3;
    warrior.gear[1] = 5;
    warrior.health = maxHealth(warrior);
    const before = maxHealth(cleric);
    buy(world, Soup);
    expect(cleric.health).toBe(maxHealth(cleric));
    expect(cleric.health / before).toBeCloseTo(1.2, 2);
    expect(heroes(world).map(might)).toEqual([120, 120]);
    expect([warrior.health, maxHealth(warrior)]).toEqual([HEALTH_CAP, HEALTH_CAP]);
    addHero(world, 2, HeroClass.Ranger);
    const late = world.heroes[2]!;
    const plain = maxHealth(late);
    catchUp(world, late);
    expect(late.soup).toBe(true);
    expect(late.health).toBeGreaterThan(plain);
    allPick(world);
    allDone(world);
    run(world, 1);
    descend(world);
    expect(world.room.level).toBe(3);
    expect(heroes(world).map((h) => h.soup)).toEqual([false, false, false]);
    expect(might(cleric)).toBe(100);
    expect(cleric.health).toBe(maxHealth(cleric));
    expect(world.bought).toEqual([]);
  });

  it("polish: the lowest slot two better, for good, once for each hero and by its price", () => {
    const world = camp(2, 1000);
    const [a, b] = heroes(world) as [Hero, Hero];
    a.gear = [2, 1, 1];
    b.gear = [5, 5, 5];
    expect(shopState(world).offers.filter(([ware]) => ware === Polish)).toEqual([
      [Polish, 0, POLISH_PRICE[3], 1, 3],
    ]);
    const { health } = a;
    buy(world, Polish, 0);
    expect([a.gear, world.gold]).toEqual([[2, 3, 1], 1000 - POLISH_PRICE[3]]);
    expect(a.health).toBeGreaterThan(health);
    expect(propose(world, 0, Polish, 0)).toBe(false);
    expect(propose(world, 0, Polish, 1)).toBe(false);
    allPick(world);
    allDone(world);
    run(world, 1);
    descend(world);
    expect(a.gear).toEqual([2, 3, 1]);
  });

  it("polish: from nothing to fine, and to legendary only from epic", () => {
    for (const [least, better] of [
      [0, 2],
      [1, 3],
      [2, 4],
      [3, 4],
      [4, 5],
    ] as const) {
      const world = camp(1, 1000);
      const [hero] = heroes(world) as [Hero];
      hero.gear = [5, 5, least];
      expect(shopState(world).offers.find(([ware]) => ware === Polish)).toEqual([
        ...[Polish, 0, POLISH_PRICE[better], 2, better],
      ]);
      buy(world, Polish, 0);
      expect([hero.gear, world.gold]).toEqual([[5, 5, better], 1000 - POLISH_PRICE[better]]);
    }
  });

  /** Out of the camp, with the wick, and no fiends. */
  function withWick(size: number): World {
    const world = camp(size, 1000);
    buy(world, Wick);
    allPick(world);
    allDone(world);
    run(world, 1);
    world.packsSpawned = world.packsSpawned.map(() => true);
    return world;
  }

  it("wick: one of six gets up once, and until then nobody is beaten", () => {
    const world = withWick(6);
    for (const hero of heroes(world)) hero.health = 0;
    world.heroes[3]!.windTicks = 5;
    // Only the one it is for is told to wait for it.
    expect(heroes(world).map((h) => windLeft(world, h))).toEqual(
      [0, 1, 2, 3, 4, 5].map((i) => (i === 3 ? SECOND_WIND_TICKS - 5 : 0)),
    );
    run(world, SECOND_WIND_TICKS - 5);
    expect(heroes(world).map((h) => h.health > 0)).toEqual([0, 1, 2, 3, 4, 5].map((i) => i === 3));
    expect([world.wick, world.result]).toEqual([false, 0]);
    world.heroes[3]!.health = 0;
    run(world, 1);
    expect(world.result).not.toBe(0);
  });

  it("wick: alone, the own second wind goes first", () => {
    const world = withWick(1);
    const hero = world.heroes[0]!;
    hero.health = 0;
    run(world, SECOND_WIND_TICKS);
    expect([hero.health > 0, hero.secondWindUsed, world.wick]).toEqual([true, true, true]);
    hero.health = 0;
    run(world, SECOND_WIND_TICKS);
    expect([hero.health > 0, world.wick]).toEqual([true, false]);
  });
});

describe("the camp with a merchant", () => {
  it("is as before when the pot is too small for anything", () => {
    const world = camp(2, 29);
    expect(world.campTicks).toBe(CAMP_TICKS);
    allPick(world);
    run(world, 1);
    expect(world.campTicks).toBe(0);
  });

  it("waits until everybody is done, but not for those who are away", () => {
    const world = camp(3, 1000);
    expect(world.campTicks).toBe(SHOP_TICKS);
    world.heroes[2]!.away = true;
    allPick(world);
    doneShopping(world, 0);
    run(world, 10);
    expect(world.campTicks).toBeGreaterThan(0);
    propose(world, 0, Wick, EVERYBODY);
    doneShopping(world, 1);
    run(world, 1);
    // What was still open lapses.
    expect([world.campTicks, world.proposals, world.bought]).toEqual([0, [], []]);
  });

  it("is over once nothing more can be bought", () => {
    const world = camp(1, 35);
    allPick(world);
    run(world, 5);
    expect(world.campTicks).toBeGreaterThan(0);
    buy(world, Soup);
    run(world, 1);
    expect(world.campTicks).toBe(0);
  });

  it("is always over after its time", () => {
    const world = camp(2, 1000);
    run(world, SHOP_TICKS - 1);
    expect(world.campTicks).toBe(1);
    run(world, 1);
    expect(world.campTicks).toBe(0);
  });

  it("does not wait for who comes in the middle of it", () => {
    const world = camp(1, 1000);
    addHero(world, 1);
    catchUp(world, world.heroes[1]!);
    allPick(world);
    doneShopping(world, 0);
    run(world, 1);
    expect(world.campTicks).toBe(0);
  });

  it("is deterministic, and its hash knows what is up for the vote", () => {
    const play = (yes: boolean): number => {
      const world = camp(4, 1000);
      propose(world, 1, Polish, 2);
      vote(world, 3, Polish, 2, yes);
      run(world, 100);
      return hashWorld(world);
    };
    expect(play(true)).toBe(play(true));
    expect(play(true)).not.toBe(play(false));
    const world = camp(1, 0);
    const hashes = [hashWorld(world)];
    world.wick = true;
    hashes.push(hashWorld(world));
    world.bought.push({ ware: Wick, target: EVERYBODY, price: 75 });
    hashes.push(hashWorld(world));
    world.heroes[0]!.soup = true;
    hashes.push(hashWorld(world));
    expect(new Set(hashes).size).toBe(4);
  });
});

describe("what a floor has in gold", () => {
  it("is 300 to 500 on average when everything is broken", { timeout: 60_000 }, () => {
    let gold = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const world = createWorld(seed, generateFloor(seed, [1, 2, 4, 5, 7, 8][seed % 6]!));
      const hero = world.heroes[addHero(world, 0)]!;
      catchUp(world, hero);
      for (const [i, at] of world.room.containers.entries()) {
        breakContainer(world, i, hero);
        const potions = world.drops.filter((d) => d.kind === DropKind.Potion);
        for (let t = 0; t < 2 && world.drops.length > potions.length; t++) {
          Object.assign(hero, { x: at.x, y: at.y });
          step(world, new Map());
        }
      }
      gold += world.gold;
    }
    expect(gold / 100).toBeGreaterThan(300);
    expect(gold / 100).toBeLessThan(500);
  });
});
