/** All four bosses at once below the last hall, and the clock that gives them turns (docs/specs/foundry.md). */
import { describe, expect, it } from "vitest";
import {
  BEATS,
  BOSSES,
  CASTING_HALL,
  EnemyState,
  EnemyType,
  FINAL_FLOOR,
  MOST_CIRCLES,
  QUESTS,
  Quest,
  RunResult,
  STAIR_TICKS,
  addHero,
  bossFactor,
  createWorld,
  generateFloor,
  goDeeper,
  hallOf,
  hashWorld,
  intervene,
  isBoss,
  isFloor,
  isHall,
  isRing,
  kingBeaten,
  packWorld,
  puzzleOf,
  resumeRun,
  saveRun,
  step,
  summarise,
  unpackWorld,
  wayUp,
  type Enemy,
  type World,
} from "../src/index";
import { guard } from "../../../tools/playtest/bots";
import { HallWatch } from "../../../tools/playtest/hallRules";
import { bossWorld, think } from "./bossBots";

const { Clapper, Morel, Hog, King } = EnemyType;
const { Walk, Windup, Charge, Recover, Dazed, Cast } = EnemyState;
const ALL_FOUR = [Clapper, Morel, Hog, King];

const up = (world: World): Enemy[] => world.enemies.filter((e) => isBoss(e.type) && e.health > 0);
const find = (world: World, type: number): Enemy => world.enemies.find((e) => e.type === type)!;
const stateOf = (world: World, type: number) => world.bosses[ALL_FOUR.indexOf(type as 10)]!;
const through = (world: World): World => unpackWorld(JSON.parse(JSON.stringify(packWorld(world))))!;

/** What begins in each tick, while nobody does anything and nobody falls for good. */
function watch(world: World, ticks: number): { tick: number; type: number; nth: number }[] {
  const seen: { tick: number; type: number; nth: number }[] = [];
  for (let t = 1; t <= ticks; t++) {
    const before = world.bosses.map((b) => b.step);
    guard(world);
    for (const hero of world.heroes) if (hero) hero.health = Math.max(hero.health, 60);
    step(world, new Map());
    world.bosses.forEach((b, i) => {
      if (b.step > before[i]!) seen.push({ tick: t, type: ALL_FOUR[i]!, nth: before[i]! });
    });
  }
  return seen;
}
/** The hall with a party in it and all four awake. */
function awake(heroes = 4, seed = 1): World {
  const world = bossWorld(CASTING_HALL, heroes, seed, 1);
  watch(world, 2);
  expect(up(world)).toHaveLength(4);
  return world;
}
/** From the blow to the end of its fall. */
const fell = (world: World, type: number): void => {
  find(world, type).health = 0;
  watch(world, 20);
};
/** The next turn is this one's, with this move of its cycle, in the next tick. */
function turnOf(world: World, type: number, nth: number): void {
  stateOf(world, type).step = nth;
  world.conductor = { wait: 1, turn: ALL_FOUR.indexOf(type as 10) };
  world.shots = [];
  for (const enemy of up(world)) Object.assign(enemy, { state: Walk, stateTicks: 0 });
}
const red = (n: number, radius: number, more = {}) =>
  Array.from({ length: n }, (_, i) => ({
    ...{ id: 9000 + i, x: 100, y: 100, fuse: 50, targetSlot: -1, power: 0, damage: 1, radius },
    ...{ volley: 4000, ...more },
  }));

