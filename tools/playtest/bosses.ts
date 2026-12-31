/// <reference types="node" />
/**
 * Boss fights alone: a party of bots before a boss, with the boons and gear it would have by then.
 * Deterministic: the same arguments print the same numbers.
 *
 *   npx tsx tools/playtest/bosses.ts [--floor 3] [--parties w,c,r,wc] [--profiles practised]
 *       [--runs 40] [--first 1] [--secrets all|none] [--lucky] [--heals 10] [--set '{...}']
 *       [--damage] [--lead] [--healers] [--jobs 4]
 *
 * One letter for each hero: Warrior, Cleric, Ranger. `--lucky`: two boons for damage and a rare
 * weapon for everybody, the best there is before floor 3. `--damage`: the boon that hurts most in
 * every camp. `--lead`: divine intervention when half of the party is down, as in runs.ts. `--heals` changes in memory what the boss
 * gets back a second; `0` is a boss that does not recover. `--set`: other numbers (numbers.ts).
 * `--healers`: only the first hero is a player's, all others are played by the computer, as in the app.
 *
 * `--floor 13` is the Casting Hall with all four, for a party in legendary gear, since who gets there
 * has beaten the King. It also says how often a rule of the hall was broken (hallRules.ts).
 */
import { fork } from "node:child_process";
import type { HeroClassValue } from "@couch-crawl/protocol";
import {
  ALL_SECRETS,
  BOSSES,
  Boon,
  CASTING_HALL,
  HeroWays,
  POTIONS_MOST,
  RunResult,
  TICK_RATE,
  addHero,
  bossOf,
  catchUp,
  createWorld,
  gainBoon,
  generateFloor,
  intervene,
  isBoss,
  maxHealth,
  rollOffer,
  standIn,
  step,
} from "@couch-crawl/sim";
import { median, sum } from "./balance";
import { FloorPlan, PROFILES, botPicks, newBot } from "./bots";
import { HallWatch, type HallCount } from "./hallRules";
import { setNumbers } from "./numbers";

/** Longer than this is as good as never. */
const LIMIT = 30 * 60;

export interface Fight {
  outcome: "won" | "lost" | "endless";
  seconds: number;
  /** The least health the boss was down to, in percent; of several all together. */
  lowest: number;
  falls: number;
  hall?: HallCount;
}

export interface FightOptions {
  floor: number;
  party: string;
  profile: string;
  seed: number;
  secrets?: number;
  lucky?: boolean;
  damage?: boolean;
  lead?: boolean;
  healers?: boolean;
}

export function bossFight(options: FightOptions): Fight {
  const { floor, party, seed, lucky, secrets = ALL_SECRETS } = options;
  const world = createWorld(seed * 1000 + party.length, generateFloor(seed * 100 + floor, floor));
  world.spawnPacks = true;
  world.found = secrets;
  world.packsSpawned.fill(true);
  const { x, y } = world.room.arena!;
  const camps = Math.min(floor, CASTING_HALL - 2);
  const bots = [...party].map((letter, i) => {
    addHero(world, i, "wcr".indexOf(letter) as HeroClassValue);
    const hero = world.heroes[i]!;
    for (let camp = 1; options.damage && camp < camps; camp++) {
      hero.offer = rollOffer(hero, world.rng);
      gainBoon(hero, hero.offer[botPicks(hero, 0, true)]!);
    }
    catchUp(world, hero);
    if (floor === CASTING_HALL) hero.gear.fill(5);
    // The camp before the boss has filled them up.
    hero.potions = POTIONS_MOST;
    if (lucky) {
      hero.boons.fill(0);
      hero.boons[Boon.Sharp] = 2;
      hero.gear[0] = 3;
    }
    hero.away = hero.bot = hero.helper = !!options.healers && i > 0;
    Object.assign(hero, { x: x - 100 + i * 24, y: y + 200, health: maxHealth(hero) });
    return newBot(seed * 7919 + party.length * 131 + i + 1);
  });
  const profile = PROFILES[options.profile]!;
  const plan = new FloorPlan(world, bots, { players: party.length, profile, route: "full" });
  const ways = new HeroWays();
  const beaten = bossOf(floor);
  const watch = floor === CASTING_HALL ? new HallWatch(world) : undefined;
  let lowest = 100;
  let [falls, called] = [0, -Infinity];
  const up = new Set(world.heroes.keys());
  const ended = (outcome: Fight["outcome"], seconds: number): Fight => ({
    ...{ outcome, seconds, lowest: outcome === "won" ? 0 : lowest, falls },
    ...(watch ? { hall: watch.count } : {}),
  });
  for (let tick = 1; tick <= LIMIT * TICK_RATE; tick++) {
    const inputs = plan.inputs();
    for (const hero of world.heroes) {
      if (hero?.bot) inputs.set(hero.slot, standIn(world, hero, ways));
    }
    step(world, inputs);
    watch?.look();
    for (const hero of world.heroes) {
      if (!hero) continue;
      if (hero.health > 0) up.add(hero.slot);
      else if (up.delete(hero.slot)) falls++;
    }
    const standing = world.heroes.filter((h) => h && h.health > 0).length;
    const due = options.lead && standing * 2 <= party.length && tick - called >= 10 * TICK_RATE;
    if (due && intervene(world)) called = tick;
    const bosses = world.enemies.filter((e) => isBoss(e.type));
    const count = world.bosses.length;
    if (count > 0) {
      const left = sum(bosses.map((boss) => Math.max(boss.health, 0) / boss.maxHealth));
      lowest = Math.min(lowest, (100 * left) / count);
    }
    const seconds = tick / TICK_RATE;
    if (world.bossesBeaten >= beaten) return ended("won", seconds);
    if (world.result === RunResult.Wiped) return ended("lost", seconds);
  }
  return ended("endless", LIMIT);
}

