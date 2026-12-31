import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  ARENA,
  Action,
  CIRCLE_RADIUS,
  CIRCLE_TICKS,
  CLASSES,
  EnemyState,
  Missile,
  RESOURCE_MAX,
  SNARE_RADIUS,
  STEALTH_COOLDOWN,
  STEALTH_TICKS,
  TrapPhase,
  addEnemy,
  SHIELD_KEEPS,
  addHero,
  chooseClass,
  damageHero,
  createWorld,
  dummyEnemy,
  generateFloor,
  hashWorld,
  moveHero,
  parseRoom,
  removeHero,
  setClass,
  step,
  type Hero,
  type HeroInput,
  type Room,
  type World,
} from "../src/index";

const { Warrior, Cleric, Ranger } = HeroClass;
const press = (buttons = 0, more: Partial<HeroInput> = {}): HeroInput => ({
  stickX: 0,
  stickY: 0,
  buttons,
  aimX: 1,
  aimY: 0,
  ...more,
});

/** Heroes 100 apart in a column at x = 200, whose health does not come back quickly. */
function party(...classes: HeroClassValue[]) {
  const world = createWorld(1, ARENA, "normal");
  const heroes = classes.map((c, slot) => {
    addHero(world, slot, c);
    return Object.assign(world.heroes[slot]!, { x: 200, y: 100 + slot * 100 });
  });
  return { world, heroes, own: heroes[0]! };
}
function run(world: World, input: HeroInput, ticks = 1): void {
  for (let t = 0; t < ticks; t++) step(world, new Map([[0, input]]));
}
const foe = (world: World, x: number, y: number, health = 1000) => {
  const enemy = dummyEnemy(world.enemies.length + 500, x, y, health);
  world.enemies.push(enemy);
  return enemy;
};

describe("bolts and arrows", () => {
  it("fly, and hurt the first enemy they meet", () => {
    for (const heroClass of [Cleric, Ranger]) {
      const { world, own } = party(heroClass);
      const near = foe(world, 320, 100);
      const behind = foe(world, 380, 100);
      run(world, press(Button.Attack));
      expect(world.bolts).toHaveLength(1);
      expect(near.health).toBe(1000);
      run(world, press(), 20);
      expect(near.health).toBe(1000 - CLASSES[heroClass].attack.damage);
      expect([behind.health, world.bolts.length]).toEqual([1000, 0]);
      expect(own.attackCooldown).toBeGreaterThan(0);
    }
  });

  it("end at their range and at walls", () => {
    const open = party(Ranger).world;
    const far = foe(open, 200 + CLASSES[Ranger].attack.range + 40, 100);
    run(open, press(Button.Attack));
    run(open, press(), 60);
    expect([far.health, open.bolts.length]).toEqual([1000, 0]);

    const room = parseRoom(["#########", "#H..#...#", "#########"]);
    const world = createWorld(1, room, "normal");
    addHero(world, 0, Ranger);
    Object.assign(world.heroes[0]!, { x: 60, y: 60 });
    const hidden = foe(world, 240, 60);
    run(world, press(Button.Attack));
    run(world, press(), 30);
    expect([hidden.health, world.bolts.length]).toEqual([1000, 0]);
  });

  it("go to an enemy behind while backing off with the keys, but rather ahead", () => {
    const { world, own } = party(Ranger);
    foe(world, 100, 100);
    const keys: HeroInput = { stickX: 1, stickY: 0, buttons: 0 };
    run(world, keys);
    expect(own.aimX).toBeCloseTo(-1);
    foe(world, 400, 100);
    run(world, keys);
    expect(own.aimX).toBeCloseTo(1);
  });
});