describe("the Casting Hall", () => {
  it("is one bare arena with all four, larger than the last hall and without a way up", () => {
    const room = generateFloor(7, CASTING_HALL);
    expect(room).toMatchObject({ level: 13, width: 960, height: 960, packs: [], containers: [] });
    expect(room.arena).toEqual({ x: 480, y: 480, half: 390, bosses: ALL_FOUR });
    expect([room.exit, room.secret, wayUp(room)]).toEqual([undefined, undefined, undefined]);
    expect([room.traps, room.doors]).toEqual([[], []]);
    expect(generateFloor(7, FINAL_FLOOR).width).toBe(760);
  });

  it("is the lowest floor, under the two of the Foundry", () => {
    const levels = Array.from({ length: 16 }, (_, i) => i - 1);
    expect(levels.filter(isFloor)).toEqual(levels.slice(1, -1));
    expect(levels.filter(isHall)).toEqual([10, 13]);
  });

  it("lies on the way down from the last hall for those who have won, as they stand", () => {
    const world = createWorld(40, generateFloor(50, FINAL_FLOOR));
    world.spawnPacks = true;
    for (const slot of [0, 1]) addHero(world, slot);
    expect(goDeeper(world)).toBe(false);
    Object.assign(world, { result: RunResult.Won, bossesBeaten: 4, gold: 77, found: 0b101 });
    const puzzle = puzzleOf(world);
    const boons = world.heroes.map((h) => h && [...h.boons]);
    expect(goDeeper(world)).toBe(true);
    // A save from the stairs is read and goes the same way.
    const saved = through(world);
    const now = through(world);
    const resumed = resumeRun(saveRun(now, 1), now, [{ slot: 0, heroClass: 0, kept: undefined }]);
    for (let t = 0; t <= STAIR_TICKS; t++) for (const w of [world, saved]) step(w, new Map());
    for (const w of [world, saved, resumed]) {
      expect(w.room).toMatchObject({ level: 11, seed: 51 });
      expect(w).toMatchObject({ gold: 77, found: 0b101, result: 0, bossesBeaten: 4, deepest: 11 });
      expect([w.campTicks > 0, w.loadTicks > 0, puzzleOf(w)]).toEqual([true, true, puzzle]);
    }
    expect(world.heroes.map((h) => h && [...h.boons])).toEqual(boons);
    expect(hashWorld(saved)).toBe(hashWorld(world));
    expect(goDeeper(world)).toBe(false);
  });

  it("is not in a save of those who have not won", () => {
    const world = createWorld(40, generateFloor(50, FINAL_FLOOR));
    world.spawnPacks = true;
    Object.assign(world, { travel: 1, clearedTicks: 5 });
    expect(unpackWorld(packWorld(world))).toBeUndefined();
    world.bossesBeaten = 4;
    expect(unpackWorld(packWorld(world))).toBeDefined();
  });

  it("does not take the win back, whatever happens there", () => {
    const world = awake();
    expect([kingBeaten(world), world.bossesBeaten]).toEqual([true, 4]);
    for (const hero of world.heroes) if (hero) hero.health = 0;
    step(world, new Map());
    expect(world.result).not.toBe(RunResult.Won);
    expect(summarise(world).won).toBe(true);
    // And one who has not come so far has not won.
    const above = bossWorld(9, 2);
    expect(summarise(above).won).toBe(false);
  });

  it("counts nobody who falls once the party is down, as from an arrow in the air", () => {
    for (const [level, before] of [
      [FINAL_FLOOR, 3],
      [CASTING_HALL, 4],
    ] as const) {
      const world = bossWorld(level, 2, 1, 1);
      watch(world, 2);
      const last = find(world, King);
      world.enemies = world.enemies.filter((e) => !isBoss(e.type) || e === last);
      for (const hero of world.heroes) {
        if (hero) Object.assign(hero, { health: 0, secondWindUsed: true });
      }
      step(world, new Map());
      expect([world.result, world.bossesBeaten]).toEqual([RunResult.Wiped, before]);
      last.health = 0;
      for (let t = 0; t < 60; t++) step(world, new Map());
      expect([world.result, world.bossesBeaten]).toEqual([RunResult.Wiped, before]);
      expect(summarise(world).won).toBe(level === CASTING_HALL);
    }
  });

  it("is won when all four have fallen", () => {
    const world = awake();
    for (const type of [King, Clapper, Hog]) fell(world, type);
    expect([world.result, world.bossesBeaten]).toEqual([RunResult.None, 4]);
    fell(world, Morel);
    expect([world.result, world.bossesBeaten]).toEqual([RunResult.Won, 5]);
  });
});

