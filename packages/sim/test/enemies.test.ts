import { Button, HeroClass, MAX_PLAYERS, type HeroClassValue } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  CASTING_HALL,
  ELITE_HEALTH,
  ELITE_PACK_POWER,
  ELITE_PARTY_POWER,
  ELITE_POWER,
  FINAL_FLOOR,
  FLOOR_DAMAGE,
  MORE_CLERICS,
  MORE_CLERICS_BELOW,
  NO_CLERIC_BOSS,
  NO_CLERIC_POWER,
  PACK_POWER,
  PACK_SIGHT,
  EnemyState,
  HEAVY_PACK,
  SWARM_PACK,
  TAUNT_TICKS,
  addEnemy,
  addHero,
  createWorld,
  dummyEnemy,
  generateFloor,
  hashWorld,
  clericShare,
  packSees,
  parseRoom,
  partyPower,
  step,
  type Enemy,
  type HeroInput,
  type World,
  ARENA,
  type Room,
} from "../src/index";

const still: HeroInput = { stickX: 0, stickY: 0, buttons: 0, aimX: 1, aimY: 0 };

function setup(heroes: Array<[number, number]> = [[300, 270]]) {
  const world = createWorld(5, ARENA, "normal");
  const list = heroes.map(([x, y], slot) => {
    addHero(world, slot);
    return Object.assign(world.heroes[slot]!, { x, y, health: 100 });
  });
  /** An enemy that is already done spawning. */
  const enemy = (type: 1 | 2 | 3, x: number, y: number): Enemy =>
    Object.assign(addEnemy(world, type, x, y)!, { state: EnemyState.Walk, stateTicks: 0 });
  return { world, heroes: list, hero: list[0]!, enemy };
}

function run(world: World, ticks: number, input: HeroInput = still): void {
  for (let t = 0; t < ticks; t++) {
    step(world, new Map(world.heroes.map((_, slot) => [slot, input])));
  }
}

describe("Mudling", () => {
  it("swipes 36 ticks after the windup starts, then every 96", () => {
    const { world, hero, enemy } = setup();
    const mud = enemy(1, 330, 270);
    run(world, 1);
    expect(mud.state).toBe(EnemyState.Windup);
    run(world, 35);
    expect(hero.health).toBe(100);
    run(world, 1);
    expect(hero.health).toBe(91);
    run(world, 95);
    expect(hero.health).toBe(91);
    run(world, 1);
    expect(hero.health).toBe(82);
  });

  it("misses a hero who walked away or dodged", () => {
    const away = { ...still, stickX: -1 };
    const walker = setup();
    walker.enemy(1, 330, 270);
    run(walker.world, 1);
    run(walker.world, 36, away);
    expect(walker.hero.health).toBe(100);

    const dodger = setup();
    dodger.enemy(1, 330, 270);
    run(dodger.world, 1);
    run(dodger.world, 28);
    run(dodger.world, 8, { ...away, buttons: Button.Dodge });
    expect(dodger.hero.health).toBe(100);
  });

  it("is stopped by Back Off during the windup", () => {
    const { world, hero, enemy } = setup();
    const mud = enemy(1, 330, 270);
    run(world, 1);
    run(world, 1, { ...still, buttons: Button.Skill2 });
    expect(mud.state).toBe(EnemyState.Recover);
    run(world, 40);
    expect(hero.health).toBe(100);
  });
});

describe("Puffcap", () => {
  it("bursts where its target stood, on everybody there", () => {
    const { world, heroes, enemy } = setup([
      [300, 270],
      [300, 300],
      [300, 370],
    ]);
    enemy(2, 500, 270);
    enemy(2, 500, 280);
    run(world, 1);
    const at = world.shots.filter((s) => s.targetSlot === 0);
    expect(at).toHaveLength(1);
    world.shots = at;
    // Out of reach, but near enough to keep the heroes from resting.
    world.enemies = [dummyEnemy(9, 600, 270)];
    run(world, 59);
    expect(heroes.map((h) => h.health)).toEqual([100, 100, 100]);
    run(world, 1);
    expect(heroes.map((h) => h.health)).toEqual([90, 90, 100]);
  });
});

