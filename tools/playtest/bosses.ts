/// <reference types="node" />
/**
 * Boss fights alone: a party of bots before a boss, with the boons and gear it would have by then.
 * Deterministic: the same arguments print the same numbers.
 *
 *   npx tsx tools/playtest/bosses.ts [--floor 3] [--parties w,c,r,wc] [--profiles practised]
 *       [--runs 40] [--secrets all|none] [--lucky] [--heals 10,75]
 *
 * One letter for each hero: Warrior, Cleric, Ranger. `--lucky`: two boons for damage and a rare
 * weapon for everybody, the best there is before floor 3. `--heals` changes in memory what the boss
 * gets back a second, from a party and from one hero alone; `0,0` is a boss that does not recover.
 */
import type { HeroClassValue } from "@couch-crawl/protocol";
import {
  ALL_SECRETS,
  BOSSES,
  Boon,
  RunResult,
  TICK_RATE,
  addHero,
  bossOf,
  catchUp,
  createWorld,
  generateFloor,
  isBoss,
  maxHealth,
  step,
} from "@couch-crawl/sim";
import { median } from "./balance";
import { FloorPlan, PROFILES, newBot } from "./bots";

/** Longer than this is as good as never. */
const LIMIT = 30 * 60;

export interface Fight {
  outcome: "won" | "lost" | "endless";
  seconds: number;
  /** The least health the boss was down to, in percent. */
  lowest: number;
}

export interface FightOptions {
  floor: number;
  party: string;
  profile: string;
  seed: number;
  secrets?: number;
  lucky?: boolean;
}

export function bossFight(options: FightOptions): Fight {
  const { floor, party, seed, lucky, secrets = ALL_SECRETS } = options;
  const world = createWorld(seed * 1000 + party.length, generateFloor(seed * 100 + floor, floor));
  world.spawnPacks = true;
  world.found = secrets;
  world.packsSpawned.fill(true);
  const { x, y } = world.room.arena!;
  const bots = [...party].map((letter, i) => {
    addHero(world, i, "wcr".indexOf(letter) as HeroClassValue);
    const hero = world.heroes[i]!;
    catchUp(world, hero);
    if (lucky) {
      hero.boons.fill(0);
      hero.boons[Boon.Sharp] = 2;
      hero.gear[0] = 3;
    }
    Object.assign(hero, { x: x - 100 + i * 24, y: y + 200, health: maxHealth(hero) });
    return newBot(seed * 7919 + party.length * 131 + i + 1);
  });
  const profile = PROFILES[options.profile]!;
  const plan = new FloorPlan(world, bots, { players: party.length, profile, route: "full" });
  const beaten = bossOf(floor);
  let lowest = 100;
  for (let tick = 1; tick <= LIMIT * TICK_RATE; tick++) {
    step(world, plan.inputs());
    const boss = world.enemies.find((e) => isBoss(e.type));
    if (boss) lowest = Math.min(lowest, (100 * Math.max(boss.health, 0)) / boss.maxHealth);
    const seconds = tick / TICK_RATE;
    if (world.bossesBeaten >= beaten) return { outcome: "won", seconds, lowest: 0 };
    if (world.result === RunResult.Wiped) return { outcome: "lost", seconds, lowest };
  }
  return { outcome: "endless", seconds: LIMIT, lowest };
}

function main(): void {
  const args = process.argv.slice(2);
  const arg = (name: string, fallback: string): string => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1]! : fallback;
  };
  const floor = Number(arg("floor", "3"));
  const runs = Number(arg("runs", "40"));
  const kind = BOSSES[9 + bossOf(floor)]!;
  const [heals, healsAlone] = arg("heals", `${kind.heals},${kind.healsAlone}`)
    .split(",")
    .map(Number);
  Object.assign(kind, { heals, healsAlone });
  const secrets = arg("secrets", "all") === "none" ? 0 : ALL_SECRETS;
  const lucky = args.includes("--lucky");
  console.log(`${kind.name}, ${heals} a second, ${healsAlone} alone; seeds 1 to ${runs}`);
  for (const profile of arg("profiles", "practised").split(",")) {
    for (const party of arg("parties", "w,c,r,wc,wr,cr,ww,cc,rr").split(",")) {
      const fights = Array.from({ length: runs }, (_, i) =>
        bossFight({ floor, party, profile, seed: i + 1, secrets, lucky }),
      );
      const of = (outcome: Fight["outcome"]): Fight[] =>
        fights.filter((f) => f.outcome === outcome);
      const won = of("won");
      console.log(
        `${profile} ${party.padEnd(10)} won ${won.length}/${runs}, lost ${of("lost").length}, ` +
          `endless ${of("endless").length}; median of those won ${Math.round(median(won.map((f) => f.seconds)))} s; ` +
          `boss down to ${Math.round(median(fights.map((f) => f.lowest)))}% (median)`,
      );
    }
  }
}

if (process.argv[1]?.endsWith("bosses.ts")) main();
