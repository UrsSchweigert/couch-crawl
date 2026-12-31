import { describe, expect, it } from "vitest";
import { HeroClass } from "@couch-crawl/protocol";
import {
  hallOf,
  BOSSES,
  BOSS_ALONE,
  BOSS_FLOOR_ELITES,
  BOSS_FLOOR_PACKS,
  DropKind,
  EnemyState,
  FINAL_FLOOR,
  HERO_SPEED,
  PUZZLES,
  PlateLook,
  Puzzle,
  NO_CLERIC_BOSS,
  RunResult,
  SHOT_FUSE,
  TICK_RATE,
  WINDOW_TICKS,
  bossFactor,
  chargeOf,
  createWorld,
  distanceMap,
  fuseOf,
  generateFloor,
  hashWorld,
  inArena,
  partyPower,
  plateAt,
  puzzleOf,
  step,
  type World,
} from "../src/index";
import { bossWorld, fight, finalWorld, withHealers } from "./bossBots";

const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
};
const boss = (world: World) => world.enemies.find((e) => e.id === world.bosses[0]?.id)!;

describe("boss floors", () => {
  it("have an open arena with no pack in it, and a way to it", () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const level of [3, 6, 9]) {
        const room = generateFloor(seed, level);
        const arena = room.arena!;
        expect(room.packs).toHaveLength(BOSS_FLOOR_PACKS);
        expect(room.packs.filter((p) => p.elite)).toHaveLength(BOSS_FLOOR_ELITES);
        expect(inArena(arena, room.exit!)).toBe(true);
        expect(inArena(arena, room.up!)).toBe(false);
        for (const spot of [...room.packs, ...room.containers, ...room.traps]) {
          expect(inArena(arena, spot)).toBe(false);
        }
        const cell = (x: number, y: number): number =>
          Math.floor(y / room.tile) * room.columns + Math.floor(x / room.tile);
        for (let x = arena.x - 290; x <= arena.x + 290; x += 20) {
          for (let y = arena.y - 290; y <= arena.y + 290; y += 20) {
            expect(room.walls[cell(x, y)]).toBe(false);
          }
        }
        const open = { ...room, solid: [...room.walls] };
        expect(distanceMap(open, room.up!, 1e6)[cell(arena.x, arena.y)]).toBeGreaterThan(0);
      }
    }
  });

  it("keep the stairs shut until the boss is beaten", () => {
    const world = bossWorld(3, 6);
    run(world, 5);
    expect(world.exitOpen).toBe(false);
    boss(world).immune = false;
    boss(world).state = EnemyState.Walk;
    boss(world).health = 0;
    run(world, 2);
    expect([world.exitOpen, world.bossesBeaten]).toEqual([true, 1]);
    const gear = world.drops.filter((d) => d.kind === DropKind.Gear);
    expect(gear).toHaveLength(12);
    expect(gear.every((d) => d.rarity! >= 3)).toBe(true);
  });
});

