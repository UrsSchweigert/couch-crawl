/** A run saved at any moment and taken up again: nothing of it is lost, and nothing else gets in. */
import { Button, HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  hallOf,
  ALL_INTROS,
  Boon,
  EnemyType,
  FINAL_FLOOR,
  HeroWays,
  Missile,
  RESOURCE_MAX,
  RunResult,
  WALL_TICKS,
  WORLD_FORMAT,
  Ware,
  addGhost,
  addHero,
  bossAwake,
  catchUp,
  createWorld,
  doneShopping,
  dummyEnemy,
  generateFloor,
  hashWorld,
  maxHealth,
  packWorld,
  pickBoon,
  propose,
  resumeRun,
  saveRun,
  standIn,
  step,
  unpackWorld,
  type HeroInput,
  type Inputs,
  type PackedWorld,
  type World,
} from "../src/index";
import { FloorPlan, PROFILES, guard, newBot } from "../../../tools/playtest/bots";
import { bossWorld, finalWorld, think } from "./bossBots";
import expected from "./fixtures/expected.json";
import floor8 from "./fixtures/floor8.json";
import floor8b from "./fixtures/floor8-2.json";
import hall from "./fixtures/hall.json";
import hallB from "./fixtures/hall-2.json";
import floor8c from "./fixtures/floor8-3.json";
import hallC from "./fixtures/hall-3.json";
import floor8d from "./fixtures/floor8-4.json";
import hallD from "./fixtures/hall-4.json";
import floor8e from "./fixtures/floor8-5.json";
import hallE from "./fixtures/hall-5.json";
import floor8f from "./fixtures/floor8-6.json";
import floor8g from "./fixtures/floor8-7.json";
import hallF from "./fixtures/hall-6.json";
import hallG from "./fixtures/hall-7.json";
import floor8h from "./fixtures/floor8-8.json";
import hallH from "./fixtures/hall-8.json";
import { asEver, meanings, outcome } from "./oldSaves";

const EVERY_QUEST = 0b111111;

/** As a file has it. */
const written = (world: World): PackedWorld => JSON.parse(JSON.stringify(packWorld(world)));

const byName = ([a]: [string, unknown], [b]: [string, unknown]): number => (a < b ? -1 : 1);

/**
 * All there is of a world, whether the hash knows it or not: also the order of what was found, gaps
 * in lists and -0. Only a field that is there but undefined is as one that is not there.
 */
const everything = (world: World): string =>
  JSON.stringify(Object.fromEntries(Object.entries(world).sort(byName)), (_, value: unknown) => {
    if (value instanceof Map) return ["map", ...value];
    if (value instanceof Set) return ["set", ...value];
    if (Object.is(value, -0)) return "minus zero";
    if (Array.isArray(value)) return Array.from(value, (each, i) => (i in value ? each : "gap"));
    return value;
  });

/**
 * One world that never stops, and beside it the same one, which is closed and opened again and again.
 * Everything is done to both.
 */
class Twins {
  closed: World;
  /** What was going on when it was closed. */
  readonly seen = new Set<string>();
  saves = 0;

  constructor(readonly open: World) {
    this.closed = open;
    this.reopen();
  }

  reopen(): void {
    const { open } = this;
    const back = unpackWorld(written(this.closed));
    if (!back) throw new Error(`refused on floor ${open.room.level}, tick ${open.tick}`);
    this.closed = back;
    this.saves++;
    // The text only when they differ: it is long.
    if (everything(back) !== everything(open)) expect(back).toEqual(open);
    expect(everything(back) === everything(open)).toBe(true);
    if (open.campTicks > 0) this.seen.add("camp");
    if (open.introTicks > 0) this.seen.add("intro");
    if (bossAwake(open)) this.seen.add("boss");
    if (open.shots.length > 0) this.seen.add("shots");
    if (open.bolts.length > 0) this.seen.add("bolts");
    for (const { kind } of open.zones) this.seen.add(`zone ${kind}`);
    if (hallOf(open)?.window) this.seen.add("window");
    if (open.enemies.length > 0) this.seen.add("fiends");
  }

  both(act: (world: World) => void): void {
    act(this.open);
    act(this.closed);
  }