describe("the Cleric", () => {
  it("mends whoever is pointed at, else whoever has lost the largest share", () => {
    const { world, heroes } = party(Cleric, Warrior, Ranger);
    const [own, tank, ranger] = heroes as [Hero, Hero, Hero];
    tank.health = 90;
    ranger.health = 40;
    run(world, press(Button.Skill1));
    expect([tank.health, ranger.health]).toEqual([90, 75]);
    expect(own.resource).toBe(RESOURCE_MAX - 20);
    // Until there is nothing more to come of it.
    run(world, press(), 360);
    [tank.health, ranger.health] = [90, 20];
    run(world, press(Button.Skill1, { target: 1 }));
    expect([tank.health, ranger.health]).toEqual([125, 20]);
  });

  it("goes on mending for six seconds, 5 health a second", () => {
    const { world, heroes } = party(Cleric, Warrior);
    const [own, tank] = heroes as [Hero, Hero];
    tank.health = 50;
    run(world, press(Button.Skill1));
    expect([tank.health, own.stats.healing]).toEqual([85, 35]);
    run(world, press(), 58);
    expect(tank.health).toBe(85);
    run(world, press());
    expect([tank.health, own.stats.healing]).toEqual([90, 40]);
    run(world, press(), 300);
    expect([tank.health, tank.mendTicks, own.stats.healing]).toEqual([115, 0, 65]);
    run(world, press(), 120);
    expect(tank.health).toBe(115);
  });

  it("starts that anew with the next Mend instead of adding to it", () => {
    const { world, heroes } = party(Cleric, Warrior);
    const tank = heroes[1]!;
    tank.health = 10;
    run(world, press(Button.Skill1));
    run(world, press(), 119);
    expect(tank.health).toBe(10 + 35 + 10);
    run(world, press(Button.Skill1));
    run(world, press(), 420);
    expect(tank.health).toBe(10 + 35 + 10 + 35 + 30);
  });

  it("gives a stronger Cleric's Mend in whole points, and all of it", () => {
    const { world, heroes } = party(Cleric, Warrior);
    const [own, tank] = heroes as [Hero, Hero];
    // Sharp by one: 8 percent more.
    own.boons[1] = 1;
    tank.health = 10;
    run(world, press(Button.Skill1));
    expect([tank.health, tank.mendTotal]).toEqual([48, 32]);
    run(world, press(), 180);
    expect(tank.health).toBe(48 + 16);
    run(world, press(), 180);
    expect(tank.health).toBe(48 + 32);
  });

  it("stops mending whoever falls, and goes on after the Cleric has left", () => {
    const { world, heroes } = party(Cleric, Warrior, Warrior);
    const [, tank, other] = heroes as [Hero, Hero, Hero];
    tank.health = 30;
    run(world, press(Button.Skill1));
    run(world, press(), 60);
    removeHero(world, 0);
    // Whoever gets the slot next has not healed anybody.
    addHero(world, 0, Cleric);
    run(world, press(), 60);
    expect([tank.health, world.heroes[0]!.stats.healing]).toEqual([75, 0]);
    Object.assign(tank, { health: 0 });
    Object.assign(other, { x: 900 });
    run(world, press());
    expect(tank.mendTicks).toBe(0);
    tank.health = 10;
    run(world, press(), 120);
    expect(tank.health).toBe(10);
  });

  it("has a shield: Mana takes three tenths of a hit, but leaves enough for one Mend", () => {
    const { own, heroes } = party(Cleric, Warrior);
    own.health = 80;
    damageHero(own, 20);
    expect([own.health, own.resource, own.stats.damageTaken]).toEqual([66, 94, 14]);
    // Too small for a whole point.
    damageHero(own, 3);
    expect([own.health, own.resource]).toEqual([63, 94]);
    own.resource = SHIELD_KEEPS + 2;
    damageHero(own, 20);
    expect([own.health, own.resource]).toEqual([45, SHIELD_KEEPS]);
    own.resource = 5;
    damageHero(own, 20);
    expect([own.health, own.resource]).toEqual([25, 5]);
    damageHero(heroes[1]!, 20);
    expect([heroes[1]!.health, heroes[1]!.resource]).toEqual([160, 100]);
  });

  it("mends neither the whole, the fallen nor the far, and keeps the Mana", () => {
    const { world, heroes } = party(Cleric, Warrior, Warrior);
    heroes[1]!.health = 0;
    Object.assign(heroes[2]!, { health: 50, x: 900 });
    run(world, press(Button.Skill1 | Button.Attack));
    expect([heroes[1]!.health, heroes[2]!.health]).toEqual([0, 50]);
    expect([heroes[0]!.resource, heroes[0]!.action]).toEqual([RESOURCE_MAX, Action.Bolt]);
  });

  it("lays a circle under the hurt one that heals all inside while it lasts", () => {
    const { world, heroes } = party(Cleric, Warrior, Warrior, Warrior);
    for (const h of heroes.slice(1)) h.health = 60;
    heroes[1]!.health = 50;
    Object.assign(heroes[2]!, { y: 230 });
    // Keeps the heroes from resting.
    foe(world, 500, 200);
    run(world, press(Button.Skill2));
    expect(world.zones).toMatchObject([{ kind: Missile.Circle, x: 200, y: 200 }]);
    run(world, press(), CIRCLE_TICKS);
    expect(world.zones).toEqual([]);
    expect(heroes.slice(1).map((h) => h.health)).toEqual([122, 132, 60]);
    expect([CIRCLE_RADIUS, world.heroes[2]!.y - 200]).toEqual([130, 30]);
  });

  it("reaches 130 with the circle, and not further", () => {
    const { world, heroes } = party(Cleric, Warrior, Warrior, Warrior);
    const [, hurt, edge, out] = heroes as [Hero, Hero, Hero, Hero];
    for (const h of heroes.slice(1)) h.health = 100;
    hurt.health = 60;
    Object.assign(edge, { x: hurt.x + 129, y: hurt.y });
    Object.assign(out, { x: hurt.x + 132, y: hurt.y });
    foe(world, 500, 500);
    run(world, press(Button.Skill2));
    run(world, press(), CIRCLE_TICKS);
    expect([edge.health, out.health]).toEqual([172, 100]);
  });

  it("shoves everybody around away with the Flash", () => {
    const { world } = party(Cleric);
    const [left, right] = [foe(world, 150, 100), foe(world, 250, 100)];
    run(world, press(Button.Skill3));
    expect([left.x, right.x]).toEqual([54, 346]);
    expect([left.health, right.health]).toEqual([985, 985]);
  });
});

