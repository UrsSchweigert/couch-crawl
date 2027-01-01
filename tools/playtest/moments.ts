/**
 * What packages/sim/test/moment.test.ts expects of the saved worlds in packages/sim/test/fixtures. The
 * test says when to use which:
 *
 *   npx tsx tools/playtest/moments.ts          the same worlds, what is expected of them anew
 *   npx tsx tools/playtest/moments.ts --new    new worlds, once `WORLD_FORMAT` has gone up
 *
 * For new ones the bots play until there is as much as can be going on at once. The worlds of older
 * formats stay as long as such saves are still read.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { HeroClass } from "@couch-crawl/protocol";
import {
  FINAL_FLOOR,
  KEYS_PER_PLACE,
  SHRINE_TICKS,
  WORLD_FORMAT,
  Shrine,
  addHero,
  catchUp,
  createWorld,
  generateFloor,
  hallOf,
  packWorld,
  step,
  type PackedWorld,
  type World,
} from "@couch-crawl/sim";
import { asEver, meanings, outcome } from "../../packages/sim/test/oldSaves";
import { FloorPlan, PROFILES, guard, newBot } from "./bots";

const PLAYERS = 4;
/** Those whom no older world knows, and two to keep them alive. */
const { Warrior, Cleric, Battlemage, Rogue } = HeroClass;
const CLASSES_THERE = [Warrior, Cleric, Battlemage, Rogue] as const;

function start(level: number, puzzle = 0): World {
  const world = createWorld(20 + level, generateFloor(20 + level, level));
  Object.assign(world, { spawnPacks: true, quests: 0b111111, puzzle, gold: 60, cageKeys: 2 });
  for (let slot = 0; slot < PLAYERS; slot++) {
    addHero(world, slot, CLASSES_THERE[slot]);
    catchUp(world, world.heroes[slot]!);
  }
  // Not left to chance: a shrine's boon that is running, and the two keys that fit floor 8's door.
  Object.assign(world.heroes[3]!, { shrine: Shrine.Ember, shrineTicks: SHRINE_TICKS });
  [world.keyHolder[2 * KEYS_PER_PLACE], world.keyHolder[2 * KEYS_PER_PLACE + 1]] = [0, 1];
  return world;
}

/** How many different things are going on. */
function variety(world: World): number {
  const kinds = (list: readonly (string | number)[]): number => new Set(list).size;
  const heroes = world.heroes.flatMap((h) => (h ? [h] : []));
  const held = world.keyHolder.filter((slot) => slot >= 0).length;
  return (
    kinds(world.enemies.map((e) => `${e.type} ${e.state}`)) +
    kinds(heroes.map((h) => h.action)) +
    3 * kinds(heroes.map((h) => h.ailment)) +
    2 * kinds(heroes.map((h) => h.shrine)) +
    2 * kinds(world.zones.map((z) => z.kind)) +
    2 * kinds(world.bolts.map((b) => b.kind)) +
    2 * kinds(world.drops.map((d) => d.kind)) +
    2 * kinds(world.traps.map((t) => t.phase)) +
    3 * heroes.filter((h) => h.quickTicks + h.danceTicks + h.ambushTicks > 0).length +
    4 * Math.min(world.enemies.filter((e) => e.markTicks > 0 && e.health > 0).length, 1) +
    4 * Math.min(world.enemies.filter((e) => e.tripPause > 0 && e.health > 0).length, 1) +
    6 * Math.min(world.questWork.filter((ticks) => ticks > 0).length, 2) +
    2 * Math.min(held, 2) +
    4 * Math.min(world.shots.length, 2) +
    4 * Math.min(hallOf(world)?.embers.length ?? 0, 2)
  );
}

function richest(world: World, ticks: number): PackedWorld {
  const bots = world.heroes.map((_, slot) => newBot(slot));
  const profile = PROFILES["practised"]!;
  const plan = new FloorPlan(world, bots, {
    ...{ players: PLAYERS, profile, route: "full", loot: 40, seek: true, shrines: true },
  });
  let [best, most] = [packWorld(world), 0];
  const { level } = world.room;
  for (let t = 0; t < ticks && world.room.level === level && world.result === 0; t++) {
    guard(world);
    step(world, plan.inputs());
    const now = variety(world);
    if (now > most) [best, most] = [packWorld(world), now];
  }
  return best;
}

const folder = new URL("../../packages/sim/test/fixtures/", import.meta.url);
const file = (name: string): URL => new URL(`${name}.json`, folder);

if (process.argv.includes("--new")) {
  const worlds = { floor8: richest(start(8), 12_000), hall: richest(start(FINAL_FLOOR, 4), 5000) };
  for (const [name, saved] of Object.entries(worlds)) {
    writeFileSync(file(`${name}-${WORLD_FORMAT}`), `${JSON.stringify(saved)}\n`);
  }
}
// Without a number: format 1.
const formats = Array.from({ length: WORLD_FORMAT }, (_, i) => (i === 0 ? "" : `-${i + 1}`));
const names = formats.flatMap((format) => [`floor8${format}`, `hall${format}`]);
const outcomes = names.map((name) => {
  const result = outcome(JSON.parse(readFileSync(file(name), "utf8")));
  if (!result) throw new Error(`${name} is refused: raise WORLD_FORMAT and use --new`);
  return [name, result] as const;
});
const expected = { ...Object.fromEntries(outcomes), meanings: meanings(), floors: asEver() };
writeFileSync(file("expected"), `${JSON.stringify(expected, null, 2)}\n`);
console.log(Object.fromEntries(outcomes));