describe("Boulderback", () => {
  it("charges 240 in a straight line and hits each hero in it once", () => {
    const { world, heroes, enemy } = setup([
      [300, 270],
      [260, 280],
      [260, 320],
    ]);
    const boulder = enemy(3, 450, 270);
    boulder.targetSlot = 0;
    run(world, 1);
    expect(boulder.state).toBe(EnemyState.Windup);
    run(world, 54 + 40);
    expect(boulder.state).toBe(EnemyState.Recover);
    expect(450 - boulder.x).toBeCloseTo(240, 0);
    expect(heroes.map((h) => h.health)).toEqual([84, 84, 100]);
  });
});

describe("crowds", () => {
  it("lets at most three attack one hero", () => {
    const { world, enemy } = setup();
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      enemy(1, 300 + Math.cos(angle) * 30, 270 + Math.sin(angle) * 30);
    }
    let most = 0;
    for (let t = 0; t < 300; t++) {
      run(world, 1);
      most = Math.max(most, world.enemies.filter((e) => e.state === EnemyState.Windup).length);
    }
    expect(most).toBe(3);
  });

  it("spreads a pile without moving heroes, and ignores a hero who is down", () => {
    const { world, hero, enemy } = setup([[800, 270]]);
    for (let i = 0; i < 30; i++) enemy(1, 480, 270);
    hero.health = 0;
    run(world, 120);
    const gaps = world.enemies.flatMap((a, i) =>
      world.enemies.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
    );
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(20);
    expect([hero.x, hero.y, hero.health]).toEqual([800, 270, 0]);
    expect(world.enemies.every((e) => e.state === EnemyState.Walk && e.targetSlot === -1)).toBe(
      true,
    );
  });

  it("removes the dead after 18 ticks and no longer hits them", () => {
    const { world, enemy } = setup();
    const mud = enemy(1, 340, 270);
    mud.health = 1;
    run(world, 1, { ...still, buttons: Button.Attack });
    expect(mud.state).toBe(EnemyState.Dying);
    run(world, 17);
    expect(world.enemies).toHaveLength(1);
    run(world, 1);
    expect(world.enemies).toHaveLength(0);
  });
});

describe("Taunt", () => {
  const shout = { ...still, buttons: Button.Skill3 };
  const taunt = (world: World): void => step(world, new Map([[0, shout]]));

  it("draws every kind of enemy in range for four seconds, past a nearer hero", () => {
    const { world, heroes, enemy } = setup([
      [300, 270],
      [440, 270],
    ]);
    const near = ([1, 2, 3] as const).map((type, i) => enemy(type, 420, 230 + i * 40));
    const far = enemy(1, 560, 270);
    run(world, 1);
    expect(near.map((e) => e.targetSlot)).toEqual([1, 1, 1]);
    // Out of the way of attacks already begun.
    for (const e of near) Object.assign(e, { state: EnemyState.Walk, stateTicks: 0 });
    taunt(world);
    expect(near.map((e) => e.targetSlot)).toEqual([0, 0, 0]);
    expect(far.targetSlot).toBe(1);
    for (let t = 1; t < TAUNT_TICKS; t++) {
      for (const hero of heroes) hero.health = 100;
      step(world, new Map());
      expect(near.every((e) => e.targetSlot === 0)).toBe(true);
    }
    heroes[0]!.x = 20;
    for (const e of near) Object.assign(e, { x: 450, state: EnemyState.Walk, stateTicks: 0 });
    run(world, 31);
    expect(near.map((e) => e.targetSlot)).toEqual([1, 1, 1]);
  });

  it("ends when the taunter goes down, and the newest shout wins", () => {
    const { world, heroes, enemy } = setup([
      [300, 270],
      [500, 270],
    ]);
    const mud = enemy(1, 400, 200);
    taunt(world);
    step(world, new Map([[1, shout]]));
    expect(mud.targetSlot).toBe(1);
    heroes[1]!.health = 0;
    step(world, new Map());
    expect([mud.targetSlot, mud.tauntTicks]).toEqual([0, 0]);
  });

  it("does not let more than three attack the taunter at once", () => {
    const { world, enemy } = setup();
    for (let i = 0; i < 10; i++) enemy(1, 300 + Math.cos(i) * 40, 270 + Math.sin(i) * 40);
    taunt(world);
    let most = 0;
    for (let t = 0; t < 200; t++) {
      run(world, 1);
      most = Math.max(most, world.enemies.filter((e) => e.state === EnemyState.Windup).length);
    }
    expect(most).toBe(3);
  });
});

