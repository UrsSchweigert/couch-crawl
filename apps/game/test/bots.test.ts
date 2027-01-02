import { ALL_QUESTS, HeroClass } from "@couch-crawl/protocol";
import {
  BOSS_ALONE,
  FIRST_KEY,
  HeroWays,
  KEYS_PER_PLACE,
  QUEST_RANGE,
  addHero,
  clericShare,
  createWorld,
  generateFloor,
  isPair,
  maxHealth,
  nodeOf,
  packWorld,
  partyPower,
  questSpots,
  removeHero,
  step,
  unpackWorld,
  type Point,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { addHealers, botInputs } from "../src/bots";

describe("bots of local play", () => {
  const party = () => {
    const world = createWorld(7, generateFloor(7, 1));
    addHero(world, 0, HeroClass.Warrior);
    return { world, slots: addHealers(world, 2), ways: new HeroWays() };
  };

  it("are Clerics, and no more than there is room for", () => {
    const { world, slots } = party();
    expect(slots.map((slot) => world.heroes[slot]!.heroClass)).toEqual([
      HeroClass.Cleric,
      HeroClass.Cleric,
    ]);
    expect(addHealers(world, 99)).toHaveLength(7);
  });

  it("do not count as players, and get the fallen player up again", () => {
    const { world, slots, ways } = party();
    const player = world.heroes[0]!;
    player.health = 0;
    for (let tick = 0; tick < 60 * 20 && player.health === 0; tick++) {
      step(world, botInputs(world, slots, ways));
    }
    expect(slots.every((slot) => world.heroes[slot]!.away)).toBe(true);
    expect(player.health).toBeGreaterThan(0);
    expect(player.health).toBeLessThanOrEqual(maxHealth(player));
  });

  it("are the computer's own: with both healers fiends hit harder, also in a saved run", () => {
    const { world, slots, ways } = party();
    step(world, botInputs(world, slots, ways));
    expect(clericShare(world)).toBe(210);
    expect(clericShare(unpackWorld(JSON.parse(JSON.stringify(packWorld(world))))!)).toBe(210);
    removeHero(world, slots.pop()!);
    expect(clericShare(world)).toBe(100);
  });

  it.each([0, 2])("take nothing off a boss by coming and going, with %i healers", (healers) => {
    const world = createWorld(7, generateFloor(7, 3));
    world.spawnPacks = true;
    addHero(world, 0, HeroClass.Warrior);
    const { x, y } = world.room.arena!;
    const ways = new HeroWays();
    const slots = addHealers(world, healers);
    const play = (): number => {
      for (let tick = 0; tick < 30; tick++) {
        world.packsSpawned.fill(true);
        for (const hero of world.heroes)
          if (hero) Object.assign(hero, { x, y: y + 200, health: 90 });
        step(world, botInputs(world, slots, ways));
      }
      const { scaledFor, share } = world.bosses[0]!;
      return partyPower(world, scaledFor, share);
    };
    let least = play();
    expect(world.bosses[0]).toMatchObject({
      scaledFor: 1 + healers,
      share: healers ? 210 : BOSS_ALONE[HeroClass.Warrior]![0],
    });
    // The keys B, B, N and N.
    for (const comes of [true, true, false, false]) {
      if (comes) slots.push(addHero(world, undefined, HeroClass.Warrior));
      else removeHero(world, slots.pop()!);
      const now = play();
      expect(now).toBeGreaterThanOrEqual(least);
      least = now;
    }
    expect(world.bosses[0]!.scaledFor).toBe(3 + healers);
  });
});

describe("the quests for one player", () => {
  /** Takes the last steps there, and the healers do what they always do. True once `until` holds. */
  const walk = (
    {
      world,
      slots,
      ways,
    }: { world: ReturnType<typeof createWorld>; slots: number[]; ways: HeroWays },
    to: Point,
    until: () => boolean,
    ticks: number,
  ): boolean => {
    for (let tick = 0; tick < ticks && !until(); tick++) {
      const hero = world.heroes[0]!;
      const away = Math.hypot(to.x - hero.x, to.y - hero.y);
      const go = away > QUEST_RANGE / 3 ? 1 / away : 0;
      const stick = { stickX: (to.x - hero.x) * go, stickY: (to.y - hero.y) * go };
      step(world, new Map([[0, { ...stick, buttons: 0 }], ...botInputs(world, slots, ways)]));
    }
    return until();
  };

  it.each([0, 2, 4])(
    "can all be triggered by one player who stands beside them, with %i healers",
    (healers) => {
      let did = 0;
      for (let level = 1; level <= 9; level++) {
        const world = createWorld(40, generateFloor(40 + level, level));
        addHero(world, 0, HeroClass.Warrior);
        const party = { world, slots: addHealers(world, healers), ways: new HeroWays() };
        world.quests = ALL_QUESTS;
        const spots = questSpots(world.room);
        spots.forEach((spot, i) => {
          const { quest, node, part } = spot;
          const { kind, needs = 0 } = nodeOf(spot);
          if (part > 0 || kind === "key") return;
          // What comes before it, and the keys, are found on the way.
          world.questDone[quest]! |= needs;
          world.cageKeys = 1;
          if (kind === "door")
            for (const key of [0, 1]) world.keyHolder[node * KEYS_PER_PLACE + key] = 0;
          // From beside it, as after the fight there.
          for (const hero of world.heroes) if (hero) Object.assign(hero, { x: spot.x, y: spot.y });
          const done = (): boolean => (world.questDone[quest]! & (1 << node)) !== 0;
          const turned = (): boolean => (world.questLatch[i + 1] ?? 0) > 0;
          const name = `floor ${level}, quest ${quest}, node ${node}`;
          if (isPair(nodeOf(spot)))
            expect(walk(party, spots[i + 1]!, turned, 300), name).toBe(true);
          expect(walk(party, spot, done, 600), name).toBe(true);
          did++;
        });
      }
      // 18 cages, 3 doors and the 13 steps of the King's Staff.
      expect(did).toBe(34);
    },
  );

  it("gives every key to the player, never to a healer", () => {
    const world = createWorld(40, generateFloor(42, 2));
    addHero(world, 0, HeroClass.Warrior);
    const party = { world, slots: addHealers(world, 2), ways: new HeroWays() };
    world.quests = ALL_QUESTS;
    const keys = questSpots(world.room).filter((spot) => nodeOf(spot).kind === "key");
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      for (const hero of world.heroes) if (hero) Object.assign(hero, { x: key.x, y: key.y });
      expect(walk(party, key, () => world.keyHolder[key.node - FIRST_KEY] === 0, 120)).toBe(true);
    }
    expect(keys.every(({ node }) => world.keyHolder[node - FIRST_KEY] === 0)).toBe(true);
  });
});
