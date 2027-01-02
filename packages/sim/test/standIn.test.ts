/** The bot that stands in for a player who is away: what it does, and what it leaves alone. */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  Ailment,
  CASTING_HALL,
  CAMP_TICKS,
  DEPART_TICKS,
  EnemyState,
  FINAL_FLOOR,
  HeroWays,
  LAST_FLOOR,
  MEND_HEAL,
  Missile,
  Puzzle,
  STAIR_TICKS,
  hallOf,
  Ware,
  addEnemy,
  addHero,
  createWorld,
  generateFloor,
  hashWorld,
  maxHealth,
  pickBoon,
  plateAt,
  propose,
  shopState,
  standIn,
  startCamp,
  step,
  type HeroInput,
  type World,
} from "../src/index";
import { bossWorld, finalWorld, withHealers } from "./bossBots";

const { Warrior, Cleric, Ranger } = HeroClass;

/** Slot 0 has a player who stands still; bots play the rest. */
function party(world: World, bots: HeroClassValue[]): World {
  addHero(world, 0, Warrior);
  for (const heroClass of bots) {
    const hero = world.heroes[addHero(world, undefined, heroClass)]!;
    hero.away = hero.bot = true;
  }
  return world;
}

/** Plays on, and returns every button the bots have pressed. */
function play(world: World, ticks: number, player: Partial<HeroInput> = {}): number {
  const ways = new HeroWays();
  let pressed = 0;
  for (let t = 0; t < ticks; t++) {
    const inputs = new Map<number, HeroInput>();
    for (const hero of world.heroes) {
      if (!hero) continue;
      const input = hero.bot
        ? standIn(world, hero, ways)
        : { stickX: 0, stickY: 0, buttons: 0, ...player };
      if (hero.bot) pressed |= input.buttons;
      inputs.set(hero.slot, input);
    }
    step(world, inputs);
  }
  return pressed;
}

const apart = (world: World, a: number, b: number): number =>
  Math.hypot(world.heroes[a]!.x - world.heroes[b]!.x, world.heroes[a]!.y - world.heroes[b]!.y);

describe("the bot that stands in", () => {
  it("finds its way to the party round walls and through doors", () => {
    const world = party(createWorld(3, generateFloor(4, 1)), [Cleric]);
    const { x, y } = world.room.exit!;
    Object.assign(world.heroes[0]!, { x, y });
    expect(apart(world, 0, 1)).toBeGreaterThan(400);
    const pressed = play(world, 90 * 60);
    expect(apart(world, 0, 1)).toBeLessThan(70);
    // Not even at the stairs.
    expect(pressed & Button.Use).toBe(0);
    expect(world.room.level).toBe(1);
  });

  it.each([Warrior, Cleric, Ranger])("fights, and class %i earns no award by it", (heroClass) => {
    const world = party(createWorld(1), [heroClass]);
    const stats = { ...world.heroes[1]!.stats, kills: 7 };
    world.heroes[1]!.stats = { ...stats };
    world.heroes[0]!.invulnTicks = 1e6;
    const { x, y } = world.heroes[0]!;
    for (const side of [-1, 1]) addEnemy(world, 1, x + side * 150, y - 60, 100);
    play(world, 30 * 60);
    expect(world.enemies).toHaveLength(0);
    expect(world.fallen).toBe(2);
    expect(world.heroes[1]!.stats).toEqual(stats);
    expect(world.heroes[1]!.stealthTicks).toBe(0);
  });

  it("helps up who has fallen, player or bot", () => {
    const world = party(createWorld(1), [Warrior, Ranger]);
    Object.assign(world.heroes[0]!, { x: 100, y: 100, health: 0 });
    Object.assign(world.heroes[1]!, { x: 700, y: 400 });
    Object.assign(world.heroes[2]!, { x: 600, y: 400, health: 0 });
    play(world, 40 * 60);
    expect(world.heroes.slice(0, 3).every((h) => h!.health > 0)).toBe(true);
    expect(world.revives).toBe(2);
    expect(world.heroes[1]!.stats.revives).toBe(0);
  });

  it("heals the others", () => {
    const world = party(createWorld(1), [Cleric]);
    world.heroes[0]!.health = 60;
    play(world, 20);
    expect(world.heroes[0]!.health).toBe(60 + MEND_HEAL);
    play(world, 360);
    expect(world.heroes[0]!.health).toBeGreaterThan(120);
  });

  it("walks out of red circles, also of several at once, and not into one", () => {
    const world = party(createWorld(1), [Cleric]);
    const hero = world.heroes[1]!;
    Object.assign(world.heroes[0]!, { x: 700, y: 270 });
    Object.assign(hero, { x: 300, y: 270 });
    const circle = { targetSlot: 1, power: 100, damage: 30 };
    world.shots.push(
      { id: 901, x: 310, y: 270, fuse: 60, radius: 40, ...circle },
      { id: 902, x: 250, y: 270, fuse: 60, radius: 40, ...circle },
      { id: 903, x: 450, y: 270, fuse: 200, radius: 60, ...circle },
    );
    play(world, 210);
    expect(hero.health).toBe(maxHealth(hero));
    play(world, 400);
    expect(apart(world, 0, 1)).toBeLessThan(70);
  });

  it("strikes out of the Stealth that its player has left", () => {
    const world = party(createWorld(1), [Ranger]);
    Object.assign(world.heroes[1]!, { stealthTicks: 1000, strikesHeld: Button.Attack });
    const { x, y } = world.heroes[1]!;
    addEnemy(world, 1, x + 120, y, 100);
    play(world, 10);
    expect(world.heroes[1]!.stealthTicks).toBe(0);
  });

  it("does the same in the same world", () => {
    const run = (): number => {
      const world = party(createWorld(9, generateFloor(10, 1)), [Warrior, Cleric, Ranger]);
      world.spawnPacks = true;
      const { x, y } = world.room.packs[0]!;
      Object.assign(world.heroes[0]!, { x, y });
      play(world, 1200);
      return hashWorld(world);
    };
    expect(run()).toBe(run());
  });
});