/** The open arena with a swarm spot and a heavy spot, both in reach of its middle. */
const PACKS: Room = {
  ...ARENA,
  packs: [
    { x: 160, y: 110, kind: "swarm" },
    { x: 800, y: 430, kind: "heavy" },
  ],
};

describe("packs", () => {
  it("sizes and toughens packs by the living heroes near them", () => {
    for (let n = 1; n <= MAX_PLAYERS; n++) {
      const { world } = setup(Array.from({ length: n }, () => [480, 270]));
      world.room = PACKS;
      world.spawnPacks = true;
      run(world, 1);
      const count = (type: number): number => world.enemies.filter((e) => e.type === type).length;
      expect([count(1), count(2), count(3)]).toEqual([
        SWARM_PACK[n - 1]![0] + HEAVY_PACK[n - 1]![0],
        SWARM_PACK[n - 1]![1],
        HEAVY_PACK[n - 1]![1],
      ]);
      expect(world.enemies[0]!.maxHealth).toBe(Math.round((36 * (100 + 10 * (n - 1))) / 100));
    }
  });

  it("puts one elite of its kind, the tougher the larger the party, at the head of an elite pack", () => {
    for (const [kind, elite] of [
      ["swarm", 1],
      ["swarm", 2],
      ["heavy", 3],
    ] as const) {
      for (const n of [1, 4, 10]) {
        const { world } = setup(Array.from({ length: n }, () => [480, 270]));
        const spot = { x: 480, y: 270, kind };
        world.spawnPacks = true;
        world.room = { ...ARENA, packs: [{ ...spot, elite }] };
        run(world, 1);
        const [table, other] = kind === "swarm" ? [SWARM_PACK, 2] : [HEAVY_PACK, 3];
        const count = (type: number): number => world.enemies.filter((e) => e.type === type).length;
        expect([count(1), count(other)]).toEqual([...table[n - 1]!]);
        const leaders = world.enemies.filter((e) => e.elite);
        expect(leaders.map((e) => e.type)).toEqual([elite]);
        const regular = addEnemy(world, elite, 480, 270, 100 + 10 * (n - 1))!;
        expect(leaders[0]!.maxHealth).toBe(ELITE_HEALTH[n - 1]! * regular.maxHealth);
        expect(leaders[0]!.health).toBe(leaders[0]!.maxHealth);
      }
    }
  });

  /** One pack around the heroes, on a floor, with these classes. */
  function pack(classes: HeroClassValue[], level: number, elite?: 1 | 2 | 3): World {
    const { world } = setup(classes.map(() => [480, 270]));
    classes.forEach((heroClass, slot) => Object.assign(world.heroes[slot]!, { heroClass }));
    world.spawnPacks = true;
    const spot = { x: 480, y: 270, kind: "swarm" as const };
    world.room = { ...ARENA, level, packs: [{ ...spot, ...(elite ? { elite } : {}) }] };
    run(world, 1);
    return world;
  }
  const { Warrior, Cleric, Ranger } = HeroClass;

  it("hit harder with an elite at their head, and the elite hardest", () => {
    for (const level of [1, 2, 5, 9]) {
      const party = [Warrior, Cleric, Ranger, Warrior, Cleric, Ranger];
      const plain = pack(party, level).enemies.map((e) => e.power);
      const usual = Math.round((PACK_POWER[5]! * FLOOR_DAMAGE[level - 1]!) / 100);
      expect(new Set(plain)).toEqual(new Set([usual]));
      const { enemies } = pack(party, level, 1);
      const share = (percent: number): number => Math.round((usual * percent) / 100);
      expect(enemies.filter((e) => e.elite).map((e) => e.power)).toEqual([
        share(ELITE_POWER[level - 1]!),
      ]);
      expect(new Set(enemies.filter((e) => !e.elite).map((e) => e.power))).toEqual(
        new Set([share(ELITE_PACK_POWER[level - 1]!)]),
      );
    }
    // Large parties meet a harder one yet.
    const crowd = Array.from({ length: 8 }, (_, i) => [Warrior, Cleric, Ranger][i % 3]!);
    const [leader] = pack(crowd, 5, 1).enemies;
    const usual = (PACK_POWER[7]! * FLOOR_DAMAGE[4]!) / 100;
    const share = (ELITE_POWER[4]! * ELITE_PARTY_POWER[7]!) / 10000;
    expect(leader).toMatchObject({ elite: true });
    expect(Math.abs(leader!.power - usual * share)).toBeLessThan(3);
    expect(ELITE_PARTY_POWER[7]).toBeGreaterThan(100);
    // The first floor is for learning.
    expect(ELITE_PACK_POWER[0]).toBe(100);
    expect(ELITE_POWER[1]).toBeGreaterThan(ELITE_POWER[0]!);
  });

  it("follow no more than the usual party on the first floor, with ten heroes too", () => {
    const ten = Array.from({ length: 10 }, (_, i) => [Warrior, Cleric, Ranger][i % 3]!);
    const powers = pack(ten, 1, 1).enemies.map((e) => e.power);
    expect(new Set(powers)).toEqual(
      new Set([Math.round((PACK_POWER[9]! * FLOOR_DAMAGE[0]!) / 100)]),
    );
    expect(ELITE_PARTY_POWER[9]).toBeGreaterThan(100);
  });

  it("go easier on a party the fewer Clerics it has, whoever is down or away", () => {
    const power = (classes: HeroClassValue[]): number => pack(classes, 3).enemies[0]!.power;
    const healed = power([Warrior, Ranger, Cleric]);
    expect(power([Warrior, Ranger, Ranger])).toBe(
      Math.round((PACK_POWER[2]! * NO_CLERIC_POWER[2]! * FLOOR_DAMAGE[2]!) / 10000),
    );
    expect(power([Warrior, Ranger, Ranger])).toBeLessThan(healed);
    // Alone nobody has one to miss, and the pack is made for that.
    expect(power([Warrior])).toBe(power([Cleric]));
    const world = pack([Warrior, Ranger, Cleric], 3);
    Object.assign(world.heroes[2]!, { health: 0, away: true });
    expect(partyPower(world, 3)).toBe(healed);
  });

  /** `clericShare` with the Clerics last, and the last heroes the computer's own. */
  const share = (heroes: number, clerics: number, helpers = 0, table = NO_CLERIC_POWER): number => {
    const classes = Array.from({ length: heroes }, (_, i) =>
      i < heroes - clerics ? Warrior : Cleric,
    );
    const world = pack(classes, 3);
    for (const hero of world.heroes) if (hero) hero.helper = hero.slot >= heroes - helpers;
    return clericShare(world, table);
  };

  it("do their full damage from one Cleric for every three heroes, and less with every one missing", () => {
    expect([0, 1, 2].map((n) => share(6, n))).toEqual([38, 88, 100]);
    expect([0, 1, 2, 3].map((n) => share(10, n))).toEqual([40, 83, 93, 100]);
    expect([share(2, 1), share(4, 1), share(1, 0), share(1, 1)]).toEqual([100, 100, 100, 100]);
  });

  it("do more for more Clerics only to one person with heroes of the computer", () => {
    for (const table of [NO_CLERIC_POWER, NO_CLERIC_BOSS]) {
      for (let heroes = 1; heroes <= MAX_PLAYERS; heroes++) {
        const wanted = Math.max(Math.round(heroes / 3), 1);
        for (let clerics = wanted; clerics <= heroes; clerics++) {
          for (let helpers = 0; helpers < heroes - 1; helpers++) {
            expect(share(heroes, clerics, helpers, table)).toBe(100);
          }
        }
      }
    }
    // One player with one healer or two; from twice as many as needed on it stays.
    expect([share(2, 1, 1), share(3, 1, 2), share(3, 2, 2), share(3, 3, 2)]).toEqual([
      100, 100, 210, 210,
    ]);
    expect([share(6, 3, 5), share(10, 4, 9)]).toEqual([155, 137]);
    // Too few Clerics count as they do for a team.
    for (const n of [0, 1]) expect(share(6, n, 5)).toBe(share(6, n));
  });

  it("do more below the King by the class of the one person, there only, and never to a team", () => {
    for (const heroClass of Object.values(HeroClass)) {
      for (let level = 1; level <= CASTING_HALL; level++) {
        const world = pack([heroClass, Cleric, Cleric], level);
        const shares = (): number[] => [clericShare(world), clericShare(world, NO_CLERIC_BOSS)];
        const team = shares();
        expect(team).toEqual([100, 100]);
        for (const slot of [1, 2]) world.heroes[slot]!.helper = true;
        const row = level === CASTING_HALL ? 1 : level > FINAL_FLOOR ? 0 : undefined;
        const more =
          row === undefined
            ? MORE_CLERICS
            : [MORE_CLERICS_BELOW[row]![heroClass]!, MORE_CLERICS_BELOW[row]![heroClass]!];
        expect(shares()).toEqual(more.map((n) => 100 + n));
        // With a single healer it is as it is above, and no more for one who is a Cleric too.
        world.heroes.splice(2, 1);
        const plain = MORE_CLERICS.map((n) => 100 + n);
        expect(shares()).toEqual(heroClass === Cleric ? plain : [100, 100]);
      }
    }
  });

  it("do as much below the King as above with any helpers but two healers", () => {
    for (const level of [11, 12, CASTING_HALL]) {
      const shares = (classes: HeroClassValue[]): number[] => {
        const world = pack(classes, level);
        for (const hero of world.heroes) if (hero) hero.helper = hero.slot > 0;
        return [clericShare(world), clericShare(world, NO_CLERIC_BOSS)];
      };
      const plain = MORE_CLERICS.map((n) => 100 + n);
      expect(shares([Warrior, Cleric, Cleric, Cleric])).toEqual(plain);
      expect(shares([Warrior, Cleric, Cleric, Cleric, Cleric])).toEqual(plain);
      expect(shares([Cleric, Cleric, Warrior])).toEqual(plain);
    }
  });

  it("do no more to a team while bots stand in for all but one of it", () => {
    const world = pack([Warrior, Cleric, Cleric], 3);
    for (const slot of [1, 2]) Object.assign(world.heroes[slot]!, { away: true, bot: true });
    expect(clericShare(world)).toBe(100);
  });

  it("spare a party without Clerics more at a boss, and one with all of them not at all", () => {
    const shares = (clerics: number): number[] => {
      const classes = Array.from({ length: 6 }, (_, i) => (i < clerics ? Cleric : Warrior));
      const world = pack(classes, 3);
      return [clericShare(world), clericShare(world, NO_CLERIC_BOSS)];
    };
    expect([0, 1, 2].map(shares)).toEqual([
      [38, 25],
      [88, 86],
      [100, 100],
    ]);
  });

  it("stays under 4 ms a tick with 100 enemies and 10 heroes, and is deterministic", () => {
    const play = (): { hash: number; mean: number } => {
      const { world, enemy } = setup(
        Array.from({ length: MAX_PLAYERS }, (_, i) => [200 + i * 60, 270]),
      );
      for (let i = 0; i < 100; i++)
        enemy(((i % 3) + 1) as 1 | 2 | 3, 100 + i * 7, 100 + (i % 9) * 40);
      const start = performance.now();
      run(world, 600, { stickX: 0, stickY: 0, buttons: Button.Attack });
      return { hash: hashWorld(world), mean: (performance.now() - start) / 600 };
    };
    const first = play();
    expect(first.mean).toBeLessThan(4);
    expect(play().hash).toBe(first.hash);
  });
});