describe("the Ranger", () => {
  /** Fiends around the Ranger, by angle from the way they aim and by distance. */
  function volley(...at: readonly (readonly [angle: number, away: number])[]): number[] {
    const { world } = party(Ranger);
    Object.assign(world.heroes[0]!, { x: 400, y: 270 });
    const row = at.map(([a, r]) => foe(world, 400 + Math.cos(a) * r, 270 + Math.sin(a) * r));
    run(world, press(Button.Skill1, { aimX: 1, aimY: 0 }));
    expect(world.bolts).toHaveLength(5);
    run(world, press(), 25);
    return row.map((e) => (1000 - e.health) / 12);
  }

  it("sends every arrow of a Volley to another fiend in front, wherever they stand there", () => {
    expect(volley([-1, 200], [-0.6, 120], [0.1, 220], [0.5, 90], [1, 240])).toEqual([
      1, 1, 1, 1, 1,
    ]);
  });

  it("gives the spare arrows of a Volley to the nearest, at most three to one", () => {
    expect(volley([0.9, 200], [-0.9, 120])).toEqual([2, 3]);
    expect(volley([0.7, 220])).toEqual([3]);
    // Of six the furthest gets none.
    expect(volley([-1, 100], [-0.6, 110], [-0.2, 120], [0.2, 130], [0.6, 140], [1, 150])).toEqual([
      1, 1, 1, 1, 1, 0,
    ]);
  });

  it("shoots a Volley as a fan where nobody is in front, and never behind or through a wall", () => {
    expect(volley([Math.PI, 100], [1.3, 200])).toEqual([0, 0]);
    const alone = party(Ranger).world;
    run(alone, press(Button.Skill1, { aimX: 1, aimY: 0 }));
    const angles = alone.bolts.map(({ dx, dy }) => Math.atan2(dy, dx)).sort((a, b) => a - b);
    [-0.32, -0.16, 0, 0.16, 0.32].forEach((a, i) => expect(angles[i]).toBeCloseTo(a));

    const room = parseRoom(["#########", "#H..#...#", "#.......#", "#########"]);
    const world = createWorld(1, room, "normal");
    addHero(world, 0, Ranger);
    Object.assign(world.heroes[0]!, { x: 60, y: 60 });
    foe(world, 220, 60);
    run(world, press(Button.Skill1, { aimX: 1, aimY: 0 }));
    expect(world.bolts.filter(({ dy }) => Math.abs(dy) < 0.1)).toHaveLength(1);
  });

  it("slows down who is in the net, and stops a charge from starting", () => {
    const { world } = party(Ranger);
    const mud = addEnemy(world, 1, 450, 100)!;
    const rock = addEnemy(world, 3, 440, 140)!;
    for (const e of [mud, rock]) Object.assign(e, { state: EnemyState.Walk, stateTicks: 0 });
    run(world, press(Button.Skill2));
    expect(world.zones).toHaveLength(1);
    const x = mud.x;
    run(world, press(), 40);
    expect(x - mud.x).toBeLessThan(40 * 1.5 * 0.3);
    expect(rock.state).toBe(EnemyState.Walk);
    expect(Math.hypot(mud.x - world.zones[0]!.x, mud.y - world.zones[0]!.y)).toBeLessThan(
      SNARE_RADIUS,
    );
  });

  it("throws no net without anybody to catch", () => {
    const { world, own } = party(Ranger);
    run(world, press(Button.Skill2));
    expect([world.zones.length, own.resource]).toEqual([0, RESOURCE_MAX]);
  });
});