describe("what waits for the player", () => {
  const camp = (gold = 0): World => {
    const world = party(createWorld(3, generateFloor(5, 2)), [Cleric]);
    world.gold = gold;
    world.heroes[1]!.expected = true;
    startCamp(world);
    return world;
  };

  it("keeps their boon cards for as long as the camp may last", () => {
    const world = camp();
    pickBoon(world, 0, 0);
    play(world, CAMP_TICKS - 2);
    expect(world.campTicks).toBeGreaterThan(0);
    expect(world.heroes[1]).toMatchObject({ picked: -1 });
    const [, second] = world.heroes[1]!.offer;
    pickBoon(world, 1, 1);
    play(world, 1);
    expect(world.campTicks).toBe(0);
    expect(world.heroes[1]!.boons[second!]).toBe(1);
  });

  it("takes the first card at the very end, as for everybody", () => {
    const world = camp();
    pickBoon(world, 0, 0);
    const [first] = world.heroes[1]!.offer;
    play(world, CAMP_TICKS);
    expect(world.campTicks).toBe(0);
    expect(world.heroes[1]!.boons[first!]).toBe(1);
  });

  it.each([true, false])("does not wait for the disconnected, with a bot: %s", (bot) => {
    const world = camp();
    Object.assign(world.heroes[1]!, { bot, expected: false });
    pickBoon(world, 0, 0);
    play(world, 1);
    expect(world.campTicks).toBe(0);
  });

  it("neither votes at the merchant's nor holds the others up there", () => {
    const world = camp(500);
    expect(shopState(world).needed).toBe(1);
    play(world, 60);
    expect(world.gold).toBe(500);
    expect(world.proposals).toEqual([]);
    propose(world, 0, Ware.Wick, -1);
    expect(world.wick).toBe(true);
    pickBoon(world, 0, 0);
    pickBoon(world, 1, 0);
    world.heroes[0]!.shopped = true;
    play(world, 1);
    expect(world.campTicks).toBe(0);
  });
});

describe("with a bot at the stairs of floor 9", () => {
  const ninth = (bots: HeroClassValue[]): World => {
    const world = party(createWorld(5, generateFloor(5 + LAST_FLOOR, LAST_FLOOR)), bots);
    world.spawnPacks = true;
    world.packsSpawned.fill(true);
    world.bossesBeaten = 3;
    return world;
  };
  /** Until the Hog is there, and then beaten. */
  const open = (world: World): void => {
    play(world, 2);
    for (const enemy of world.enemies) {
      Object.assign(enemy, { state: EnemyState.Walk, immune: false, health: 0 });
    }
    play(world, 3);
    world.enemies = [];
    play(world, 1);
    expect(world.exitOpen).toBe(true);
  };

  it("never begins the countdown, is not waited for, and comes along", () => {
    const world = ninth([Cleric]);
    open(world);
    const { x, y } = world.room.exit!;
    Object.assign(world.heroes[1]!, { x, y });
    play(world, 300);
    expect(world.departTicks).toBe(0);
    // The one player there is takes the stairs: nobody else has to come.
    Object.assign(world.heroes[0]!, { x, y });
    Object.assign(world.heroes[1]!, { x: world.room.up!.x, y: world.room.up!.y });
    play(world, 1, { buttons: Button.Use });
    expect(world.clearedTicks).toBe(STAIR_TICKS);
    play(world, STAIR_TICKS + 1);
    expect(world.room.level).toBe(FINAL_FLOOR);
    expect(world.heroes[1]!.health).toBe(maxHealth(world.heroes[1]!));
  });

  it("leaves the countdown to the players who are still on their way", () => {
    const world = ninth([Cleric]);
    addHero(world, 2, Ranger);
    open(world);
    const { x, y } = world.room.exit!;
    Object.assign(world.heroes[0]!, { x, y });
    Object.assign(world.heroes[1]!, { x, y });
    play(world, 1, { buttons: Button.Use });
    expect(world.departTicks).toBe(DEPART_TICKS);
  });

  it("does not hold up the fight for the page of a player who is away", () => {
    const world = party(createWorld(5, generateFloor(5 + FINAL_FLOOR, FINAL_FLOOR)), [Cleric]);
    world.loadTicks = 1000;
    world.heroes[1]!.loading = true;
    play(world, 1);
    expect(world.loadTicks).toBe(0);
  });
});