describe("separate packs", () => {
  it("each follow the heroes near them", () => {
    // Nine heroes by the left edge, one far right: only some are near each anchor.
    const { world } = setup([
      ...Array.from({ length: 9 }, (): [number, number] => [20, 270]),
      [900, 270],
    ]);
    world.room = {
      ...ARENA,
      width: 1400,
      packs: [
        { x: 160, y: 270, kind: "swarm" },
        { x: 640, y: 270, kind: "swarm" },
      ],
    };
    world.spawnPacks = true;
    run(world, 1);
    const health = new Set(world.enemies.filter((e) => e.type === 1).map((e) => e.maxHealth));
    expect(health.size).toBe(2);
  });
});

describe("a pack wakes on sight", () => {
  // A chamber with a door in its right wall, and the pack on the far side of it.
  const ROOM = parseRoom([
    "######################",
    "#.........#..........#",
    "#.........#..........#",
    "#.H..........S.......#",
    "#.........#..........#",
    "#.........#..........#",
    "#.........#..........#",
    "######################",
  ]);
  const at = (column: number, row: number) => ({ x: (column + 0.5) * 40, y: (row + 0.5) * 40 });
  const crypt = (column: number, row: number): World => {
    const world = createWorld(5, structuredClone(ROOM), "normal");
    addHero(world, 0);
    Object.assign(world.heroes[0]!, at(column, row), { health: 100 });
    world.spawnPacks = true;
    return world;
  };

  it("through a doorway, before anybody has come in", () => {
    const world = crypt(3, 3);
    run(world, 6);
    expect(world.packsSpawned).toEqual([true]);
    expect(world.enemies.length).toBeGreaterThan(0);
  });

  it("but not through a wall, however near", () => {
    const world = crypt(9, 6);
    run(world, 60);
    expect(world.packsSpawned).toEqual([false]);
    Object.assign(world.heroes[0]!, at(9, 3));
    run(world, 6);
    expect(world.packsSpawned).toEqual([true]);
  });

  it("nor through a shut door, nor from further off than a lamp shines", () => {
    const shut = structuredClone(ROOM);
    shut.solid[3 * shut.columns + 10] = true;
    const spot = shut.packs[0]!;
    expect(packSees(shut, spot, at(8, 3))).toBe(false);
    expect(packSees(ROOM, spot, at(8, 3))).toBe(true);
    const open = { ...ARENA, width: 2000 };
    const far = PACK_SIGHT[0]!;
    expect(packSees(open, { x: 100, y: 270 }, { x: 100 + far, y: 270 })).toBe(true);
    expect(packSees(open, { x: 100, y: 270 }, { x: 101 + far, y: 270 })).toBe(false);
  });

  it("and comes out of its room for a hero who has stepped aside", () => {
    const world = crypt(3, 3);
    run(world, 6);
    Object.assign(world.heroes[0]!, at(2, 6), { invulnTicks: 1e6 });
    for (let t = 0; t < 1200; t++) {
      Object.assign(world.heroes[0]!, at(2, 6), { health: 100 });
      run(world, 1);
    }
    const out = world.enemies.filter((e) => e.x < 10 * 40).length;
    expect(out).toBe(world.enemies.length);
  });

  it("the same way every time", () => {
    const play = (): number => {
      const world = crypt(3, 3);
      run(world, 900, { ...still, buttons: Button.Attack });
      return hashWorld(world);
    };
    expect(play()).toBe(play());
  });
});