describe("the conductor", () => {
  it("lets one begin a beat, in turn, each with the next move of its own", () => {
    const seen = watch(awake(), 2400).filter(({ type, nth }) => type !== Hog || nth % 5 === 0);
    const [first, ...rest] = seen;
    expect(first).toMatchObject({ type: Clapper, nth: 0 });
    let last = first!;
    for (const one of rest) {
      // A beat apart, or two where one was busy, and the bell stops the clock.
      const apart = one.tick - last.tick;
      expect(apart).toBeGreaterThanOrEqual(BEATS[4]!);
      last = one;
    }
    for (const type of ALL_FOUR) {
      const own = seen.filter((s) => s.type === type).map((s) => s.nth);
      expect(own.length).toBeGreaterThan(1);
      if (type !== Hog) expect(own).toEqual(own.map((_, i) => i));
    }
    expect(seen.slice(0, 4).map((s) => s.type)).toEqual(ALL_FOUR);
  });

  it("goes faster with fewer, and leaves out the fallen", () => {
    const world = awake();
    fell(world, Hog);
    for (const [fallen, beat, order] of [
      [undefined, 100, [Clapper, Morel, King]],
      [King, 90, [Clapper, Morel]],
    ] as const) {
      if (fallen) fell(world, fallen);
      turnOf(world, Clapper, 0);
      stateOf(world, Morel).step = 2;
      const seen = watch(world, 1 + beat * (order.length - 1));
      expect(seen.map((s) => s.type)).toEqual(order);
      expect(seen.map((s) => s.tick)).toEqual(order.map((_, i) => 1 + beat * i));
    }
  });

  it("passes over whoever is still busy: that beat stays empty", () => {
    const world = awake();
    turnOf(world, Morel, 0);
    Object.assign(find(world, Morel), { state: Recover, stateTicks: 40 });
    const seen = watch(world, 1 + BEATS[4]!);
    expect(seen).toEqual([{ tick: 1 + BEATS[4]!, type: Hog, nth: 0 }]);
    // The King too while he sits without his shield.
    turnOf(world, King, 0);
    stateOf(world, Hog).step = 0;
    const hall = hallOf(world)!;
    hall.window = 400;
    find(world, King).state = Dazed;
    expect(watch(world, 2)).toEqual([]);
    expect(world.conductor).toMatchObject({ turn: 0 });
  });

  it("counts the three rushes of the Hog as one turn", () => {
    const world = awake();
    turnOf(world, Hog, 0);
    const seen = watch(world, 420);
    const hog = seen.filter((s) => s.type === Hog);
    expect(hog.map((s) => s.nth)).toEqual([0, 1, 2]);
    // The others have their beats meanwhile.
    const others = seen.filter((s) => s.type !== Hog);
    expect(others.slice(0, 2).map((s) => [s.type, s.tick])).toEqual([
      [King, 1 + BEATS[4]!],
      [Clapper, 1 + 2 * BEATS[4]!],
    ]);
  });

  it("gives him two and a look at his ribbon once he has it back", () => {
    const world = awake();
    const quest = Quest.Race;
    world.quests |= 1 << quest;
    world.questDone[quest] = (1 << QUESTS[quest]!.nodes.length) - 1;
    turnOf(world, Hog, 0);
    const hog: number[] = [];
    let rested = 0;
    for (let t = 0; t < 420; t++) {
      watch(world, 1);
      const { state, stateTicks } = find(world, Hog);
      if (state === Windup && stateTicks === 60) hog.push(t);
      if (state === Recover && stateTicks > 100) rested++;
    }
    expect([hog.length, rested > 0, stateOf(world, Hog).step]).toEqual([2, true, 3]);
  });

  it("never lets a second ring hang", () => {
    const world = awake();
    turnOf(world, Clapper, 0);
    world.shots = red(1, 160);
    const seen = watch(world, 60);
    // It waits, and is not passed over.
    expect(seen).toEqual([{ tick: 50, type: Clapper, nth: 0 }]);
    expect(world.shots.filter(isRing)).toHaveLength(1);
  });

  it("never lets more than twelve circles hang", () => {
    const world = awake();
    turnOf(world, Hog, 3);
    world.shots = red(8, 40);
    // Eight more for eight heroes at most: one place too few.
    expect(watch(world, 49)).toEqual([]);
    expect(watch(world, 1)).toMatchObject([{ type: Hog }]);
    turnOf(world, Hog, 3);
    world.shots = red(MOST_CIRCLES - 8, 40);
    expect(watch(world, 1)).toMatchObject([{ type: Hog }]);
  });

  it("rings the supper bell alone, and stands still while it hangs", () => {
    const world = awake();
    turnOf(world, Clapper, 2);
    world.shots = red(1, 40, { fuse: 30 });
    Object.assign(find(world, Morel), { state: Charge, stateTicks: 40, targetSlot: 0 });
    Object.assign(stateOf(world, Hog), { step: 1 });
    // The Hog in the middle of his rushes holds back as well.
    const before = watch(world, 29);
    expect(before).toEqual([]);
    let waited = 0;
    while (!world.shots.some((s) => s.bell)) {
      expect(++waited).toBeLessThan(60);
      expect(watch(world, 1).filter((s) => s.type !== Clapper)).toEqual([]);
    }
    const { wait } = world.conductor!;
    expect(wait).toBe(BEATS[4]);
    let hung = 0;
    while (world.shots.some((s) => s.bell)) {
      hung++;
      expect(world.shots).toHaveLength(1);
      expect(up(world).some((e) => [Windup, Charge].some((s) => s === e.state))).toBe(false);
      expect(world.conductor!.wait).toBe(wait);
      watch(world, 1);
    }
    expect(hung).toBe(180);
    expect(find(world, Hog).state).toBe(Windup);
  });

  it("leaves the last one to its own clock, at its angry pace", () => {
    const world = awake();
    for (const type of [King, Clapper, Morel]) fell(world, type);
    stateOf(world, Hog).step = 3;
    const seen = watch(world, 600).filter(({ nth }) => nth % 5 > 2);
    expect(seen[0]!.tick).toBeGreaterThan(60);
    expect(seen[1]!.tick - seen[0]!.tick).toBe(BOSSES[Hog]!.angry);
  });

  it("gives the last one its pause from the very tick in which the third falls", () => {
    for (const last of ALL_FOUR) {
      for (const third of ALL_FOUR.filter((type) => type !== last)) {
        const world = awake();
        for (const type of ALL_FOUR) if (type !== last && type !== third) fell(world, type);
        world.shots = [];
        const own = stateOf(world, last);
        // Its own clock has long run out: with others there it goes by the common one.
        Object.assign(own, { wait: 0 });
        Object.assign(find(world, last), { state: Walk, stateTicks: 0 });
        world.conductor = { wait: 1000, turn: 0 };
        find(world, third).health = 0;
        const { step: before } = own;
        watch(world, 1);
        expect([last, third, own.step]).toEqual([last, third, before]);
        expect(own.wait).toBeGreaterThanOrEqual(89);
        expect(watch(world, 80)).toEqual([]);
      }
    }
  });

  it("does not begin before anybody is there, nor go on once nobody is", () => {
    const world = bossWorld(CASTING_HALL, 3);
    for (const hero of world.heroes) if (hero) Object.assign(hero, { x: 480, y: 900 });
    expect(watch(world, 300)).toEqual([]);
    expect(world.conductor).toBeUndefined();
    const fight = awake(3);
    watch(fight, 30);
    for (const hero of fight.heroes) if (hero) Object.assign(hero, { x: 480, y: 900 });
    const { wait } = fight.conductor!;
    watch(fight, 200);
    expect(fight.conductor!.wait).toBeGreaterThanOrEqual(wait - 1);
  });
});