  step(inputs: Inputs): void {
    this.both((world) => step(world, inputs));
    if (hashWorld(this.closed) !== hashWorld(this.open)) {
      throw new Error(`another run from floor ${this.open.room.level}, tick ${this.open.tick}`);
    }
  }
}

/** On the stairs of the floor above, in the moment before the party arrives on `level`. */
function onTheWay(level: number, heroes: number): World {
  const seed = 70 + level;
  const world = createWorld(seed, generateFloor(seed + level - 1, level - 1));
  Object.assign(world, { spawnPacks: true, quests: EVERY_QUEST, intros: ALL_INTROS, gold: 400 });
  for (let i = 0; i < heroes; i++) {
    addHero(world, i, (i % 3) as 0 | 1 | 2);
    catchUp(world, world.heroes[i]!);
  }
  world.clearedTicks = 1;
  return world;
}

describe("a run saved at any moment", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])(
    "goes on as if it had never stopped, on floor %i with its camp",
    { timeout: 60_000 },
    (level) => {
      const players = 1 + (level % 4);
      const twins = new Twins(onTheWay(level, players));
      const { open } = twins;
      twins.step(new Map());
      twins.reopen();
      expect(open.room.level).toBe(level);
      expect(open.campTicks > 0).toBe(level > 1);
      // Half of a vote and one card, then the rest.
      twins.both((world) => {
        propose(world, 0, Ware.Soup, -1);
        pickBoon(world, 0, 1);
      });
      for (let t = 0; t < 40; t++) {
        if (t % 8 === 0) twins.reopen();
        twins.step(new Map());
      }
      twins.both((world) => {
        for (let slot = 0; slot < players; slot++) {
          pickBoon(world, slot, 2);
          doneShopping(world, slot);
        }
      });
      twins.step(new Map());
      expect(open.campTicks).toBe(0);

      const bots = open.heroes.map((_, i) => newBot(level * 131 + i));
      const profile = PROFILES["practised"]!;
      const plan = new FloorPlan(open, bots, { players, profile, route: "full", loot: 40 });
      for (let t = 0; t < 1500; t++) {
        if (t % 41 === 0) twins.reopen();
        twins.both(guard);
        twins.step(plan.inputs());
      }
      expect(twins.seen).toContain("fiends");
      if (level > 1) expect(twins.seen).toContain("camp");
    },
  );

  const fights: [string, () => World][] = [
    ["Old Clapper", () => bossWorld(3, 4)],
    ["Mother Morel", () => bossWorld(6, 3)],
    ["the Hoarfrost Hog", () => bossWorld(9, 5)],
    ...[1, 2, 3, 4, 5].map((puzzle): [string, () => World] => [
      `the Lantern King, puzzle ${puzzle}`,
      () => finalWorld(4, puzzle),
    ]),
  ];
  it.each(fights)("goes on in the fight with %s", { timeout: 60_000 }, (_, start) => {
    const world = start();
    world.intros = ALL_INTROS;
    const twins = new Twins(world);
    const { bossesBeaten } = world;
    let weak = false;
    for (let t = 0; t < 6000 && world.result === 0; t++) {
      if (t % 61 === 0) twins.reopen();
      // It has shown what it can: a few blows are left, and to the King the last third.
      if (t >= 2500 && !weak && !hallOf(world)?.window) {
        weak = true;
        twins.both(({ bosses: [boss], enemies }) => {
          enemies.find((e) => e.id === boss!.id)!.health = 60;
          if (boss!.hall) boss!.hall.thirds = 1;
        });
      }
      const heroes = world.heroes.flatMap((h) => (h ? [h] : []));
      twins.both(guard);
      twins.step(new Map(heroes.map((h) => [h.slot, think(world, h)])));
      // The boss has fallen: a little of what comes after that.
      if (world.bossesBeaten > bossesBeaten && world.enemies.length === 0) break;
    }
    for (let t = 0; t < 60; t++) twins.step(new Map());
    twins.reopen();
    expect(world.bossesBeaten).toBe(bossesBeaten + 1);
    for (const what of ["intro", "boss", "fiends", "shots"]) expect(twins.seen).toContain(what);
    if (world.room.arena!.bosses[0] === EnemyType.Morel) {
      expect(twins.seen).toContain(`zone ${Missile.Patch}`);
    }
    if (hallOf(world)) expect(twins.seen).toContain("window");
  });

  it("keeps the healers who stand in: they do the same as before", { timeout: 60_000 }, () => {
    const world = createWorld(5, generateFloor(7, 2));
    world.spawnPacks = true;
    addHero(world, 0, HeroClass.Warrior);
    for (const slot of [1, 2]) {
      addHero(world, slot, HeroClass.Cleric);
      Object.assign(world.heroes[slot]!, { away: true, bot: true, helper: true });
    }
    // Enough for a circle of light at once, with the ultimate used up, which would come first.
    for (const hero of world.heroes) if (hero) hero.health = 30;
    for (const slot of [1, 2]) world.heroes[slot]!.skillCooldown[4] = 5400;
    const twins = new Twins(world);
    const profile = PROFILES["practised"]!;
    const plan = new FloorPlan(world, [newBot(1), newBot(2), newBot(3)], {
      ...{ players: 1, profile, route: "full" },
    });
    const ways = new HeroWays();
    // Whoever takes up the run knows no ways yet.
    let fresh = new HeroWays();
    for (let t = 0; t < 1600; t++) {
      if (t % 53 === 0) {
        twins.reopen();
        fresh = new HeroWays();
      }
      twins.both(guard);
      const inputs = new Map<number, HeroInput>([[0, plan.inputs().get(0)!]]);
      for (const slot of [1, 2]) {
        const input = standIn(world, world.heroes[slot]!, ways);
        expect(standIn(twins.closed, twins.closed.heroes[slot]!, fresh)).toEqual(input);
        inputs.set(slot, input);
      }
      twins.step(inputs);
    }
    expect(world.fallen).toBeGreaterThan(0);
    for (const what of ["fiends", "shots", "bolts", `zone ${Missile.Circle}`]) {
      expect(twins.seen).toContain(what);
    }
  });

  it("goes back up and down again, with the ghost of the host", { timeout: 60_000 }, () => {
    const world = onTheWay(2, 2);
    addGhost(world);
    world.broken[1] = true;
    const twins = new Twins(world);
    const walk = new Map<number, HeroInput>();
    for (const slot of [0, 1]) walk.set(slot, { stickX: 0.6, stickY: -0.8, buttons: 0 });
    for (const [travel, level] of [
      [1, 2],
      [-1, 1],
      [-1, 0],
      [1, 1],
      [1, 2],
    ] as const) {
      twins.both((w) => Object.assign(w, { travel, clearedTicks: 1 }));
      twins.step(walk);
      expect(world.room.level).toBe(level);
      twins.both((w) => void (w.campTicks = Math.min(w.campTicks, 1)));
      for (let t = 0; t < 90; t++) {
        if (t % 20 === 0) twins.reopen();
        twins.step(walk);
      }
      // On a floor seen before what is found now is found there too.
      const { closed } = twins;
      const same = world.exploredBefore.get(level) === world.explored;
      expect(closed.exploredBefore.get(level) === closed.explored).toBe(same);
    }
  });

  it("keeps the hollow wall as it is: leant on, and fallen in", { timeout: 60_000 }, () => {
    const seed = Array.from({ length: 40 }, (_, i) => i).find(
      (i) => generateFloor(i, 1).secret?.kind === "wall",
    )!;
    const world = createWorld(seed, generateFloor(seed, 1));
    world.spawnPacks = true;
    addHero(world, 0);
    const twins = new Twins(world);
    twins.both((w) => void Object.assign(w.heroes[0]!, w.room.secret!.spots[0]));
    for (let t = 0; t < WALL_TICKS + 5; t++) {
      if (t % 20 === 0) twins.reopen();
      twins.step(new Map());
    }
    expect(world.secret.step).toBe(1);
    const [cell] = world.room.secret!.cells!;
    for (let t = 0; t < 30; t++) {
      if (t % 10 === 0) twins.reopen();
      expect([twins.closed.room.walls[cell!], twins.closed.room.solid[cell!]]).toEqual([
        false,
        false,
      ]);
      twins.step(new Map());
    }
  });

  it("does not mind that nothing goes on any more", () => {
    const world = createWorld(2, generateFloor(4, 2));
    world.spawnPacks = true;
    for (const slot of [0, 1, 2]) addHero(world, slot);
    for (const hero of world.heroes) if (hero) hero.health = 0;
    const twins = new Twins(world);
    twins.step(new Map());
    expect(world.result).toBe(RunResult.Wiped);
    twins.reopen();
    twins.step(new Map());
  });

  it("keeps doors shut by hand, gaps in lists and the sign of nothing", () => {
    const world = createWorld(1, generateFloor(3, 2));
    addHero(world, 4, HeroClass.Ranger);
    const [door] = world.room.doors;
    Object.assign(world.heroes[4]!, { x: door!.x, y: door!.y + 45, facingX: -1, facingY: -0 });
    world.shrineUsed[2] = 3;
    world.questWork[5] = 7;
    world.secret.stands[4] = [-1, 9];
    const twins = new Twins(world);
    twins.step(new Map([[4, { stickX: 0, stickY: 0, buttons: 0 }]]));
    expect(world.doorsOpen[0]).toBe(true);
    twins.reopen();
    twins.step(new Map([[4, { stickX: 0, stickY: 0, buttons: Button.Use }]]));
    expect(world.doorsHeld[0]).toBe(true);
    twins.reopen();
    const { closed } = twins;
    expect(closed.room.solid[door!.cells[0]!]).toBe(true);
    expect(Object.is(closed.heroes[4]!.facingY, -0)).toBe(true);
    expect([0 in closed.shrineUsed, closed.shrineUsed.length]).toEqual([false, 3]);
    expect([0 in closed.questWork, closed.questWork[5]]).toEqual([false, 7]);
  });

  it("goes together with the run kept from the last staircase", () => {
    const world = onTheWay(4, 3);
    step(world, new Map());
    const back = unpackWorld(written(world))!;
    const again = (from: World): number => {
      const saved = saveRun(from);
      const party = [0, 1, 2].map((slot) => ({
        ...{ slot, heroClass: HeroClass.Warrior, kept: saved.heroes[slot] },
      }));
      return hashWorld(resumeRun(saved, from, party));
    };
    expect(again(back)).toBe(again(world));
  });

  it("shares nothing with the world or the data", () => {
    const world = bossWorld(FINAL_FLOOR, 3);
    for (let t = 0; t < 200; t++) step(world, new Map());
    const packed = packWorld(world);
    const text = JSON.stringify(packed);
    const before = everything(world);
    const back = unpackWorld(packed)!;
    for (let t = 0; t < 200; t++) step(back, new Map());
    expect(everything(world)).toBe(before);
    for (let t = 0; t < 200; t++) step(world, new Map());
    expect(JSON.stringify(packed)).toBe(text);
    expect(everything(back)).toBe(everything(world));
  });

  it("does not take a room that nobody can make again", () => {
    expect(() => packWorld(createWorld(1))).toThrow("generated floor");
  });
});