describe("fiends on their way around a wall", () => {
  /** Whoever of them has not come near these heroes, who stand still and cannot fall. */
  const stragglers = (world: World, seconds: number): number => {
    const party = world.heroes.filter((h) => h !== undefined);
    const spots = party.map(({ x, y }) => ({ x, y }));
    for (let t = 0; t < seconds * 60; t++) {
      party.forEach((h, i) => Object.assign(h, spots[i], { health: 100 }));
      step(world, new Map());
    }
    const [at] = spots;
    return world.enemies.filter((e) => Math.hypot(e.x - at!.x, e.y - at!.y) > 330).length;
  };

  it("do not hold each other up where they want through the same cell (#99)", () => {
    // A pack that used to stop half way down the passage, on floor 4.
    const world = createWorld(1, generateFloor(104, 4));
    world.spawnPacks = true;
    world.packsSpawned = world.packsSpawned.map((_, i) => i !== 32);
    for (let slot = 0; slot < 6; slot++) {
      addHero(world, slot);
      Object.assign(world.heroes[slot]!, { x: world.room.packs[32]!.x, y: 560 });
    }
    run(world, 6);
    expect(world.enemies.length).toBeGreaterThan(10);
    for (const hero of world.heroes) if (hero) Object.assign(hero, { x: 300, y: 620 });
    expect(stragglers(world, 45)).toBe(0);
  });

  it("and two big ones both get through a door", () => {
    const world = createWorld(
      5,
      parseRoom([
        "##############",
        "#.....#......#",
        "#.....#......#",
        "#............#",
        "#.....#......#",
        "#.....#......#",
        "#.....#......#",
        "#.....#......#",
        "#.....#.....H#",
        "##############",
      ]),
      "normal",
    );
    addHero(world, 0);
    // One above and one below the door, each as far from it as the other.
    for (const y of [80, 200]) {
      const big = addEnemy(world, 3, 220, y)!;
      Object.assign(big, { state: EnemyState.Walk, stateTicks: 0 });
    }
    for (let t = 0; t < 600; t++) {
      Object.assign(world.heroes[0]!, { health: 100, x: 500, y: 340 });
      step(world, new Map());
    }
    expect(world.enemies.every((e) => e.x > 280)).toBe(true);
  });
});