/** On several cores; the results are in the order of the fights, so the numbers stay the same. */
async function playAll(fights: FightOptions[], jobs: number, change: string): Promise<Fight[]> {
  const results: Fight[] = [];
  let next = 0;
  const worker = (): Promise<void> =>
    new Promise((done, fail) => {
      const child = fork(process.argv[1]!, ["--worker", change]);
      let at = -1;
      const more = (): void => {
        at = next++;
        if (fights[at]) child.send(fights[at]!);
        else child.disconnect();
      };
      child.on("message", (fight: Fight) => {
        results[at] = fight;
        more();
      });
      child.on("exit", (code) =>
        code !== 0 || fights[at] ? fail(new Error(`worker ended with ${code}`)) : done(),
      );
      more();
    });
  await Promise.all(Array.from({ length: jobs }, worker));
  return results;
}

function changeNumbers(json: string): void {
  const { set, floor, heals } = JSON.parse(json) as { set: string; floor: number; heals?: number };
  setNumbers(set);
  if (heals !== undefined) BOSSES[9 + bossOf(floor)]!.heals = heals;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const arg = (name: string, fallback: string): string => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1]! : fallback;
  };
  const floor = Number(arg("floor", "3"));
  const [runs, first] = [Number(arg("runs", "40")), Number(arg("first", "1"))];
  const heals = arg("heals", "");
  const change = JSON.stringify({
    set: arg("set", "{}"),
    floor,
    ...(heals ? { heals: Number(heals) } : {}),
  });
  changeNumbers(change);
  const secrets = arg("secrets", "all") === "none" ? 0 : ALL_SECRETS;
  const has = (name: string): boolean => args.includes(`--${name}`);
  const kind = BOSSES[9 + bossOf(floor)];
  const about = kind ? `${kind.name}, ${kind.heals} a second` : "All four in the Casting Hall";
  console.log(`${about}; seeds ${first} to ${first + runs - 1}`);
  const groups = arg("profiles", "practised")
    .split(",")
    .flatMap((profile) =>
      arg("parties", "w,c,r,wc,wr,cr,ww,cc,rr")
        .split(",")
        .map((party) => ({ profile, party })),
    );
  const all = groups.flatMap(({ profile, party }) =>
    Array.from({ length: runs }, (_, i) => ({
      ...{ floor, party, profile, seed: first + i, secrets },
      ...{ lucky: has("lucky"), damage: has("damage"), lead: has("lead"), healers: has("healers") },
    })),
  );
  const results = await playAll(all, Number(arg("jobs", "4")), change);
  groups.forEach(({ profile, party }, i) => {
    const fights = results.slice(i * runs, (i + 1) * runs);
    const of = (outcome: Fight["outcome"]): Fight[] => fights.filter((f) => f.outcome === outcome);
    const won = of("won");
    console.log(
      `${profile} ${party.padEnd(10)} won ${won.length}/${runs}, lost ${of("lost").length}, ` +
        `endless ${of("endless").length}; median of those won ${Math.round(median(won.map((f) => f.seconds)))} s; ` +
        `boss down to ${Math.round(median(fights.map((f) => f.lowest)))}% (median); ` +
        `${(sum(fights.map((f) => f.falls)) / runs).toFixed(1)} falls a fight`,
    );
  });
  const halls = results.flatMap((f) => (f.hall ? [f.hall] : []));
  if (halls.length === 0) return;
  const total = (of: (hall: HallCount) => number): number => sum(halls.map(of));
  const asked = total((h) => h.asked);
  const share = (of: (hall: HallCount) => number): string =>
    ((100 * total(of)) / Math.max(asked, 1)).toFixed(2);
  console.log(
    `${halls.length} fights in the hall: rules broken ${total((h) => h.broken.length)} times` +
      `${halls
        .flatMap((h) => h.broken.slice(0, 1))
        .map((s) => `; ${s}`)
        .slice(0, 5)
        .join("")}; ` +
      `safe ground in reach of all in ${share((h) => h.safe)}% of ${asked} warnings ` +
      `(${share((h) => h.walked)}% without a dodge); least free of red ${Math.min(...halls.map((h) => h.leastFree)).toFixed(0)}%`,
  );
}

if (process.argv[2] === "--worker") {
  changeNumbers(process.argv[3]!);
  process.on("message", (fight: FightOptions) => process.send!(bossFight(fight)));
} else if (process.argv[1]?.endsWith("bosses.ts")) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
