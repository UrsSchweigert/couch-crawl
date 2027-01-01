/** The Battlemage and the Rogue (docs/specs/new-classes.md, acceptance criteria 1 to 10 and 13). */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  ARENA,
  Action,
  Boon,
  CLASSES,
  DANCE_TICKS,
  EnemyState,
  EnemyType,
  HeroWays,
  MARK_TICKS,
  MOONRISE_TICKS,
  Missile,
  PILLAR_TICKS,
  QUICK_TICKS,
  RESOURCE_MAX,
  Shrine,
  TRIP_PAUSE_TICKS,
  TRIP_TICKS,
  addEnemy,
  addHero,
  createWorld,
  damageHero,
  dummyEnemy,
  generateFloor,
  hashWorld,
  moveHero,
  paceOf,
  parseRoom,
  readKeptHero,
  runningOf,
  standIn,
  step,
  type Enemy,
  type Hero,
  type HeroInput,
  type Movable,
  type World,
} from "../src/index";

const { Warrior, Cleric, Ranger, Battlemage, Rogue } = HeroClass;
const { Attack, Skill1, Skill2, Skill3, Skill4, Skill5 } = Button;
/** Balance: one of her cuts and his Pillar. What follows from them is what these tests are about. */
const CUT = CLASSES[Rogue].attack.damage;
const PILLAR = CLASSES[Battlemage].skills[0].damage;
const KEYS = [Skill1, Skill2, Skill3, Skill4, Skill5];

const press = (buttons = 0, more: Partial<HeroInput> = {}): HeroInput => ({
  ...{ stickX: 0, stickY: 0, buttons, aimX: 1, aimY: 0 },
  ...more,
});
/** The first at 200, 200 and looking to the right, the others well above. */
function party(...classes: HeroClassValue[]) {
  const world = createWorld(1, ARENA, "normal");
  const heroes = classes.map((c, slot) => {
    addHero(world, slot, c);
    const at = { x: 200, y: slot === 0 ? 200 : 40, resource: 100, invulnTicks: 0 };
    return Object.assign(world.heroes[slot]!, at);
  });
  return { world, heroes, own: heroes[0]! };
}
function run(world: World, input: HeroInput, ticks = 1): void {
  for (let t = 0; t < ticks; t++) step(world, new Map([[0, input]]));
}
const foe = (world: World, x: number, y = 200, health = 1000): Enemy => {
  const enemy = dummyEnemy(world.enemies.length + 500, x, y, health);
  world.enemies.push(enemy);
  return enemy;
};
const lost = (enemy: Enemy): number => enemy.maxHealth - enemy.health;
/** Left of a hero's own numbers: nothing else may have changed them. */
const fresh = (hero: Hero): Hero =>
  Object.assign(hero, { resource: 100, resourceTicks: 0, skillCooldown: [0, 0, 0, 0, 0] });

describe("the table of both classes", () => {
  const withTarget = [Skill1, Skill3, Skill4, Skill5];
  it.each([
    [Battlemage, Skill1],
    [Battlemage, Skill2],
    [Battlemage, Skill3],
    [Battlemage, Skill4],
    [Battlemage, Skill5],
    [Rogue, Skill1],
    [Rogue, Skill2],
    [Rogue, Skill4],
    [Rogue, Skill5],
  ])("class %i, key %i: cost, cooldown and one cast for a held key", (heroClass, key) => {
    const { world, own } = party(heroClass);
    foe(world, 240);
    const index = KEYS.indexOf(key);
    const { cost, cooldown, action } = CLASSES[heroClass].skills[index]!;
    run(world, press(key));
    expect(own.action).toBe(action);
    expect(own.skillCooldown[index]).toBe(cooldown);
    expect(own.resource).toBe(RESOURCE_MAX - cost);
    const { resource } = own;
    fresh(own).resource = resource;
    run(world, press(key), 130);
    expect(own.skillCooldown[index]).toBe(0);
  });

  it("spends nothing with nobody ahead", () => {
    for (const [heroClass, keys] of [
      [Battlemage, withTarget],
      [Rogue, [Skill1, Skill2, Skill5]],
    ] as const) {
      for (const key of keys) {
        const { world, own } = party(heroClass);
        run(world, press(key));
        expect([own.resource, own.action, ...own.skillCooldown]).toEqual([100, 0, 0, 0, 0, 0, 0]);
      }
    }
  });

  it("has as much health and speed, and its resource comes back as quickly, as written", () => {
    const { world, heroes } = party(Battlemage, Rogue);
    expect(heroes.map((h) => [h.health, h.speed])).toEqual([
      [95, 90],
      [140, 120],
    ]);
    for (const hero of heroes) Object.assign(hero, { resource: 0, resourceTicks: 0 });
    run(world, press(), 90);
    expect(heroes.map((h) => h.resource)).toEqual([10, 18]);
  });
});