describe("a saved moment as it comes from a file", () => {
  /** In the middle of a fight, with something of everything. */
  const inFight = (): World => {
    const world = bossWorld(FINAL_FLOOR, 4, 1, 4);
    Object.assign(world, { quests: EVERY_QUEST, gold: 90 });
    addGhost(world);
    for (let t = 0; t < 900; t++) {
      guard(world);
      const heroes = world.heroes.flatMap((h) => (h ? [h] : []));
      step(world, new Map(heroes.map((h) => [h.slot, think(world, h)])));
    }
    world.drops.push({ x: 9, y: 9, kind: 2, owner: 1, slot: 0, rarity: 2, ticks: 50 });
    world.proposals.push({ ware: Ware.Soup, by: 0, target: -1, yes: 1 });
    world.keyHolder[0] = 2;
    return world;
  };
  const check = (body: unknown): number => {
    let hash = 0x811c9dc5;
    for (const char of JSON.stringify(body)) {
      hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
    }
    return hash >>> 0;
  };
  /** Changed by somebody who knows how to make the number for it. */
  const forged = (packed: PackedWorld, change: (body: PackedWorld["body"]) => unknown) => {
    const copy = structuredClone(packed);
    change(copy.body);
    return { ...copy, check: check(copy.body) };
  };

  it("is refused if it is damaged or of another version", () => {
    const packed = written(inFight());
    expect(unpackWorld(packed)).toBeDefined();
    expect(unpackWorld(forged(packed, () => {}))).toBeDefined();
    const gold = structuredClone(packed);
    gold.body.world["gold"] = 91;
    const others: unknown[] = [
      ...[undefined, null, 1, "", [], {}, { ...packed, body: undefined }],
      { ...packed, format: WORLD_FORMAT + 1 },
      { ...packed, check: packed.check + 1 },
      gold,
      JSON.parse(JSON.stringify(packed).replace(/"x":(\d)/, '"x":1$1')),
    ];
    for (const other of others) expect(unpackWorld(other)).toBeUndefined();
  });

  it("is refused if what is in it cannot be, also with the right number", () => {
    const packed = written(inFight());
    /** What is written by the names of the world has its shapes too. */
    const changes: Record<string, (body: PackedWorld["body"], world: World) => unknown> = {
      "a floor that is generated otherwise": (body) => body.floor.print++,
      "a floor below the last": (body) => (body.floor.level = 11),
      "a wall that is not there": (body) => (body.floor.opened = true),
      "a generator out of range": (body) => (body.rng = 2 ** 32),
      "a map of a floor without one": (body) => (body.world["floorMaps"] = 1 << 10),
      "squares outside": (body) => (body.explored = "~zzz"),
      "a square twice": (body) => (body.explored = "~001~001"),
      "no squares": (body) => (body.explored = "\u0001"),
      "something more": (_, world) => Object.assign(world, { more: 1 }),
      "something less": (body) => delete body.world["gold"],
      "a hero in the wrong slot": (_, world) => world.heroes.reverse(),
      "a class unheard of": (_, world) => Object.assign(world.heroes[0]!, { heroClass: 5 }),
      "too many boons": (_, world) => (world.heroes[0]!.boons[Boon.Sharp] = 4),
      "another boss": (_, world) => (world.enemies[0]!.type = 10),
      "a boss without his hall": (_, world) => delete world.bosses[0]!.hall,
      "a boss who is not in the list": (_, world) => (world.bosses = []),
      "a boss of another number": (_, world) => world.bosses[0]!.id++,
      "a boss too many": (_, world) => world.bosses.push(world.bosses[0]!),
      "gear of nobody": (_, world) => delete world.drops.at(-1)!.owner,
      "a door too many": (_, world) => world.doorsOpen.push(true),
      "a way below the last floor": (_, world) => (world.clearedTicks = 5),
    };
    for (const [name, change] of Object.entries(changes)) {
      const other = forged(packed, (body) => change(body, body.world as unknown as World));
      expect(unpackWorld(other), name).toBeUndefined();
    }
  });

  it("caps what a hero has by what there can be now, so that it can be saved again", () => {
    const packed = forged(written(bossWorld(3, 3)), (body) => {
      const { heroes, enemies } = body.world as unknown as World;
      // As if a boon or a piece of armour had given more when it was saved.
      for (const hero of heroes) if (hero) Object.assign(hero, { health: 400, resource: 130 });
      enemies.push({ ...dummyEnemy(9, 100, 100, 50), health: 80 });
    });
    const back = unpackWorld(packed)!;
    for (const hero of back.heroes) {
      if (hero) expect([hero.health, hero.resource]).toEqual([maxHealth(hero), RESOURCE_MAX]);
    }
    expect(back.enemies[0]).toMatchObject({ health: 50, maxHealth: 50 });
    // A circle of light over all of them, which has nothing to heal.
    const { x, y } = back.heroes[0]!;
    const light = { kind: Missile.Circle, ticks: 300, total: 300, radius: 200, might: 100 };
    back.zones.push({ id: 1, x, y, owner: 1, ...light });
    for (let t = 0; t < 120; t++) step(back, new Map());
    expect(back.heroes[1]!.stats.healing).toBe(0);
    expect(unpackWorld(written(back))).toBeDefined();
  });

  it("loses only the map of an earlier floor that is generated otherwise by now", () => {
    const world = onTheWay(2, 2);
    step(world, new Map());
    Object.assign(world, { campTicks: 0, travel: 1, clearedTicks: 1 });
    step(world, new Map());
    // Up again: floor 3 is the deepest, and some of it is broken.
    world.broken[0] = true;
    Object.assign(world, { campTicks: 0, travel: -1, clearedTicks: 1 });
    for (let t = 0; t < 20; t++) step(world, new Map());
    expect([...world.exploredBefore.keys()]).toEqual([1, 2, 3]);
    expect(world.deepBroken[0]).toBe(true);
    const packed = written(world);
    const without = (level: number): World => {
      const changed = forged(packed, (body) => {
        const floor = body.before.find((each) => each.level === level)!;
        // Also larger than it is now.
        Object.assign(floor, { print: 1, explored: "~zzz" });
      });
      return unpackWorld(changed)!;
    };
    const back = without(1);
    expect([...back.exploredBefore.keys()]).toEqual([2, 3]);
    expect(back.deepBroken).toEqual(world.deepBroken);
    expect(back.explored).toEqual(world.explored);
    expect(without(3).deepBroken).toEqual([]);
    // Back there it is found anew, and all can be saved again.
    Object.assign(back, { travel: -1, clearedTicks: 1 });
    for (let t = 0; t < 20; t++) step(back, new Map());
    expect(back.room.level).toBe(1);
    expect(back.explored.size).toBeGreaterThan(0);
    expect(unpackWorld(written(back))).toEqual(back);
    // Of the same floor and yet no map: that is damage.
    const damaged = forged(packed, (body) => (body.before[0]!.explored = "~zzz"));
    expect(unpackWorld(damaged)).toBeUndefined();
  });

  it(
    "is refused or can be played on, whatever is written in any one place",
    { timeout: 60_000 },
    () => {
      const packed = written(inFight());
      const paths: (string | number)[][] = [];
      const visit = (value: unknown, path: (string | number)[]): void => {
        paths.push(path);
        if (typeof value !== "object" || value === null) return;
        for (const key of Object.keys(value)) visit((value as Any)[key], [...path, key]);
      };
      type Any = Record<string, unknown>;
      visit(packed.body, []);
      const junk = [null, "x", -1, 1e300, {}, [], 0.5, true, 7, "-0", [null], 1e9];
      let played = 0;
      paths.slice(1).forEach((path, i) => {
        const other = forged(packed, (body) => {
          const holder = path.slice(0, -1).reduce<Any>((at, key) => at[key] as Any, body as never);
          holder[path.at(-1)!] = junk[(i * 7 + path.length) % junk.length];
        });
        const world = unpackWorld(other);
        if (!world) return;
        played++;
        for (let t = 0; t < 5; t++) step(world, new Map());
        expect(Number.isFinite(hashWorld(world))).toBe(true);
      });
      expect(paths.length).toBeGreaterThan(400);
      expect(played).toBeLessThan(paths.length / 2);
    },
  );

  it("of format 6 knows its healers as the computer's own", () => {
    const saved = structuredClone(floor8f) as unknown as PackedWorld;
    const heroes = saved.body.world["heroes"] as ({ bot: boolean } | null)[];
    heroes.forEach((hero, slot) => hero && (hero.bot = slot > 0));
    const old = forged(saved, () => {});
    const back = unpackWorld(old)!;
    expect(back.heroes.map((hero) => hero?.helper)).toEqual(
      back.heroes.map((hero) => hero && hero.slot > 0),
    );
    expect(back.heroes.filter((hero) => hero?.helper).length).toBeGreaterThan(1);
    expect(unpackWorld(written(back))).toEqual(back);
  });
});