describe("the four in the Casting Hall", () => {
  it("have their part of their health, for the party, and no secret counts", () => {
    for (const found of [0, 0b111111111]) {
      const world = bossWorld(CASTING_HALL, 6);
      world.found = found;
      watch(world, 2);
      for (const { type, maxHealth } of up(world)) {
        expect(maxHealth).toBe(
          Math.round(BOSSES[type]!.health * (type === King ? 1.25 : 1.1) * bossFactor(6)),
        );
      }
    }
  });

  it("get back less from a party of one to three", () => {
    const back = [1, 2, 3, 4, 10].map((heroes) => {
      const world = bossWorld(CASTING_HALL, heroes);
      watch(world, 2);
      for (const enemy of up(world)) enemy.health = Math.round(enemy.maxHealth / 2);
      const before = up(world).map((e) => e.health);
      watch(world, 60);
      return up(world).map((e, i) => e.health - before[i]!);
    });
    expect(back).toEqual([
      [2, 3, 5, 0],
      // Half of the King's three, in whole numbers, is too little to count.
      [5, 7, 10, 0],
      [7, 11, 15, 2],
      [10, 15, 20, 3],
      [10, 15, 20, 3],
    ]);
  });

  it("are weakened by an intervention, all of them and apart from those on the way", () => {
    const world = awake();
    world.interventions = [2, 2, 2, 2];
    const full = up(world).map((e) => e.maxHealth);
    expect(intervene(world)?.left).toBe(1);
    expect(up(world).map((e) => e.maxHealth)).toEqual(full.map((n) => Math.round(n * 0.75)));
    expect([world.interventions, world.interventionsTogether]).toEqual([[2, 2, 2, 2], 1]);
  });

  it("do not run into each other", () => {
    const world = awake();
    const [hog, king] = [find(world, Hog), find(world, King)];
    Object.assign(hog, { x: king.x - 150, y: king.y, facingX: 1, facingY: 0 });
    Object.assign(hog, { state: Charge, stateTicks: 50, targetSlot: 0 });
    let least = Infinity;
    for (let t = 0; t < 50 && hog.state === Charge; t++) {
      watch(world, 1);
      least = Math.min(least, Math.hypot(hog.x - king.x, hog.y - king.y));
    }
    expect(hog.state).toBe(Recover);
    expect(least).toBeGreaterThanOrEqual(hog.radius + king.radius);
    expect(least).toBeLessThan(hog.radius + king.radius + 7);
  });

  it("walk around each other", () => {
    const world = awake(1);
    const [morel, king] = [find(world, Morel), find(world, King)];
    Object.assign(morel, { x: king.x - 90, y: king.y, state: Walk });
    world.conductor = { wait: 1e6, turn: 0 };
    for (let t = 0; t < 900; t++) {
      Object.assign(world.heroes[0]!, { x: king.x + 250, y: king.y });
      watch(world, 1);
    }
    expect(morel.x).toBeGreaterThan(king.x);
  });

  it("goes on the same from a save in the middle of it, also after JSON", () => {
    const world = bossWorld(CASTING_HALL, 6, 3, 4);
    const play = (w: World, ticks: number): void => {
      for (let t = 0; t < ticks; t++) {
        guard(w);
        step(w, new Map(w.heroes.flatMap((h) => (h ? [[h.slot, think(w, h)]] : []))));
      }
    };
    play(world, 1500);
    expect(world.conductor).toBeDefined();
    const back = through(world);
    expect(hashWorld(back)).toBe(hashWorld(world));
    for (const w of [world, back]) play(w, 1500);
    expect(hashWorld(back)).toBe(hashWorld(world));
    world.conductor!.turn = (world.conductor!.turn + 1) % 4;
    expect(hashWorld(back)).not.toBe(hashWorld(world));
    // Nowhere else is there such a clock.
    const above = bossWorld(FINAL_FLOOR, 2);
    above.conductor = { wait: 5, turn: 0 };
    expect(unpackWorld(packWorld(above))).toBeUndefined();
  });

  it("keep every rule through whole fights", () => {
    const alone = new Set<number>();
    let [asked, safe] = [0, 0];
    for (let seed = 1; seed <= 25; seed++) {
      const heroes = [2, 3, 4, 6, 10][seed % 5]!;
      const world = bossWorld(CASTING_HALL, heroes, seed, 1 + (seed % 5));
      let called = 0;
      const rules = new HallWatch(world);
      watch(world, 2);
      // Every other one nearly over, to see the end of it too.
      if (seed % 2) for (const e of up(world)) e.health = Math.round(e.maxHealth / 8);
      for (let t = 0; t < 7200 && world.result === RunResult.None; t++) {
        guard(world);
        step(world, new Map(world.heroes.flatMap((h) => (h ? [[h.slot, think(world, h)]] : []))));
        rules.look();
        const { shots, enemies } = world;
        const standing = up(world);
        const says = `run ${seed}, tick ${t}`;
        if (shots.filter(isRing).length > 1) expect.fail(`${says}: two rings`);
        if (shots.length > MOST_CIRCLES) expect.fail(`${says}: ${shots.length} circles`);
        if (shots.some((s) => s.bell)) {
          const rushing = standing.some((e) => e.state === Windup || e.state === Charge);
          if (shots.length > 1 || rushing) expect.fail(`${says}: the bell is not alone`);
        }
        const fiends = enemies.filter((e) => !isBoss(e.type) && e.health > 0);
        called = Math.max(called, fiends.length);
        if (fiends.some((e) => e.type !== EnemyType.Bramblet)) expect.fail(`${says}: a stranger`);
        if (fiends.length > Math.min(3 + 2 * heroes, 16)) expect.fail(`${says}: too many`);
        for (const a of standing) {
          for (const b of standing) {
            const room = Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius;
            if (a !== b && room < -1e-6) expect.fail(`${says}: ${a.type} stands in ${b.type}`);
          }
        }
        if (standing.length === 1 && standing[0]!.state === Cast) alone.add(seed);
      }
      expect(called).toBeGreaterThan(0);
      // The same as the bots' measurements say, and room to stand.
      expect(rules.count.broken).toEqual([]);
      expect(rules.count.leastFree).toBeGreaterThan(45);
      asked += rules.count.asked;
      safe += rules.count.safe;
    }
    // The aim is 99.5 percent (#161). Most of whoever is missing presses against a boss as his ring
    // begins, with nothing left to pay for a dodge.
    expect(asked).toBeGreaterThan(500);
    expect(safe / asked).toBeGreaterThan(0.97);
    // Some of them get as far as the last one's own clock.
    expect(alone.size).toBeGreaterThan(2);
  }, 120_000);

  it("call nobody once the King has fallen", () => {
    const world = awake();
    fell(world, King);
    world.enemies = world.enemies.filter((e) => isBoss(e.type));
    for (const enemy of up(world)) enemy.health = Math.round(enemy.maxHealth / 4);
    watch(world, 900);
    expect(world.enemies.every((e) => isBoss(e.type))).toBe(true);
  });
});