describe("the Battlemage", () => {
  it("hurts the first with an Orb by 12 and whoever is within 40 of it by 6", () => {
    const { world } = party(Battlemage);
    const all = [foe(world, 300), foe(world, 335), foe(world, 300, 160), foe(world, 345)];
    run(world, press(Attack));
    expect(world.bolts[0]).toMatchObject({ kind: Missile.Orb, damage: 12, burst: 40 });
    run(world, press(), 30);
    expect(all.map(lost)).toEqual([12, 6, 6, 0]);
    expect(world.bolts).toEqual([]);
  });

  it("bursts through no wall", () => {
    const room = parseRoom(["#########", "#H......#", "####.####", "#.......#", "#########"]);
    const world = createWorld(1, room, "normal");
    addHero(world, 0, Battlemage);
    Object.assign(world.heroes[0]!, { x: 60, y: 60 });
    const near = foe(world, 140, 66);
    const hidden = foe(world, 140, 100);
    hidden.y = near.y + 38;
    run(world, press(Attack));
    run(world, press(), 30);
    expect([lost(near), lost(hidden)]).toEqual([12, 0]);
  });

  it("lets a Pillar strike once, on who is still there", () => {
    const { world, own } = party(Battlemage);
    const [alone, first, second] = [foe(world, 280, 120), foe(world, 420), foe(world, 440)];
    run(world, press(Skill1));
    expect(world.zones).toMatchObject([{ kind: Missile.Pillar, x: 420, y: 200, radius: 80 }]);
    // Wherever he falls, it comes down.
    own.health = 0;
    second.x = 420 + 81;
    run(world, press(), PILLAR_TICKS - 2);
    expect([first, second, alone].map(lost)).toEqual([0, 0, 0]);
    run(world, press());
    expect([first, second, alone].map(lost)).toEqual([PILLAR, 0, 0]);
    run(world, press(), 60);
    expect([lost(first), world.zones.length]).toEqual([PILLAR, 0]);
  });

  it("lets a Moonrise strike after 60 ticks within 140", () => {
    const { world } = party(Battlemage);
    const all = [foe(world, 400), foe(world, 400, 335), foe(world, 400, 55)];
    run(world, press(Skill5));
    run(world, press(), MOONRISE_TICKS - 2);
    expect(all.map(lost)).toEqual([0, 0, 0]);
    run(world, press());
    expect(all.map(lost).filter((each) => each === 140)).toHaveLength(2);
  });

  it("pushes everybody around him away with a Tide and interrupts them, but no boss", () => {
    const { world } = party(Battlemage);
    const behind = foe(world, 120);
    const mudling = addEnemy(world, EnemyType.Mudling, 240, 200)!;
    Object.assign(mudling, { state: EnemyState.Windup, stateTicks: 30, health: 100 });
    run(world, press(Skill2));
    expect(lost(behind)).toBe(10);
    expect(behind.x).toBeCloseTo(120 - 96, 0);
    expect(mudling.state).toBe(EnemyState.Recover);
    expect(mudling.health).toBe(90);
  });

  it("sends a Beam through everybody in the lane and no further to the side", () => {
    const { world } = party(Battlemage);
    const reach = 20 + foe(world, 250).radius;
    const beside = foe(world, 300, 200 + reach - 1);
    const outside = foe(world, 350, 200 + reach + 1);
    const far = foe(world, 510);
    run(world, press(Skill3));
    expect(world.enemies.map(lost)).toEqual([30, 30, 0, 30]);
    expect([beside, outside, far].map(lost)).toEqual([30, 0, 30]);
  });

  it("sends no Beam through a wall", () => {
    const room = parseRoom(["#########", "#H..#...#", "#########"]);
    const world = createWorld(1, room, "normal");
    addHero(world, 0, Battlemage);
    const own = Object.assign(world.heroes[0]!, { x: 60, y: 60, resource: 100 });
    const hidden = foe(world, 240, 60);
    run(world, press(Skill3));
    expect([lost(hidden), own.resource]).toEqual([0, 100]);
  });

  it("marks the nearest, and everybody hurts it 15% more for 360 ticks", () => {
    for (const heroClass of [Warrior, Cleric, Ranger, Battlemage, Rogue]) {
      const { world, heroes } = party(Battlemage, heroClass);
      const other = Object.assign(heroes[1]!, { x: 200, y: 200 });
      const near = foe(world, 240);
      const next = foe(world, 400);
      run(world, press(Skill4));
      expect([near.markPercent, next.markPercent]).toEqual([15, 0]);
      const hit = (): number => {
        near.health = near.maxHealth;
        Object.assign(other, { attackCooldown: 0, actionTicks: 0 });
        step(world, new Map([[1, press(Attack)]]));
        for (let t = 0; t < 20; t++) step(world, new Map([[1, press()]]));
        return lost(near);
      };
      const { damage } = CLASSES[heroClass].attack;
      expect(hit()).toBe(Math.round(damage * 1.15));
      run(world, press(), MARK_TICKS);
      expect([near.markTicks, near.markPercent]).toEqual([0, 0]);
      expect(hit()).toBe(damage);
    }
  });

  it("does not add one Mark to another, and the stronger counts", () => {
    const { world, heroes } = party(Battlemage, Battlemage);
    heroes[1]!.y = 200;
    heroes[1]!.boons[Boon.LongMark] = 2;
    const enemy = foe(world, 240);
    step(world, new Map([[1, press(Skill4)]]));
    expect([enemy.markPercent, enemy.markTicks]).toEqual([21, MARK_TICKS + 120 - 1]);
    run(world, press(), 200);
    run(world, press(Skill4));
    expect([enemy.markPercent, enemy.markTicks]).toEqual([21, MARK_TICKS - 1]);
  });

  it("has boons and a knack of his own", () => {
    const { world, own } = party(Battlemage);
    own.boons[Boon.HeavyOrb] = 2;
    own.boons[Boon.WideMoon] = 3;
    Object.assign(own, { shrine: Shrine.Knack, shrineTicks: 1000 });
    const [near, aside] = [foe(world, 300), foe(world, 300, 275)];
    run(world, press(Attack));
    run(world, press(), 30);
    expect([lost(near), lost(aside)]).toEqual([18, 9]);
    run(world, press(Skill1));
    expect(world.zones[0]!.radius).toBe(110);
  });
});