describe("Stealth", () => {
  /** A room parted by a wall with a door in the middle, of the size floors have. */
  function parted(open = false): Room {
    const room = parseRoom(["#########", "#H..#...#", "#...#...#", "#...#...#", "#########"]);
    // Cells of 20 like a floor's: the doorway is two cells high.
    const columns = room.columns * 2;
    const solid = Array.from({ length: columns * room.rows * 2 }, (_, i) => {
      const [c, r] = [i % columns, Math.floor(i / columns)];
      return c === 0 || r === 0 || c === columns - 1 || r === room.rows * 2 - 1 || c === 8;
    });
    const cells = [4 * columns + 8, 5 * columns + 8];
    const walls = solid.slice();
    for (const cell of cells) walls[cell] = false;
    for (const cell of cells) solid[cell] = !open;
    const door = { x: 170, y: 100, cells };
    return { ...room, tile: 20, columns, rows: room.rows * 2, solid, walls, doors: [door] };
  }
  function ranger(room: Room, x: number, y: number) {
    const world = createWorld(1, room, "normal");
    addHero(world, 0, Ranger);
    const hero = Object.assign(world.heroes[0]!, { x, y });
    run(world, press(Button.Skill3));
    run(world, press());
    expect(hero.stealthTicks).toBeGreaterThan(0);
    return { world, hero };
  }
  const east = press(0, { stickX: 1 });

  it("lasts 30 seconds, and its wait of 2 minutes starts when it ends", () => {
    const { world, hero } = ranger(ARENA, 200, 200);
    run(world, press(), STEALTH_TICKS - 2);
    expect([hero.stealthTicks, hero.skillCooldown[2]]).toEqual([1, 0]);
    run(world, press());
    expect([hero.stealthTicks, hero.skillCooldown[2]]).toEqual([0, STEALTH_COOLDOWN]);
    expect([STEALTH_TICKS, STEALTH_COOLDOWN]).toEqual([30 * 60, 120 * 60]);
  });

  it("ends with a new attack, not with one held since before", () => {
    const { world, hero } = ranger(ARENA, 200, 200);
    run(world, press(), 12);
    run(world, press(Button.Attack));
    expect([hero.stealthTicks, world.bolts.length]).toEqual([0, 1]);

    const other = party(Ranger);
    run(other.world, press(Button.Attack));
    run(other.world, press(Button.Attack | Button.Skill3), 30);
    expect(other.own.stealthTicks).toBeGreaterThan(0);
    run(other.world, press(Button.Attack), 60);
    expect(other.own.stealthTicks).toBeGreaterThan(0);
  });

  it("walks through a shut door and leaves it shut, but not through a wall", () => {
    const { world, hero } = ranger(parted(), 100, 100);
    run(world, east, 80);
    expect(hero.x).toBeGreaterThan(200);
    expect(world.doorsOpen).toEqual([false]);
    run(world, press(Button.Use));
    expect(world.doorsOpen).toEqual([false]);

    const blocked = ranger(parted(), 100, 60);
    run(blocked.world, east, 80);
    expect(blocked.hero.x).toBeLessThanOrEqual(148);
  });

  it("puts who stands in a shut door when it ends out on the nearer side", () => {
    for (const [x, out] of [
      [164, 148],
      [170, 192],
      [185, 192],
    ] as const) {
      const { world, hero } = ranger(parted(), 100, 100);
      hero.x = x;
      hero.stealthTicks = 1;
      run(world, press());
      expect([hero.x, hero.y]).toEqual([out, 100]);
    }
  });

  it("is moved the same by a client that knows of it", () => {
    const { world, hero } = ranger(parted(), 100, 100);
    const copy = { ...hero };
    const inputs = [...Array<HeroInput>(23).fill(east), press(Button.Attack)];
    const room = { ...world.room, solid: world.room.solid.slice() };
    for (const input of inputs) {
      run(world, input);
      moveHero(copy, input, room);
      expect([copy.x, copy.y, copy.stealthTicks]).toEqual([hero.x, hero.y, hero.stealthTicks]);
    }
  });

  it("hides from enemies: they go for others, or stand", () => {
    const { world, hero } = ranger(ARENA, 200, 200);
    const mud = Object.assign(addEnemy(world, 1, 228, 200)!, { state: EnemyState.Walk });
    run(world, press(), 200);
    expect([hero.health, mud.state, mud.targetSlot]).toEqual([100, EnemyState.Walk, -1]);
    addHero(world, 1);
    Object.assign(world.heroes[1]!, { x: 500, y: 200 });
    run(world, press(), 60);
    expect(mud.targetSlot).toBe(1);
  });

  it("breaks off an attack already begun", () => {
    const { world, own } = party(Ranger);
    Object.assign(addEnemy(world, 1, 228, 100)!, { state: EnemyState.Walk, stateTicks: 0 });
    run(world, press(), 5);
    expect(world.enemies[0]!.state).toBe(EnemyState.Windup);
    run(world, press(Button.Skill3));
    run(world, press(), 60);
    expect(own.health).toBe(100);
  });

  it("breaks off a spore and a charge aimed at the Ranger, not at others beside them", () => {
    for (const [type, x] of [
      [2, 400],
      [3, 350],
    ] as const) {
      const { world, own } = party(Ranger, Warrior);
      const other = world.heroes[1]!;
      Object.assign(other, { x: 200, y: 520 });
      const fiend = Object.assign(addEnemy(world, type, x, 100)!, { state: EnemyState.Walk });
      run(world, press(), 5);
      expect([fiend.state, fiend.targetSlot]).toEqual([EnemyState.Windup, 0]);
      run(world, press(Button.Skill3));
      Object.assign(other, { x: 200, y: 110 });
      run(world, press(), 62);
      expect(own.health).toBe(100);
      // The spore was on its way; the charge has not begun.
      expect(other.health).toBe(type === 2 ? 170 : 180);
    }
  });

  it("goes on through ticks without input while the attack key is held", () => {
    const { world, own } = party(Ranger);
    run(world, press(Button.Attack));
    run(world, press(Button.Attack | Button.Skill3), 30);
    for (let t = 0; t < 20; t++) step(world, new Map());
    run(world, press(Button.Attack), 5);
    expect(own.stealthTicks).toBeGreaterThan(0);
  });

  it("has its wait after the stairs too", () => {
    const world = createWorld(1, generateFloor(1, 0));
    world.spawnPacks = true;
    addHero(world, 0, Ranger);
    const hero = world.heroes[0]!;
    Object.assign(hero, world.room.exit!, { ready: true, stealthTicks: 900 });
    for (let t = 0; t < 91; t++) step(world, new Map());
    expect(world.room.level).toBe(1);
    expect([hero.stealthTicks, hero.skillCooldown[2]]).toEqual([0, STEALTH_COOLDOWN]);
  });

  it("wakes no pack and sets off no trap", () => {
    const room = generateFloor(8);
    const world = createWorld(8, room, "normal");
    world.spawnPacks = true;
    addHero(world, 0, Ranger);
    const hero = world.heroes[0]!;
    hero.stealthTicks = STEALTH_TICKS;
    for (const spot of [room.packs[0]!, room.traps[0]!]) {
      Object.assign(hero, { x: spot.x, y: spot.y });
      run(world, press(), 60);
    }
    expect(world.packsSpawned.some(Boolean)).toBe(false);
    expect(world.traps[0]!.phase).toBe(TrapPhase.Armed);
    hero.stealthTicks = 1;
    run(world, press(), 7);
    expect(world.traps[0]!.phase).toBe(TrapPhase.Warning);
  });
});