/**
 * Worlds saved by an earlier version of the game, and what became of them then. If one of these
 * tests fails, the game has changed for the saves that players have on their phones. Decide:
 *
 * - A save still means the same and only goes on by new rules (damage, health, speed, what fiends
 *   do): nothing is wrong. `npx tsx tools/playtest/moments.ts` writes down what is expected now; the
 *   worlds stay the old ones.
 * - Something in a save means something else (numbers given to other things, another unit, quest
 *   things in another order or place, a field used otherwise), or it is refused: raise
 *   `WORLD_FORMAT` in moment.ts and make new worlds with
 *   `npx tsx tools/playtest/moments.ts --new`. Then either translate the old format there
 *   (`inWordsOfNow`) and keep its worlds here, or let it be refused and not misread, and take its
 *   worlds away. In that case whoever was in a run loses it: is it worth that?
 *
 * Never write down what is expected anew without having decided which of the two it is.
 */
describe("a world saved by an earlier version", () => {
  it.each([
    ["on floor 8 with quests and shots", 1, floor8, expected.floor8],
    ["before the Lantern King", 1, hall, expected.hall],
    ["on floor 8 with quests and shots", 2, floor8b, expected["floor8-2"]],
    ["before the Lantern King", 2, hallB, expected["hall-2"]],
    ["on floor 8 with quests and shots", 3, floor8c, expected["floor8-3"]],
    ["before the Lantern King", 3, hallC, expected["hall-3"]],
    ["on floor 8 with quests and shots", 4, floor8d, expected["floor8-4"]],
    ["before the Lantern King", 4, hallD, expected["hall-4"]],
    ["on floor 8 with quests and shots", 5, floor8e, expected["floor8-5"]],
    ["before the Lantern King", 5, hallE, expected["hall-5"]],
    ["on floor 8 with quests and shots", 6, floor8f, expected["floor8-6"]],
    ["before the Lantern King", 6, hallF, expected["hall-6"]],
    ["on floor 8 with quests and shots", 7, floor8g, expected["floor8-7"]],
    ["before the Lantern King", 7, hallG, expected["hall-7"]],
    ["on floor 8 with quests and shots", WORLD_FORMAT, floor8h, expected["floor8-8"]],
    ["before the Lantern King", WORLD_FORMAT, hallH, expected["hall-8"]],
  ])("goes on as it did then, %s, format %i", (_, format, saved, then) => {
    expect(saved.format).toBe(format);
    expect(outcome(saved)).toEqual(then);
  });

  it("of format 1 has its one boss in the list, and is saved again in the format of today", () => {
    for (const [saved, then] of [
      [floor8, expected.floor8],
      [hall, expected.hall],
    ] as const) {
      const world = unpackWorld(saved)!;
      const { boss } = saved.body.world as { boss?: unknown };
      // How long it still counted as fighting a party is no longer asked.
      const { company, ...rest } = (boss ?? {}) as { company?: number };
      expect(company === undefined).toBe(!boss);
      expect(written(world).body.world["bosses"]).toEqual(boss ? [rest] : []);
      expect(world.bosses.length).toBe(saved === hall ? 1 : 0);
      const again = written(world);
      expect(again.format).toBe(WORLD_FORMAT);
      expect(outcome(again)).toEqual(then);
    }
  });

  it("from before the Battlemage and the Rogue has nineteen boons, and none of theirs", () => {
    for (const saved of [floor8, floor8b, floor8c, floor8d, floor8e, floor8f, floor8g]) {
      const world = unpackWorld(saved)!;
      for (const hero of world.heroes) {
        if (hero) expect(hero.boons.slice(13)).toEqual([0, 0, 0, 0, 0, 0]);
      }
      expect(world.enemies.every((e) => e.markTicks === 0 && e.tripPause === 0)).toBe(true);
    }
  });

  it("is refused if it is of another format than it says", () => {
    expect(unpackWorld({ ...hall, format: WORLD_FORMAT })).toBeUndefined();
    expect(unpackWorld({ ...hallB, format: 1 })).toBeUndefined();
    expect(unpackWorld({ ...hallB, format: 3 })).toBeUndefined();
    for (const format of [1, 2, 4, 5, WORLD_FORMAT]) {
      expect(unpackWorld({ ...hallC, format })).toBeUndefined();
    }
    for (const format of [1, 2, 3, 5, WORLD_FORMAT]) {
      expect(unpackWorld({ ...hallD, format })).toBeUndefined();
    }
    for (const format of [1, 2, 3, 4, WORLD_FORMAT]) {
      expect(unpackWorld({ ...hallE, format })).toBeUndefined();
    }
    for (const format of [1, 2, 3, 4, 5, WORLD_FORMAT]) {
      expect(unpackWorld({ ...hallF, format })).toBeUndefined();
    }
    for (const format of [1, 2, 3, 4, 5, 6, WORLD_FORMAT]) {
      expect(unpackWorld({ ...hallG, format })).toBeUndefined();
    }
    for (const format of [1, 2, 3, 4, 5, 6, 7]) {
      expect(unpackWorld({ ...hallH, format })).toBeUndefined();
    }
    for (const format of [0, 3, "1", null, undefined]) {
      expect(unpackWorld({ ...hall, format })).toBeUndefined();
    }
  });

  it("means the same by its numbers", () => {
    expect(meanings()).toEqual(expected.meanings);
  });

  it("is followed by floors 1 to 10 as they were made and fought then", { timeout: 60_000 }, () => {
    expect(asEver()).toEqual(expected.floors);
  });
});
