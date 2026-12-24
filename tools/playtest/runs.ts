/**
 * Whole runs: one party of bots plays floor 1 to the last boss, with the boons it picks and the
 * gear it finds, until it wins or everybody is down. Deterministic, and spread over the cores.
 *
 *   npx tsx tools/playtest/runs.ts [--runs 20] [--sizes 6] [--party wcr] [--profiles casual]
 *       [--route full|rush] [--difficulty relaxed|normal] [--jobs 6] [--safe] [--shop] [--loot 40]
 *       [--quests fifty,doors] [--seek] [--secrets all|some|none|seek] [--shrines on|off]
 *       [--hazards all|none|burrs,snuffed,bell,poison,confuse]
 *
 * `--safe`: the last one standing takes no damage, so that every run gets to the end.
 * `--shop`: the bots buy at the camp merchant's. `--loot`: percent of the barrels they go for.
 *
 * `--quests`: which quests are on; `--seek`: the bots do them, and go back up for a door.
 *
 * `--secrets`: how many floor secrets count as found, and so how tough the bosses are: all (as
 * without secrets), some (one a place) or none. That stays as it is. With seek they start with none
 * and the bots solve each floor's once its packs are done, before the boss and the stairs.
 *
 * `--shrines on`: they take the shrines they come within 200 of. Off unless said, as in the numbers
 * before 2026-12-23.
 *
 * `--hazards`: which of the things in docs/specs/ailments.md are about, to measure each one's share.
 *
 * The bots and what they can and cannot do: bots.ts and docs/playtests/m1-balance.md.
 */
import { fork } from "node:child_process";
import type { HeroClassValue } from "@couch-crawl/protocol";
import { ALL_HAZARDS, Hazard, PRISONERS, QUESTS, type DifficultyValue } from "@couch-crawl/sim";
import { median, playRun, sum, type Run } from "./balance";
import { PROFILES } from "./bots";

interface Job {
  size: number;
  party: string;
  profile: string;
  seed: number;
  route: "full" | "rush";
  difficulty: DifficultyValue;
  safe: boolean;
  shop: boolean;
  loot: number;
  quests: number;
  seek: boolean;
  secrets: number | undefined;
  hunt: boolean;
  shrines: boolean;
  hazards: number;
}

const simulate = (job: Job): Run[] =>
  playRun({
    players: job.size,
    party: [...job.party].map((letter) => "wcr".indexOf(letter) as HeroClassValue),
    floor: job.seed,
    profile: PROFILES[job.profile]!,
    route: job.route,
    difficulty: job.difficulty,
    safe: job.safe,
    shop: job.shop,
    loot: job.loot,
    quests: job.quests,
    seek: job.seek,
    secrets: job.secrets,
    hunt: job.hunt,
    shrines: job.shrines,
    hazards: job.hazards,
  });

function report(title: string, size: number, runs: Run[][]): void {
  const won = runs.filter((r) => r.length === 10 && r[9]!.outcome === "cleared").length;
  const lost = runs.filter((r) => r.at(-1)!.outcome === "wiped").length;
  const length = (r: Run[]): number => sum(r.map((f) => f.seconds)) / 60;
  const minutes = median(runs.map(length));
  const whole = runs.filter((r) => r.length === 10 && r[9]!.outcome === "cleared").map(length);
  console.log(
    `\n${title}: won ${won}/${runs.length}, wiped ${lost}, stuck ${runs.length - won - lost}, ` +
      `median ${Math.round(minutes)} min, of those won ${Math.round(median(whole))} min`,
  );
  console.table(
    Array.from({ length: 10 }, (_, i) => {
      const here = runs.flatMap((r) => (r[i] ? [r[i]] : []));
      const each = (of: (f: Run) => number): number =>
        Number((sum(here.map(of)) / Math.max(here.length, 1)).toFixed(1));
      const seconds = sum(here.map((f) => f.seconds)) / 60 || 1;
      return {
        floor: i + 1,
        reached: here.length,
        wiped: here.filter((f) => f.outcome === "wiped").length,
        "downs W/C/R": [0, 1, 2].map((c) => each((f) => f.fell[c]!)).join(" / "),
        downs: each((f) => f.downs),
        "with downs %": Math.round(
          (100 * here.filter((f) => f.downs > 0).length) / Math.max(here.length, 1),
        ),
        revives: each((f) => f.revives),
        potions: each((f) => f.potions),
        "lost/min": Math.round(sum(here.flatMap((f) => f.lost)) / seconds),
        "healed/min": Math.round(sum(here.map((f) => f.healed)) / seconds),
        minutes: Number((median(here.map((f) => f.seconds)) / 60).toFixed(1)),
        "gold found/gear": `${Math.round(each((f) => f.gold.found))}/${Math.round(each((f) => f.gold.gear))}`,
        "broken %": Math.round(each((f) => f.broken)),
        spent: Math.round(each((f) => f.gold.spent)),
        "soup/wick/polish %": [0, 1, 2]
          .map((ware) => here.filter((f) => f.bought.includes(ware)).length)
          .map((camps) => Math.round((100 * camps) / Math.max(here.length, 1)))
          .join("/"),
      };
    }),
  );
  const { found, gear, spent } = Object.fromEntries(
    (["found", "gear", "spent"] as const).map((of) => [
      of,
      Math.round(sum(runs.flat().map((f) => f.gold[of])) / runs.length),
    ]),
  );
  const ends = runs.map((r) => r.at(-1)!.quests);
  if (ends.some(([prisoners, doors]) => prisoners + doors > 0)) {
    console.log(
      `freed by run: ${ends.map(([n]) => n).join(" ")}; doors: ${ends.map(([, n]) => n).join(" ")}; ` +
        `both finished ${ends.filter(([n, d]) => n === PRISONERS && d === 3).length}/${ends.length}`,
    );
  }
  const bosses = [3, 6, 9, 10].map((level) => {
    const fights = runs.flatMap((r) => r.filter((f) => f.level === level && f.boss.seconds > 0));
    const beaten = fights.filter((f) => f.outcome === "cleared");
    const minutes = median(beaten.map((f) => f.boss.seconds / 60)).toFixed(1);
    const tough = sum(fights.map((f) => f.boss.tough)) / Math.max(fights.length, 1);
    return `floor ${level} ${minutes} (x${tough.toFixed(1)}, ${beaten.length}/${fights.length} beaten)`;
  });
  console.log(`boss fights, median min of those beaten: ${bosses.join("; ")}`);
  const floors = runs.flat();
  const sought = floors.filter((f) => f.secret.seconds > 0);
  if (sought.length > 0) {
    const kinds = ["wall", "stones", "lamps", "barrels"].map((kind) => {
      const own = sought.filter((f) => f.secret.kind === kind);
      const found = own.filter((f) => f.secret.found);
      return `${kind} ${found.length}/${own.length} in ${Math.round(median(found.map((f) => f.secret.seconds)))} s`;
    });
    const each = runs.map((r) => r.filter((f) => f.secret.found).length);
    const floorsWith = floors.filter((f) => f.secret.kind).length;
    const all = floors.filter((f) => f.secret.found).length;
    console.log(
      `secrets found on ${all}/${floorsWith} floors reached; looked for: ${kinds.join(", ")}; by run: ${each.join(" ")}`,
    );
  }
  const taken = sum(floors.map((f) => f.shrines.taken));
  if (taken > 0) {
    const stood = sum(floors.map((f) => f.shrines.stood));
    const time = sum(floors.map((f) => f.shrines.seconds)) / sum(floors.map((f) => f.seconds));
    console.log(
      `shrines taken ${taken}/${stood}; share of hero time under one ${Math.round((100 * time) / size)}%`,
    );
  }
  console.log(`gold a run: ${found} found, ${gear} for gear, ${spent} spent`);
}