describe("the Rogue", () => {
  it("cuts the nearest two of three", () => {
    const { world } = party(Rogue);
    const all = [foe(world, 245), foe(world, 230), foe(world, 238, 190)];
    run(world, press(Attack));
    expect(all.map(lost)).toEqual([0, CUT, CUT]);
  });

  it("does more to whoever is after somebody else, and no other class does", () => {
    for (const [heroClass, whose, damage] of [
      [Rogue, 1, Math.round(CUT * 1.2)],
      [Rogue, 0, CUT],
      [Rogue, -1, CUT],
      [Warrior, 1, CLASSES[Warrior].attack.damage],
    ] as const) {
      const { world } = party(heroClass, Warrior);
      const enemy = foe(world, 240);
      enemy.targetSlot = whose;
      run(world, press(Attack));
      expect(lost(enemy)).toBe(damage);
    }
  });

  it("leaps at the nearest ahead and stands where she stood", () => {
    const { world, own } = party(Rogue);
    const [near, next] = [foe(world, 300), foe(world, 320)];
    const before = [own.x, own.y];
    run(world, press(Skill1));
    run(world, press(), 30);
    expect([lost(near), lost(next)]).toEqual([30, 0]);
    expect([own.x, own.y]).toEqual(before);
  });

  it("trips who winds up, for 90 ticks, and not again for a while", () => {
    const { world, own } = party(Rogue);
    const enemy = addEnemy(world, EnemyType.Mudling, 240, 200)!;
    Object.assign(enemy, { health: 10_000, maxHealth: 10_000 });
    Object.assign(enemy, { state: EnemyState.Windup, stateTicks: 20 });
    const trips = (): boolean => {
      Object.assign(fresh(own), { actionTicks: 0, health: 95 });
      enemy.x = 240;
      enemy.y = 200;
      const before = enemy.tripPause;
      run(world, press(Skill2));
      run(world, press());
      return enemy.tripPause > before;
    };
    expect(trips()).toBe(true);
    expect(enemy.state).toBe(EnemyState.Recover);
    run(world, press(), TRIP_TICKS - 4);
    expect([enemy.state, own.health]).toEqual([EnemyState.Recover, 95]);
    run(world, press(), 5);
    expect(enemy.state).not.toBe(EnemyState.Recover);
    expect(trips()).toBe(false);
    run(world, press(), TRIP_PAUSE_TICKS);
    expect(trips()).toBe(true);
  });

  it("trips no boss", () => {
    const { world } = party(Rogue);
    const boss = foe(world, 240);
    Object.assign(boss, { type: EnemyType.Morel, tripPause: 0 });
    const { state } = boss;
    // Only the blow: what a boss does by itself is no business of this test.
    world.bosses = [];
    run(world, press(Skill2));
    expect(boss.tripPause).toBe(0);
    expect(boss.state).toBe(state);
  });

  it("is unseen in the Soot for 240 ticks, and doubles one blow after it", () => {
    const { world, own } = party(Rogue);
    const enemy = foe(world, 240);
    run(world, press(Skill3));
    expect([own.stealthTicks, own.resource]).toEqual([240, 80]);
    run(world, press(), 239);
    expect([own.stealthTicks, own.skillCooldown[2]]).toEqual([1, 0]);
    run(world, press());
    expect([own.stealthTicks, own.skillCooldown[2], own.ambushTicks]).toEqual([
      0,
      CLASSES[Rogue].stealth!.cooldown,
      60,
    ]);
    run(world, press(Attack));
    expect(lost(enemy)).toBe(2 * CUT);
    run(world, press(), 30);
    run(world, press(Attack));
    expect(lost(enemy)).toBe(3 * CUT);
  });

  it("leaves the Soot with a new press, which is doubled; not after 60 ticks", () => {
    const { world, own } = party(Rogue);
    const enemy = foe(world, 300);
    run(world, press(Skill3));
    run(world, press(), 20);
    run(world, press(Skill1));
    expect([own.stealthTicks, lost(enemy)]).toEqual([0, 60]);
    Object.assign(fresh(own), { ambushTicks: 1 });
    run(world, press(), 30);
    run(world, press(Skill1));
    expect(lost(enemy)).toBe(90);
  });

  it("leaves the Ranger's Stealth as it is", () => {
    const { world, own } = party(Ranger);
    run(world, press(Skill3));
    expect(own.stealthTicks).toBe(1800);
    run(world, press(), 20);
    run(world, press(Attack));
    expect([own.stealthTicks, own.skillCooldown[2], own.ambushTicks]).toEqual([0, 7200, 0]);
  });

  it("cuts every 18 ticks with Quick Hands", () => {
    const { world, own } = party(Rogue);
    const enemy = foe(world, 240);
    run(world, press(Skill4));
    expect(runningOf(own)[0]).toBe(QUICK_TICKS);
    run(world, press(), 12);
    run(world, press(Attack), 18 * 5);
    expect(lost(enemy)).toBe(CUT * 5);
    run(world, press(), QUICK_TICKS);
    run(world, press(Attack), 90);
    expect(lost(enemy)).toBe(CUT * 8);
  });

  it("is everywhere at once: eight blows, and nothing hurts her", () => {
    const { world, own } = party(Rogue);
    const enemy = foe(world, 300);
    run(world, press(Skill5));
    expect([own.action, runningOf(own)[1]]).toEqual([Action.Everywhere, DANCE_TICKS]);
    for (let t = 1; t < DANCE_TICKS; t++) {
      // She can walk, and start nothing else.
      run(world, press(Skill1 | Attack));
      damageHero(own, 50);
      expect(own.action).toBe(Action.Everywhere);
    }
    expect([lost(enemy), own.health]).toEqual([200, 140]);
    run(world, press(), 2);
    damageHero(own, 50);
    expect(own.health).toBe(90);
  });

  it("shares the eight blows among eight", () => {
    const { world } = party(Rogue);
    const all = Array.from({ length: 8 }, (_, i) => foe(world, 220 + i * 15, 200 + (i % 3) * 20));
    run(world, press(Skill5));
    run(world, press(), 100);
    expect(all.map(lost)).toEqual(Array(8).fill(25));
  });

  it("stops all that when she falls", () => {
    const { world, own } = party(Rogue, Warrior);
    const enemy = foe(world, 300);
    run(world, press(Skill5));
    Object.assign(own, { health: 0, quickTicks: 100, ambushTicks: 50 });
    run(world, press(), 50);
    expect([own.quickTicks, own.danceTicks, own.ambushTicks, own.actionTicks]).toEqual([
      0, 0, 0, 0,
    ]);
    expect(lost(enemy)).toBe(25);
  });

  it("has boons and a knack of her own", () => {
    const { world, own } = party(Rogue, Warrior);
    own.boons[Boon.LongLunge] = 1;
    own.boons[Boon.LongStumble] = 2;
    own.boons[Boon.SoftSpot] = 3;
    const far = foe(world, 360);
    run(world, press(Skill1));
    expect(lost(far)).toBe(36);
    far.health = 0;
    const all = [0, 1, 2, 3, 4, 5].map((i) => foe(world, 232 + i * 2, 190 + i * 4));
    Object.assign(own, { shrine: Shrine.Knack, shrineTicks: 1000, actionTicks: 0 });
    for (const each of all) each.targetSlot = 1;
    run(world, press(Attack));
    // Her blind side with three picks: 20 and 3 times 6 percent.
    const cut = Math.round(CUT * 1.38);
    expect(all.map(lost).sort((a, b) => a - b)).toEqual([0, cut, cut, cut, cut, cut]);
    Object.assign(own, { actionTicks: 0 });
    run(world, press(Skill2));
    expect(all[0]!.tripPause).toBe(TRIP_TICKS + 40 + TRIP_PAUSE_TICKS - 1);
  });
});

