/**
 * What this version of the game makes of the saved worlds in fixtures/, for moment.test.ts and for
 * tools/playtest/moments.ts, which writes down what is expected.
 */
import { Button, HeroClass } from "@couch-crawl/protocol";
import {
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
  generateFloor,
  standIn,
  step,
  unpackWorld,
  type HeroInput,
  type World,
} from "../src/index";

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