describe("a boss", () => {
  it("sleeps unhurt until more than half of the party is inside", () => {
    const world = bossWorld(3, 4);
    for (const slot of [0, 1]) Object.assign(world.heroes[slot]!, world.room.up);
    run(world, 60);
    expect(boss(world)).toMatchObject({ state: EnemyState.Asleep, immune: true });
    Object.assign(world.heroes[1]!, { x: world.room.arena!.x, y: world.room.arena!.y + 200 });
    run(world, 2);
    expect(boss(world).state).not.toBe(EnemyState.Asleep);
    expect(boss(world).maxHealth).toBe(Math.round(BOSSES[10]!.health * bossFactor(3)));
    // It grows with whoever comes later and never shrinks.
    Object.assign(world.heroes[0]!, { x: world.room.arena!.x, y: world.room.arena!.y + 200 });
    run(world, 2);
    const most = Math.round(BOSSES[10]!.health * bossFactor(4));
    expect(boss(world).maxHealth).toBe(most);
    Object.assign(world.heroes[0]!, world.room.up);
    run(world, 2);
    expect(boss(world).maxHealth).toBe(most);
  });

  describe("does the same damage through a fight", () => {
    const { Warrior, Cleric } = HeroClass;
    /** Old Clapper awake against six heroes, so many of them Clerics. */
    const awake = (clerics: number, inRun = 6): World => {
      const world = bossWorld(3, 6);
      world.heroes.forEach((hero, i) => {
        if (hero) hero.heroClass = i < clerics ? Cleric : Warrior;
        if (i >= inRun) world.heroes[i] = undefined;
      });
      for (let t = 0; t < 600 && (t < 1 || boss(world).state === EnemyState.Asleep); t++)
        run(world, 1);
      return world;
    };
    /** The power of its next ring. */
    const ring = (world: World): number => {
      world.shots = [];
      Object.assign(world.bosses[0]!, { step: 0, wait: 1 });
      for (let t = 0; world.shots.length === 0 && t < 200; t++) {
        for (const hero of world.heroes) if (hero) Object.assign(hero, { health: 100 });
        run(world, 1);
        if (world.shots.length === 0) world.bosses[0]!.step = 0;
      }
      return world.shots[0]!.power!;
    };

    it("whoever leaves, the only Cleric or all but one", () => {
      const healed = awake(1);
      const before = ring(healed);
      healed.heroes[0] = undefined;
      expect(ring(healed)).toBe(before);
      const none = awake(0);
      const low = ring(none);
      expect(low).toBeLessThan(before);
      for (const slot of [1, 2, 3, 4, 5]) none.heroes[slot] = undefined;
      expect(ring(none)).toBe(low);
    });

    it("and grows with whoever comes, but never for a Cleric among them", () => {
      const world = awake(0, 5);
      const { scaledFor, share } = world.bosses[0]!;
      const extra = { ...structuredClone(world.heroes[0]!), slot: 5, heroClass: Cleric };
      world.heroes[5] = extra;
      run(world, 2);
      expect(world.bosses[0]!.scaledFor).toBe(scaledFor + 1);
      expect(world.bosses[0]!.share).toBe(share);
      const hash = hashWorld(world);
      world.bosses[0]!.share++;
      expect(hashWorld(world)).not.toBe(hash);
    });

    it("or more, but never less, however many come to a hero who was alone and go again", () => {
      for (const level of [3, 6, 9, FINAL_FLOOR]) {
        for (const first of [Warrior, Cleric, HeroClass.Ranger]) {
          for (const others of [Warrior, Cleric]) {
            const world = bossWorld(level, 1);
            world.heroes[0]!.heroClass = first;
            do run(world, 1);
            while (boss(world).state === EnemyState.Asleep);
            let [thrown, charge] = [0, 0];
            for (const heroes of [1, 2, 3, 1, 4, 7, 10, 1]) {
              for (let slot = 1; slot < 10; slot++) {
                const friend = { ...structuredClone(world.heroes[0]!), slot, heroClass: others };
                world.heroes[slot] = slot < heroes ? friend : undefined;
              }
              run(world, 2);
              const { scaledFor, share } = world.bosses[0]!;
              const now = partyPower(world, scaledFor, share);
              expect(now).toBeGreaterThanOrEqual(thrown);
              expect(boss(world).power).toBeGreaterThanOrEqual(charge);
              [thrown, charge] = [now, boss(world).power];
            }
          }
        }
      }
    });

    it("or more, but never less, once somebody comes to a hero who was alone, and has gone again", () => {
      for (const level of [3, 6, 9, FINAL_FLOOR]) {
        for (const first of [Warrior, Cleric, HeroClass.Ranger]) {
          for (const second of [Warrior, Cleric]) {
            const world = bossWorld(level, 1);
            world.heroes[0]!.heroClass = first;
            do run(world, 1);
            while (boss(world).state === EnemyState.Asleep);
            const thrown = (): number => {
              const { scaledFor, share } = world.bosses[0]!;
              return partyPower(world, scaledFor, share);
            };
            const [before, charge] = [thrown(), boss(world).power];
            const friend = { ...structuredClone(world.heroes[0]!), slot: 1, heroClass: second };
            for (const there of [friend, undefined, friend]) {
              world.heroes[1] = there && { ...there };
              run(world, 2);
              expect(world.bosses[0]!.scaledFor).toBe(2);
              expect(thrown()).toBeGreaterThanOrEqual(before);
              expect(boss(world).power).toBeGreaterThanOrEqual(charge);
            }
            // No more than that either, or than any two of them would face.
            const two = second === Cleric || first === Cleric ? 100 : NO_CLERIC_BOSS[1]!;
            expect(thrown()).toBeLessThanOrEqual(
              Math.max(before * 1.01 + 2, partyPower(world, 2, two)),
            );
          }
        }
      }
    });
  });

  it.each([
    ["played by a bot", true],
    ["cut off and led after the party", false],
  ])("is made for two if the other, %s, is a step behind", (_, bot) => {
    const world = bossWorld(3, 2);
    Object.assign(world.heroes[1]!, { ...world.room.up, away: true, bot });
    do run(world, 1);
    while (boss(world).state === EnemyState.Asleep);
    expect(world.bosses[0]).toMatchObject({ scaledFor: 2, share: 100 });
    Object.assign(world.heroes[1]!, { x: world.heroes[0]!.x, y: world.heroes[0]!.y });
    run(world, 2);
    expect(world.bosses[0]).toMatchObject({ scaledFor: 2, share: 100 });
  });

  it.each([
    ["is all alone", 0],
    ["has a friend who is down outside", 1],
    ["has five friends who are down outside", 5],
  ])("goes by the class of a hero who %s, but its charge never does more than usual", (_, down) => {
    for (const level of [3, 6, 9, FINAL_FLOOR]) {
      for (const heroClass of [HeroClass.Warrior, HeroClass.Cleric, HeroClass.Ranger]) {
        const world = bossWorld(level, 1 + down);
        world.heroes[0]!.heroClass = heroClass;
        for (const hero of world.heroes) {
          if (hero && hero.slot > 0) Object.assign(hero, { ...world.room.up, health: 0 });
        }
        for (let t = 0; t < 600 && (t < 1 || boss(world).state === EnemyState.Asleep); t++)
          run(world, 1);
        const own = BOSS_ALONE[heroClass]![level === FINAL_FLOOR ? 3 : level / 3 - 1]!;
        expect(world.bosses[0]!.share).toBe(own);
        expect(boss(world).power).toBe(Math.min(own, 100));
        expect(boss(world).maxHealth).toBe(BOSSES[boss(world).type]!.health);
      }
    }
  });

  it("does the same attacks in the same order", () => {
    const radii: number[] = [];
    const world = bossWorld(3, 1);
    const seen = new Set<number>();
    for (let t = 0; t < 600; t++) {
      world.heroes[0]!.health = 100;
      run(world, 1);
      for (const s of world.shots) if (!seen.has(s.id)) radii.push(s.radius ?? 0);
      for (const s of world.shots) seen.add(s.id);
    }
    expect(radii.slice(0, 4)).toEqual([140, 40, 40, 140]);
  });

  it.each([3, 6, 9])("of floor %i is beaten by six bots in a few minutes", (level) => {
    const world = bossWorld(level, 6);
    const ticks = fight(world, 60 * 60 * 8);
    expect(world.bossesBeaten).toBe(level / 3);
    console.info(`${BOSSES[9 + level / 3]!.name}: ${Math.round(ticks / 60)} s`);
    expect(ticks).toBeGreaterThan(60 * 30);
  });

  it.each([
    [3, 1, 3],
    [6, 0, 5],
    [9, 3, 8],
    [FINAL_FLOOR, 0, 3],
  ])(
    "of floor %i hurts a hero once where the circles of one volley overlap",
    (level, at, count) => {
      // What the first circles cost heroes who all stand on one spot, with only so many of them left.
      const lost = (left: number): number[] => {
        const world = bossWorld(level, 8, 1, Puzzle.Together);
        const { x, y } = world.room.arena!;
        const together = (): void => {
          for (const hero of world.heroes) {
            // So healthy that nobody drinks a potion.
            if (hero) Object.assign(hero, { x, y: y + 200, health: 1000, invulnTicks: 0 });
          }
        };
        do run(world, 1);
        while (boss(world).state === EnemyState.Asleep);
        Object.assign(world.bosses[0]!, { step: at, wait: 1 });
        for (let t = 0; world.shots.length === 0 && t < 100; t++) {
          together();
          run(world, 1);
        }
        expect(world.shots).toHaveLength(count);
        expect(new Set(world.shots.map((s) => s.volley)).size).toBe(1);
        const spot = { x, y: y + 200 };
        world.shots = world.shots.slice(0, left).map((s) => ({ ...s, ...spot, targetSlot: -1 }));
        while (world.shots.length > 0) {
          together();
          world.enemies = world.enemies.filter((e) => e.id === world.bosses[0]!.id);
          run(world, 1);
        }
        return world.heroes.flatMap((h) => (h ? [1000 - h.health] : []));
      };
      const one = lost(1);
      expect(Math.min(...one)).toBeGreaterThan(0);
      expect(lost(count)).toEqual(one);
    },
  );

  it("hurts once for each volley, and fiends' spores each for themselves", () => {
    const cost = (volleys: (number | undefined)[]): number => {
      const world = bossWorld(3, 1);
      const hero = world.heroes[0]!;
      const { x, y } = hero;
      const circle = { x, y, fuse: 1, targetSlot: -1, power: 100, damage: 10, radius: 40 };
      volleys.forEach((volley, i) =>
        world.shots.push({ ...circle, id: 900 + i, ...(volley === undefined ? {} : { volley }) }),
      );
      const before = hero.health;
      run(world, 1);
      return before - hero.health;
    };
    const one = cost([1]);
    expect(one).toBeGreaterThan(0);
    expect(cost([1, 1, 1])).toBe(one);
    expect(cost([1, 1, 2])).toBe(2 * one);
    expect(cost([undefined, undefined])).toBe(2 * one);
  });

  it("warns long enough to walk out from beside it, and longer the larger the circle", () => {
    const step = HERO_SPEED / TICK_RATE;
    for (const [type, { cycle, radius }] of Object.entries(BOSSES)) {
      for (const move of cycle) {
        if (move.do === "rush") continue;
        // The Warrior swings from here; a circle lies right under its target.
        const from = move.do === "ring" ? radius + 30 : 0;
        const walk = (move.radius - from) / step;
        expect(fuseOf(move.radius) - walk, `${type} ${move.do}`).toBeGreaterThanOrEqual(20);
      }
    }
    const lane = chargeOf(12).side / step;
    expect(SHOT_FUSE - lane).toBeGreaterThanOrEqual(20);
  });

  it("never leaves its arena, however it rushes", { timeout: 60000 }, () => {
    for (const level of [6, 9]) {
      for (const seed of [7, 30, 79, 139, 197]) {
        const world = bossWorld(level, 6, seed);
        for (let t = 0; t < 40; t++) {
          fight(world, 100);
          const at = boss(world);
          if (at) expect(inArena(world.room.arena!, at)).toBe(true);
        }
      }
    }
  });

  it("walks home if it is ever outside", () => {
    const world = bossWorld(6, 1);
    run(world, 40);
    const { x, half } = world.room.arena!;
    boss(world).x = x + half + 30;
    world.bosses[0]!.wait = 1e6;
    for (let t = 0; t < 400; t++) {
      world.heroes[0]!.health = 100;
      run(world, 1);
    }
    expect(inArena(world.room.arena!, boss(world))).toBe(true);
  });

  it("is the same for the same seed", () => {
    const [a, b] = [finalWorld(3, 4), finalWorld(3, 4)];
    for (const world of [a, b]) fight(world, 2000);
    expect(hashWorld(a)).toBe(hashWorld(b));
  });
});