describe("walking", () => {
  it("is quickest for the Ranger and slowest for the Cleric, also after a change of class", () => {
    const walked = [HeroClass.Ranger, HeroClass.Warrior, HeroClass.Cleric].map((heroClass) => {
      const world = createWorld(1, ARENA);
      addHero(world, 0, HeroClass.Warrior);
      const hero = world.heroes[0]!;
      setClass(hero, heroClass);
      Object.assign(hero, { x: 200, y: 200 });
      for (let t = 0; t < 60; t++) {
        step(world, new Map([[0, { stickX: 1, stickY: 0, buttons: 0 }]]));
      }
      return Math.round((hero.x - 200) * 10) / 10;
    });
    expect(walked).toEqual([90.2, 82, 73.8]);
  });
});

describe("choosing a class", () => {
  it("works on the surface only, and brings that class's health", () => {
    const world = createWorld(1, generateFloor(1, 0));
    addHero(world, 0);
    expect(chooseClass(world, 0, Cleric)).toBe(true);
    expect(world.heroes[0]).toMatchObject({ heroClass: Cleric, health: 85 });
    const below = createWorld(1, generateFloor(1, 1));
    addHero(below, 0);
    expect(chooseClass(below, 0, Cleric)).toBe(false);
    expect(below.heroes[0]!.heroClass).toBe(Warrior);
  });
});

it("a mixed party is deterministic", () => {
  const play = (): number => {
    const world = createWorld(3, generateFloor(3));
    world.spawnPacks = true;
    for (let i = 0; i < 6; i++) addHero(world, i, (i % 3) as HeroClassValue);
    const { x, y } = world.room.packs[0]!;
    for (const hero of world.heroes) if (hero) Object.assign(hero, { x: x - 60, y });
    for (let t = 0; t < 600; t++) {
      const buttons = Button.Attack | (t % 40 === 0 ? 2 << (Math.floor(t / 40) % 3) : 0);
      step(world, new Map(world.heroes.map((_, s) => [s, { stickX: 0, stickY: 0, buttons }])));
    }
    return hashWorld(world);
  };
  expect(play()).toBe(play());
});