describe("both together with everything else", () => {
  it("predict a Rogue's way as the server walks it, in the Soot too", () => {
    const { world, own } = party(Rogue);
    const ghost: Movable = { ...own };
    for (let t = 0; t < 300; t++) {
      const input = press(t === 40 ? Skill3 : 0, {
        stickX: Math.cos(t / 30),
        stickY: Math.sin(t / 30),
      });
      if (t === 40) ghost.stealthTicks = 0;
      moveHero(ghost, input, world.room);
      run(world, input);
      if (t === 40) ghost.stealthTicks = own.stealthTicks;
      expect(Math.hypot(ghost.x - own.x, ghost.y - own.y)).toBeLessThan(3);
    }
    expect(paceOf(own)).toBe(120);
  });

  it("goes the same way with the same seed and inputs", () => {
    const play = (): number => {
      const world = createWorld(5, generateFloor(5, 4), "normal");
      world.spawnPacks = true;
      for (let slot = 0; slot < 5; slot++) addHero(world, slot, slot as HeroClassValue);
      const ways = new HeroWays();
      for (let t = 0; t < 900; t++) {
        const all = world.heroes.flatMap((h) => (h ? [[h.slot, standIn(world, h, ways)]] : []));
        step(world, new Map(all as [number, HeroInput][]));
      }
      return hashWorld(world);
    };
    expect(play()).toBe(play());
  });

  it("gives a hero kept before they came none of their boons", () => {
    const { own } = party(Ranger);
    const { heroClass, gear, stats, potions, shrine, shrineTicks } = own;
    const boons = Array.from({ length: 13 }, (_, i) => i % 2);
    const kept = readKeptHero(
      JSON.parse(JSON.stringify({ heroClass, boons, gear, stats, potions, shrine, shrineTicks })),
    );
    expect(kept?.boons).toEqual([...boons, 0, 0, 0, 0, 0, 0]);
    expect(readKeptHero({ ...kept, boons: boons.slice(1) })).toBeUndefined();
    expect(readKeptHero({ ...kept, heroClass: Rogue })?.heroClass).toBe(Rogue);
  });

  it("steps ten heroes of five classes and 100 fiends in time", () => {
    const world = createWorld(3, generateFloor(3, 1), "normal");
    for (let slot = 0; slot < 10; slot++) {
      addHero(world, slot, (slot % 5) as HeroClassValue);
      Object.assign(world.heroes[slot]!, { health: 1e6, resource: 100 });
    }
    const { x, y } = world.heroes[0]!;
    for (let i = 0; i < 100; i++) {
      const enemy = addEnemy(
        world,
        EnemyType.Mudling,
        x + ((i % 10) - 5) * 12,
        y + (Math.floor(i / 10) - 5) * 12,
      )!;
      Object.assign(enemy, { health: 1e6, maxHealth: 1e6 });
    }
    const ways = new HeroWays();
    const times: number[] = [];
    for (let t = 0; t < 300; t++) {
      const all = world.heroes.flatMap((h) => (h ? [[h.slot, standIn(world, h, ways)]] : []));
      const inputs = new Map(all as [number, HeroInput][]);
      const from = performance.now();
      step(world, inputs);
      // The first ones run before the code is compiled.
      if (t >= 100) times.push(performance.now() - from);
    }
    // The middle one: what else the machine does in between makes single steps slow, not most of them.
    expect(times.sort((a, b) => a - b)[times.length / 2]).toBeLessThan(4);
  });
});