describe("a boss recovers", () => {
  /** Awake, at half its health, with nobody hitting it. */
  const hurt = (level: number, players: number): World => {
    const world = bossWorld(level, players);
    run(world, 2);
    boss(world).health = Math.round(boss(world).maxHealth / 2);
    return world;
  };
  /** The heroes only stand there, and nothing can fell them. */
  const wait = (world: World, seconds: number): void => {
    for (let t = 0; t < seconds * TICK_RATE; t++) {
      for (const hero of world.heroes) if (hero) hero.health = 100;
      run(world, 1);
    }
  };

  it.each([3, 6, 9, FINAL_FLOOR])("slowly on floor %i, up to its full health", (level) => {
    const world = hurt(level, 4);
    const { heals } = BOSSES[boss(world).type]!;
    expect(heals).toBeGreaterThan(0);
    const half = boss(world).health;
    wait(world, 5);
    expect(boss(world).health).toBe(half + 5 * heals);
    boss(world).health = boss(world).maxHealth - 1;
    wait(world, 2);
    expect(boss(world).health).toBe(boss(world).maxHealth);
    const alone = hurt(level, 1);
    const before = boss(alone).health;
    wait(alone, 5);
    // The King does not recover from the only hero left in the run.
    expect(boss(alone).health).toBe(before + (level === FINAL_FLOOR ? 0 : 5 * heals));
  });

  it("no faster from one hero alone, whether the others are down, outside, gone or never came", () => {
    const { heals } = BOSSES[10]!;
    const gained = (world: World): number => {
      const before = boss(world).health;
      wait(world, 1);
      return boss(world).health - before;
    };
    expect(gained(hurt(3, 1))).toBe(heals);
    const world = hurt(3, 2);
    Object.assign(world.heroes[1]!, world.room.up);
    expect(gained(world)).toBe(heals);
    world.heroes[1]!.health = 0;
    run(world, TICK_RATE);
    world.heroes[1] = undefined;
    expect(gained(world)).toBe(heals);
  });

  it("but the King not from the last hero left in the run", () => {
    const world = hurt(FINAL_FLOOR, 2);
    const half = boss(world).health;
    world.heroes[1] = undefined;
    wait(world, 5);
    expect(boss(world).health).toBe(half);
  });

  it("but never undoes the blow that breaks a third off the King", () => {
    for (let phase = 0; phase < TICK_RATE; phase++) {
      const world = hurt(FINAL_FLOOR, 4);
      run(world, phase);
      const king = boss(world);
      const hall = world.bosses[0]!.hall!;
      const least = Math.round((2 * king.maxHealth) / 3);
      hall.window = 100;
      Object.assign(king, { least, health: least, immune: false, state: EnemyState.Dazed });
      run(world, 1);
      expect([hall.thirds, hall.window], `phase ${phase}`).toEqual([2, 0]);
    }
  });

  it("but not in its sleep, and not once it has fallen", () => {
    const world = bossWorld(3, 4);
    for (const hero of world.heroes) if (hero) Object.assign(hero, world.room.up);
    run(world, 1);
    boss(world).health = 100;
    run(world, TICK_RATE);
    expect(boss(world)).toMatchObject({ state: EnemyState.Asleep, health: 100 });
    const fallen = hurt(3, 4);
    boss(fallen).health = 0;
    run(fallen, 2);
    expect(boss(fallen)).toMatchObject({ state: EnemyState.Dying, health: 0 });
  });

  it("but never past a third already broken off the King", () => {
    const world = hurt(FINAL_FLOOR, 4);
    const { maxHealth } = boss(world);
    world.bosses[0]!.hall!.thirds = 2;
    boss(world).health = Math.round((2 * maxHealth) / 3) - 1;
    wait(world, 5);
    expect(boss(world).health).toBe(Math.round((2 * maxHealth) / 3));
  });
});

