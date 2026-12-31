/**
 * What this version of the game makes of the saved worlds in fixtures/, for moment.test.ts and for
 * tools/playtest/moments.ts, which writes down what is expected.
 */
import { Button, HeroClass } from "@couch-crawl/protocol";
import {
  hallOf,
  Action,
  Ailment,
  Boon,
  DropKind,
  EnemyState,
  EnemyType,
  GearSlot,
  Hazard,
  Missile,
  PlateLook,
  Puzzle,
  Quest,
  RunResult,
  Shrine,
  TICK_RATE,
  TILE_SIZE,
  TrapPhase,
  Ware,
  HeroWays,
  hashWorld,
  questSpots,
  addHero,
  POTIONS_AT_START,
  catchUp,
  createWorld,
  generateFloor,
  packWorld,
  standIn,
  step,
  unpackWorld,
  type HeroInput,
  type World,
} from "../src/index";
import { bossWorld, finalWorld, think } from "./bossBots";

const PLAY_TICKS = 600;

/** The first hero goes by the clock and the others are bots of the simulation: nothing else decides. */
function playOn(world: World): number {
  const ways = new HeroWays();
  for (let t = 0; t < PLAY_TICKS; t++) {
    const inputs = new Map<number, HeroInput>();
    for (const hero of world.heroes) if (hero) inputs.set(hero.slot, standIn(world, hero, ways));
    const turn = Math.floor(t / 40);
    inputs.set(0, {
      ...{ stickX: [1, 0, -1, 0][turn % 4]!, stickY: [0, 1, 0, -1][turn % 4]! },
      buttons:
        (t % 50 < 25 ? Button.Attack : 0) |
        (t % 90 === 0 ? Button.Skill1 : 0) |
        (t % 70 === 0 ? Button.Use : 0),
    });
    step(world, inputs);
  }
  return hashWorld(world);
}

const TABLES = {
  ...{
    Action,
    Ailment,
    Boon,
    Button,
    DropKind,
    EnemyState,
    EnemyType,
    GearSlot,
    Hazard,
    HeroClass,
  },
  ...{ Missile, PlateLook, Puzzle, Quest, RunResult, Shrine, TrapPhase, Ware },
};
const RUN = 20;

/** What the numbers in a save stand for. */
export const meanings = () => ({
  units: { TICK_RATE, TILE_SIZE },
  names: Object.fromEntries(
    Object.entries(TABLES).map(([table, names]) => [
      table,
      Object.entries(names)
        .map(([name, value]) => `${value} ${name}`)
        .join(", "),
    ]),
  ),
  /** By floor: the things of the quests, which a save knows by their place in this list. */
  questSpots: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((level) =>
    questSpots(generateFloor(RUN + level, level))
      .map(({ quest, node, part, x, y }) => `${quest}.${node}.${part} at ${x} ${y}`)
      .join(", "),
  ),
});

/** The hash of a saved world as it is loaded, and after it has been played on. */
export function outcome(saved: unknown): { loaded: number; played: number } | undefined {
  const world = unpackWorld(saved);
  return world && { loaded: hashWorld(world), played: playOn(world) };
}

/** The number a save knows a floor by: another one if anything of the floor is different. */
const printOf = (seed: number, level: number): number =>
  packWorld(createWorld(seed, generateFloor(seed + level, level))).body.floor.print;

/** The floor of a run with four heroes, played on for a while. */
function visit(level: number): number {
  const world = createWorld(RUN, generateFloor(RUN + level, level));
  Object.assign(world, { spawnPacks: true, quests: 0b111111 });
  for (let slot = 0; slot < 4; slot++) {
    addHero(world, slot, (slot % 3) as 0 | 1 | 2);
    catchUp(world, world.heroes[slot]!);
    // As many as when the numbers were taken: a camp that was missed now brings three.
    world.heroes[slot]!.potions = POTIONS_AT_START;
  }
  return playOn(world);
}

/** A whole boss fight; what it has left after a while is taken, so that it also falls. */
function duel(world: World): { ticks: number; hash: number } {
  const beaten = world.bossesBeaten;
  let [ticks, weak] = [0, false];
  for (; ticks < 9000 && world.result === 0 && world.bossesBeaten === beaten; ticks++) {
    const hall = hallOf(world);
    if (ticks >= 3000 && !weak && !hall?.window) {
      weak = true;
      for (const enemy of world.enemies) enemy.health = Math.min(enemy.health, 60);
      if (hall) hall.thirds = 1;
    }
    step(world, new Map(world.heroes.flatMap((h) => (h ? [[h.slot, think(world, h)]] : []))));
  }
  for (let t = 0; t < 60; t++) step(world, new Map());
  return { ticks, hash: hashWorld(world) };
}

/** Floors 1 to 10 from their seeds: how they are made, how a visit goes and how each boss fights. */
export const asEver = () => ({
  /** By floor, for three runs. */
  prints: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((level) =>
    [RUN, 4711, 0xfffffff0].map((seed) => printOf(seed, level)),
  ),
  visits: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(visit),
  fights: Object.fromEntries([
    ...[3, 6, 9].map((level) => [`floor ${level}`, duel(bossWorld(level, 4))]),
    ...[1, 2, 3, 4, 5].map((puzzle) => [`puzzle ${puzzle}`, duel(finalWorld(4, puzzle))]),
  ]) as Record<string, { ticks: number; hash: number }>,
});