describe("a bot in the last hall", () => {
  it("does not spoil the order of the plates by standing on one", () => {
    const world = finalWorld(2, Puzzle.Echo);
    const bot = world.heroes[1]!;
    const { arena } = world.room;
    Object.assign(world.heroes[0]!, { x: arena!.x, y: arena!.y + 60 });
    Object.assign(bot, { away: true, bot: true });
    // Nobody is hurt; the puzzle is what counts.
    const stand = (ticks: number, spot: () => number): void => {
      for (let t = 0; t < ticks; t++) {
        for (const hero of world.heroes) if (hero) hero.invulnTicks = 5;
        if (hallOf(world)?.round) Object.assign(bot, plateAt(world.room, spot()));
        step(world, new Map());
      }
    };
    stand(400, () => world.bosses[0]!.hall!.order[2]!);
    const hall = world.bosses[0]!.hall!;
    expect(hall.round).toBe(1);
    hall.done = 1;
    stand(300, () => hall.order[2]!);
    expect(hall.done).toBe(1);
    bot.bot = bot.away = false;
    stand(300, () => hall.order[2]!);
    expect(hall.done).toBe(0);
  });
});

describe("bots where all four bosses fight at once", () => {
  /** The hall with nobody in it but a player who stands still, and two healers with them. */
  const hall = (level: number = CASTING_HALL): World => {
    const world = party(createWorld(1, generateFloor(7, level)), [Cleric, Cleric]);
    for (const hero of world.heroes) if (hero) Object.assign(hero, { x: 480, y: 600 });
    return world;
  };
  const patch = (world: World, x: number, y: number, ticks = 1000): void =>
    void world.zones.push({
      ...{ id: 900 + world.zones.length, kind: Missile.Patch, x, y, ticks, total: ticks },
      ...{ radius: 50, might: 0, owner: -1 },
    });
  const gaps = (world: World): number[] => [
    apart(world, 0, 1),
    apart(world, 0, 2),
    apart(world, 1, 2),
  ];

  it("keep so far apart that no circle hits two, and close enough to heal", () => {
    const world = hall();
    play(world, 180);
    expect(Math.min(...gaps(world))).toBeGreaterThan(105);
    expect(Math.max(...gaps(world))).toBeLessThan(320);
    // And rest there.
    const before = world.heroes.map((h) => h && [h.x, h.y]);
    play(world, 60);
    expect(world.heroes.map((h) => h && [h.x, h.y])).toEqual(before);
    world.heroes[0]!.health = 60;
    play(world, 30);
    expect(world.heroes[0]!.health).toBeGreaterThan(60);
  });

  it("stay together everywhere else, and as they were on a patch", () => {
    const world = hall(FINAL_FLOOR);
    patch(world, 480, 600);
    play(world, 120);
    expect(gaps(world)).toEqual([0, 0, 0]);
  });

  it("leave a patch, and come back to nobody who stands in one", () => {
    const world = hall();
    patch(world, 480, 600);
    play(world, 120);
    for (let t = 0; t < 300; t++) {
      play(world, 1);
      for (const slot of [1, 2]) {
        const { x, y } = world.heroes[slot]!;
        expect(Math.hypot(x - 480, y - 600)).toBeGreaterThan(50);
      }
    }
  });

  /** One has fallen at (480, 800), the healers are some way off, and New Dawn is not ready. */
  const fallenHall = (far: number): World => {
    const world = hall();
    Object.assign(world.heroes[0]!, { x: 480, y: 800, health: 0 });
    Object.assign(world.heroes[1]!, { x: 480, y: 800 - far });
    Object.assign(world.heroes[2]!, { x: 460 - far, y: 800 });
    for (const slot of [1, 2]) world.heroes[slot]!.skillCooldown[4] = 5400;
    return world;
  };
  /** Ticks until somebody helps, and how often a healer turned back on the way. */
  const untilHelp = (world: World, until: () => boolean): [ticks: number, turns: number] => {
    let turns = 0;
    const last = [1, 2].map(() => [0, 0]);
    for (let t = 1; t <= 400; t++) {
      const before = [1, 2].map((slot) => ({ ...world.heroes[slot]! }));
      play(world, 1);
      [1, 2].forEach((slot, i) => {
        const { x, y } = world.heroes[slot]!;
        const way = [x - before[i]!.x, y - before[i]!.y];
        if (way[0]! * last[i]![0]! + way[1]! * last[i]![1]! < 0) turns++;
        last[i] = way;
      });
      if (until()) return [t, turns];
    }
    return [Infinity, turns];
  };

  it("walk into a patch for whoever lies in it or right beside it", () => {
    for (const off of [0, 25, 50, 90]) {
      for (const [dx, dy] of [
        [off, 0],
        [0, -off],
        [-off, 0],
      ] as const) {
        const world = fallenHall(130);
        patch(world, 480 + dx, 800 + dy, 240);
        const [ticks, turns] = untilHelp(world, () => world.heroes[0]!.reviveTicks > 0);
        expect(ticks).toBeLessThan(100);
        expect(turns).toBeLessThan(3);
      }
    }
  });

  it("go around a patch that only lies on the way to whoever has fallen", () => {
    const world = fallenHall(240);
    patch(world, 480, 690);
    let slowed = 0;
    const [ticks] = untilHelp(world, () => {
      slowed = Math.max(slowed, world.heroes[1]!.slowTicks);
      return apart(world, 0, 1) < 30;
    });
    expect(ticks).toBeLessThan(220);
    expect(slowed).toBe(0);
  });

  it("go around a patch on the side where no wall is", () => {
    const world = fallenHall(240);
    const [down, near, far] = world.heroes;
    Object.assign(down!, { x: 34, y: 400 });
    Object.assign(near!, { x: 34, y: 640 });
    Object.assign(far!, { x: 800, y: 800 });
    patch(world, 64, 520);
    const [ticks] = untilHelp(world, () => down!.reviveTicks > 0);
    expect(ticks).toBeLessThan(300);
  });

  it("walk through a patch to a friend with an ailment, and to the Supper bell", () => {
    const world = fallenHall(130);
    Object.assign(world.heroes[0]!, { health: 100, ailment: Ailment.Snuffed, ailmentTicks: 900 });
    // Their Mend would do it from afar.
    for (const slot of [1, 2]) world.heroes[slot]!.skillCooldown.fill(5400);
    patch(world, 480, 800, 240);
    expect(untilHelp(world, () => apart(world, 0, 1) < 30)[0]).toBeLessThan(150);

    const rung = fallenHall(130);
    const { x, y } = Object.assign(rung.heroes[0]!, { health: 100 });
    patch(rung, x, y, 240);
    rung.shots.push({
      ...{ id: 901, x, y, fuse: 240, targetSlot: 0, power: 0, radius: 60, bell: true },
    });
    const gathered = (): boolean => Math.max(apart(rung, 0, 1), apart(rung, 0, 2)) < 40;
    expect(untilHelp(rung, gathered)[0]).toBeLessThan(150);
  });

  it("still gather under the Supper bell", () => {
    const world = hall();
    play(world, 180);
    const { x, y } = world.heroes[0]!;
    world.shots.push({
      ...{ id: 901, x, y, fuse: 180, targetSlot: 0, power: 0, radius: 60, bell: true },
    });
    play(world, 120);
    expect(Math.max(apart(world, 0, 1), apart(world, 0, 2))).toBeLessThan(60);
  });

  it("do so through whole fights, as the app's healers", () => {
    let [ticks, close, slowed] = [0, 0, 0];
    for (let seed = 1; seed <= 4; seed++) {
      const world = withHealers(bossWorld(CASTING_HALL, 3, seed), Warrior);
      for (let t = 0; t < 3600; t++) {
        for (const hero of world.heroes) if (hero) hero.invulnTicks = 2;
        play(world, 1, t % 2 ? { buttons: Button.Attack, stickY: -1 } : {});
        if (t < 180 || world.shots.some((s) => s.bell)) continue;
        ticks++;
        if (apart(world, 1, 2) < 100) close++;
        if (world.heroes[1]!.slowTicks > 0) slowed++;
      }
    }
    expect(close / ticks).toBeLessThan(0.1);
    expect(slowed / ticks).toBeLessThan(0.02);
  }, 60_000);
});