/** One a place: those of floors 1, 4 and 7. */
const SECRETS: Record<string, number> = { all: 511, some: 0b1001001, none: 0, seek: 0 };

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const arg = (name: string, fallback: string): string => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1]! : fallback;
  };
  const ids = arg("quests", "").split(",");
  const quests = QUESTS.reduce((mask, { id }, i) => (ids.includes(id) ? mask | (1 << i) : mask), 0);
  const found = arg("secrets", "all");
  const secrets = SECRETS[found];
  if (secrets === undefined) throw new Error("--secrets takes all, some, none or seek");
  const shrines = arg("shrines", "off");
  if (shrines !== "on" && shrines !== "off") throw new Error("--shrines takes on or off");
  const about = arg("hazards", "all");
  const HAZARDS: Record<string, number> = {
    ...{ all: ALL_HAZARDS, none: 0 },
    ...{ burrs: Hazard.Burrs, snuffed: Hazard.Snuffed, bell: Hazard.Bell },
    ...{ poison: Hazard.Poison, confuse: Hazard.Confuse },
  };
  const hazards = about.split(",").reduce((mask, name) => {
    const bit = HAZARDS[name];
    if (bit === undefined)
      throw new Error("--hazards takes all, none or burrs,snuffed,bell,poison,confuse");
    return mask | bit;
  }, 0);
  const groups: Job[][] = [];
  for (const profile of arg("profiles", "casual").split(",")) {
    if (!PROFILES[profile]) throw new Error(`unknown profile ${profile}`);
    for (const party of arg("party", "wcr").split(",")) {
      if (!/^[wcr]+$/.test(party)) throw new Error(`unknown party ${party}`);
      for (const size of arg("sizes", "6").split(",").map(Number)) {
        groups.push(
          Array.from({ length: Number(arg("runs", "20")) }, (_, i) => ({
            size,
            party,
            profile,
            seed: i + 1,
            route: arg("route", "full") as Job["route"],
            difficulty: arg("difficulty", "relaxed") as DifficultyValue,
            safe: args.includes("--safe"),
            shop: args.includes("--shop"),
            loot: Number(arg("loot", "0")),
            quests,
            seek: args.includes("--seek"),
            secrets,
            hunt: found === "seek",
            shrines: shrines === "on",
            hazards,
          })),
        );
      }
    }
  }
  const jobs = groups.flat();
  const results = new Map<Job, Run[]>();
  let next = 0;
  const worker = (): Promise<void> =>
    new Promise((done, fail) => {
      const child = fork(process.argv[1]!, ["--worker"]);
      let job: Job | undefined;
      const more = (): void => {
        job = jobs[next++];
        if (job) child.send(job);
        else child.disconnect();
      };
      child.on("message", (runs: Run[]) => {
        results.set(job!, runs);
        more();
      });
      child.on("exit", (code) =>
        code !== 0 || job ? fail(new Error(`worker ended with ${code}`)) : done(),
      );
      more();
    });
  await Promise.all(
    Array.from({ length: Math.min(Number(arg("jobs", "6")), jobs.length) }, worker),
  );
  for (const group of groups) {
    const { profile, party, size, route, difficulty } = group[0]!;
    report(
      `${size} heroes (${party}), ${profile}, ${route}, ${difficulty}, secrets ${found}, shrines ${shrines}, hazards ${about}, seeds 1-${group.length}`,
      size,
      group.map((job) => results.get(job)!),
    );
  }
}

if (process.argv.includes("--worker")) {
  process.on("message", (job: Job) => process.send!(simulate(job)));
} else void main();