describe("the Lantern King", () => {
  it("sets one of five puzzles, by the run", () => {
    const found = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      found.add(puzzleOf(createWorld(seed, generateFloor(seed + FINAL_FLOOR, FINAL_FLOOR))));
    }
    expect([...found].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("cannot be hurt behind his shield, and by a third at most in one window", () => {
    const world = finalWorld(1, Puzzle.Together);
    run(world, 2);
    const king = boss(world);
    const hero = world.heroes[0]!;
    const keep = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) {
        hero.health = 100;
        run(world, 1);
      }
    };
    expect(king.immune).toBe(true);
    Object.assign(hero, plateAt(world.room, world.bosses[0]!.hall!.plates[0]!.spot));
    keep(92);
    expect(world.bosses[0]!.hall!.window).toBeGreaterThan(WINDOW_TICKS - 5);
    expect([king.immune, king.least]).toEqual([false, 3467]);
    keep(WINDOW_TICKS);
    expect([king.immune, world.bosses[0]!.hall!.round, king.health]).toEqual([true, 2, 5200]);
  });

  it("calls no new fiends while embers of the last ones lie there", () => {
    const world = finalWorld(1, Puzzle.Embers);
    const hero = world.heroes[0]!;
    run(world, 80);
    const fiends = world.enemies.filter((e) => e.type === 1);
    expect(fiends.length).toBeGreaterThan(0);
    for (const fiend of fiends) Object.assign(fiend, { health: 0 });
    Object.assign(hero, { x: 380, y: 480, health: 100 });
    run(world, 40);
    expect(world.enemies.filter((e) => e.type === 1)).toHaveLength(0);
    expect(world.bosses[0]!.hall!.embers.length).toBe(fiends.length);
  });

  it("shows the order again after a wrong plate", () => {
    const world = finalWorld(1, Puzzle.Echo);
    run(world, 1);
    const { hall } = world.bosses[0]!;
    const [hero] = world.heroes;
    Object.assign(hero!, { x: 380, y: 380 });
    for (let t = 0; t < 45 + 45 * 3; t++) {
      hero!.health = 100;
      run(world, 1);
    }
    const go = (spot: number): void => {
      Object.assign(hero!, plateAt(world.room, spot), { health: 100 });
      run(world, 73);
    };
    go(hall!.order[0]!);
    expect(hall!.done).toBe(1);
    expect(hall!.plates.find((p) => p.spot === hall!.order[0])!.look).toBe(PlateLook.Done);
    go(hall!.order[2]!);
    expect([hall!.done, hall!.clock < 5]).toEqual([0, true]);
  });

  for (let puzzle = 1; puzzle <= PUZZLES; puzzle++) {
    it.each([6, 10])(`can be beaten with puzzle ${puzzle} by %i`, { timeout: 60000 }, (players) => {
      const won = [1, 2, 3].map((seed) => {
        const world = finalWorld(players, puzzle, seed);
        const ticks = fight(world, 60 * 60 * 15);
        console.info(
          `puzzle ${puzzle}, ${players}: ${world.result} after ${Math.round(ticks / 60)} s,` +
            ` round ${hallOf(world)?.round}, ${world.enemies.length} fiends`,
        );
        return world.result === RunResult.Won;
      });
      expect(won).toEqual([true, true, true]);
    });

    // Alone it is really hard, but it can be done (owner, 2026-12-31).
    it(`can be beaten with puzzle ${puzzle} by 1, now and then`, { timeout: 60000 }, () => {
      const won = Array.from({ length: 10 }, (_, i) => i + 1).some((seed) => {
        const world = finalWorld(1, puzzle, seed);
        fight(world, 60 * 60 * 15);
        return world.result === RunResult.Won;
      });
      expect(won).toBe(true);
    });

    it(`can be beaten with puzzle ${puzzle} by one with two healers`, { timeout: 60000 }, () => {
      // As in the app and on the phone page, where nobody else plays.
      const classes = [HeroClass.Warrior, HeroClass.Cleric, HeroClass.Ranger];
      const won = classes.map((heroClass, i) => {
        const world = withHealers(finalWorld(3, puzzle, i + 1), heroClass);
        fight(world, 60 * 60 * 15);
        return world.result === RunResult.Won;
      });
      expect(won).toEqual([true, true, true]);
    });
  }
});
