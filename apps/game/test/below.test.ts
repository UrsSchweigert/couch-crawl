/** Below the King where one plays alone, and in the app (docs/specs/foundry.md, "The offer"). */
import { HeroClass } from "@couch-crawl/protocol";
import {
  CASTING_HALL,
  FINAL_FLOOR,
  FOUNDRY_FIRST,
  HeroWays,
  RunResult,
  addHero,
  catchUp,
  createWorld,
  generateFloor,
  step,
  type World,
} from "@couch-crawl/sim";
import { expect, it } from "vitest";
import { Below } from "../src/below";
import { addHealers, botInputs } from "../src/bots";

/** The King has just fallen to a Ranger with a healer. */
function won(): World {
  const world = createWorld(11, generateFloor(11, FINAL_FLOOR));
  addHero(world, 0, HeroClass.Ranger);
  catchUp(world, world.heroes[0]!);
  addHealers(world, 1);
  return Object.assign(world, {
    ...{ result: RunResult.Won, bossesBeaten: 4, deepest: FINAL_FLOOR, gold: 70, patient: true },
  });
}
const arrive = (world: World): void => {
  for (let i = 0; i < 200; i++) step(world, new Map());
  expect(world.room.level).toBe(FOUNDRY_FIRST);
};

it("is offered after the King and nothing else", () => {
  const below = new Below();
  const world = won();
  expect(below.offered(world)).toBe(true);
  expect(below.offered({ ...world, result: RunResult.Wiped })).toBe(false);
  expect(below.offered({ ...world, result: RunResult.None })).toBe(false);
  const hall = { ...world, room: { ...world.room, level: CASTING_HALL } };
  expect(below.offered(hall)).toBe(false);
});

it("ends the run for who has had enough, and is offered again after the next King", () => {
  const below = new Below();
  const world = won();
  below.stay(world);
  expect(below.offered(world)).toBe(false);
  below.go(world);
  expect(world.result).toBe(RunResult.Won);
  expect(below.offered(won())).toBe(true);
});

it("goes down, and from there again after a fall, as the party stood when the King fell", () => {
  const below = new Below();
  const world = won();
  const boons = [...world.heroes[0]!.boons];
  expect(below.canReturn(world)).toBe(false);
  below.go(world);
  expect(world.result).toBe(RunResult.None);
  arrive(world);
  let fallen = world;
  for (let tries = 0; tries < 3; tries++) {
    Object.assign(fallen, { gold: 3, result: RunResult.Wiped });
    fallen.heroes[0]!.health = 0;
    expect(below.canReturn(fallen)).toBe(true);
    const again = below.again(fallen);
    arrive(again);
    expect(again).toMatchObject({ gold: 70, bossesBeaten: 4, patient: true, result: 0 });
    expect(again.heroes.filter(Boolean)).toHaveLength(2);
    expect(again.heroes[0]).toMatchObject({ heroClass: HeroClass.Ranger, boons });
    expect(again.heroes[0]!.health).toBeGreaterThan(0);
    // The healer is the computer's own again before anything happens there.
    botInputs(again, [1], new HeroWays());
    expect(again.heroes.slice(0, 2).map((hero) => hero!.helper)).toEqual([false, true]);
    // The next time it is this one that falls.
    fallen = again;
  }
  Object.assign(world, { result: RunResult.Wiped });
  // Another run has nothing to go back to.
  expect(below.canReturn({ ...world, seed: 12 })).toBe(false);
  expect(below.canReturn({ ...world, result: RunResult.Won })).toBe(false);
});

it("goes back to the floor whose stairs the party took last", () => {
  const below = new Below();
  const world = won();
  below.go(world);
  arrive(world);
  Object.assign(world, { campTicks: 0, loadTicks: 0, gold: 20, travel: 1, clearedTicks: 2 });
  const fallen = { ...world, result: RunResult.Wiped } as World;
  expect(below.returnTo(fallen)).toBe(FOUNDRY_FIRST);
  for (let i = 0; i < 3; i++) {
    below.step(world);
    step(world, new Map());
  }
  expect(world.room.level).toBe(FOUNDRY_FIRST + 1);
  expect(below.returnTo({ ...world, result: RunResult.Wiped })).toBe(FOUNDRY_FIRST + 1);
  const again = below.again(world);
  expect(again).toMatchObject({ gold: 20, room: { level: FOUNDRY_FIRST + 1 }, bossesBeaten: 4 });
});

it("is kept on the device, and without it there is only one try", () => {
  const below = new Below();
  const world = won();
  expect(below.packed(world)).toBeUndefined();
  below.go(world);
  const packed = JSON.parse(JSON.stringify(below.packed(world))) as { run: object };
  const fallen = { ...world, room: { ...world.room, level: CASTING_HALL }, result: 2 } as World;
  const back = Below.from(packed);
  expect(back.canReturn(fallen)).toBe(true);
  expect(back.again(fallen)).toMatchObject({ gold: 70, bossesBeaten: 4 });
  for (const bad of [undefined, null, 7, {}, { ...packed, run: {} }, { ...packed, heroes: [1] }])
    expect(Below.from(bad).canReturn(fallen)).toBe(false);
});
