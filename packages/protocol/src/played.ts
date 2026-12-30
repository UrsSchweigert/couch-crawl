/**
 * A booked session as it was played, in counts for all of its players together (docs/specs/
 * reports.md). The game server counts, the account service adds up. Nothing about one player: no
 * name, no address, no chat, no hero.
 */
import { CASTING_HALL, isLevel } from "./levels";
import { decodeStays, type StayCounts } from "./stays";

/** Families only: a version or a system could point at somebody. */
export const BROWSERS = ["chrome", "edge", "firefox", "safari", "other"] as const;
export type Browser = (typeof BROWSERS)[number];

/** From the `User-Agent` header, of which nothing else is looked at or kept. */
export function browserOf(agent: string | undefined): Browser {
  const text = agent ?? "";
  if (/\bEdg(e|A|iOS)?\//.test(text)) return "edge";
  if (/\b(Firefox|FxiOS)\//.test(text)) return "firefox";
  if (/\b(OPR|Opera|SamsungBrowser)\//.test(text)) return "other";
  if (/\b(Chrome|Chromium|CriOS|HeadlessChrome)\//.test(text)) return "chrome";
  return /\bSafari\//.test(text) ? "safari" : "other";
}

/** Loading takes long from so many seconds on. */
export const SLOW_LOAD_SECONDS = 20;

const COUNTS = {
  /** The most who were connected at the same time. */
  players: 10,
  /** In which the game ran with somebody connected; pauses and the lobby are not in it. */
  minutes: 600,
  /** The deepest floor of all runs; there is none between the last hall and the Casting Hall. */
  floor: CASTING_HALL,
  runs: 1000,
  won: 1000,
  /** Times somebody came back: a lost connection, or the page loaded again. */
  reconnects: 10_000,
  /** Computers that said how they do, and seconds until the game was loaded, all together. */
  measured: 1000,
  loadSeconds: 1_000_000,
  slowLoads: 1000,
  /** Computers with a poor frame rate. */
  slowFrames: 1000,
} as const;
export type PlayedCount = keyof typeof COUNTS;

/** The most of each in one run. Missing: from a game server that is older than these counts. */
export const BESTS = {
  bosses: 4,
  /** Quests done to the end; also missing while no run has had any. */
  quests: 6,
  secrets: 9,
  /** All four bosses at once: 1 beaten, 0 tried. Missing where no party has gone that far. */
  allHands: 1,
} as const;
type Best = keyof typeof BESTS;

export interface Played extends Record<PlayedCount, number>, Partial<Record<Best, number>> {
  /** On which floors the whole party fell, and how often. */
  fell: Record<string, number>;
  /** How many joined with which browser. */
  browsers: Partial<Record<Browser, number>>;
  /** For how many people the game failed. Missing: from a game server that does not count it. */
  stays?: StayCounts;
  /** The team lead has ended the session. Missing: not known. */
  ended?: boolean;
}

export const nothingPlayed = (): Played => ({
  ...{ players: 0, minutes: 0, floor: 0, runs: 0, won: 0, reconnects: 0 },
  ...{ measured: 0, loadSeconds: 0, slowLoads: 0, slowFrames: 0 },
  fell: {},
  browsers: {},
});

const MAX_COUNT = 1000;
const names = Object.keys(COUNTS) as PlayedCount[];
const bests = Object.keys(BESTS) as Best[];

/** Those there are, each as `value` makes it. */
const bestsOf = (
  given: Partial<Record<Best, unknown>>,
  value: (n: number, name: Best) => number = (n) => n,
): Partial<Record<Best, number>> =>
  Object.fromEntries(
    bests
      .filter((name) => given[name] !== undefined)
      .map((name) => [name, value(given[name] as number, name)]),
  );

/** Whole and within the limits, so that it always passes `decodePlayed`. */
export function boundPlayed(played: Played): Played {
  const least = (by: Record<string, number>): Record<string, number> =>
    Object.fromEntries(Object.entries(by).map(([key, n]) => [key, Math.min(n, MAX_COUNT)]));
  return {
    ...(Object.fromEntries(
      names.map((name) => [name, Math.min(Math.floor(played[name]), COUNTS[name])]),
    ) as Record<PlayedCount, number>),
    ...bestsOf(played, (n, name) => Math.min(n, BESTS[name])),
    ...{ fell: least(played.fell), browsers: least(played.browsers) },
    ...(played.stays ? { stays: played.stays } : {}),
    ...(played.ended === undefined ? {} : { ended: played.ended }),
  };
}

/** Undefined unless everything in it is right; what it does not know is left out. */
export function decodePlayed(value: unknown): Played | undefined {
  const given = (value ?? {}) as Record<string, unknown>;
  const within = (n: unknown, max: number): boolean =>
    Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
  if (!names.every((name) => within(given[name], COUNTS[name]))) return undefined;
  if (!isLevel(given.floor)) return undefined;
  if (!bests.every((name) => given[name] === undefined || within(given[name], BESTS[name]))) {
    return undefined;
  }
  const table = (of: unknown, known: (key: string) => boolean) => {
    if (typeof of !== "object" || of === null) return undefined;
    const all = Object.entries(of);
    const right = all.length <= 20 && all.every(([key, n]) => known(key) && within(n, MAX_COUNT));
    return right ? (Object.fromEntries(all) as Record<string, number>) : undefined;
  };
  const fell = table(given.fell, (key) => isLevel(Number(key)) && String(Number(key)) === key);
  const browsers = table(given.browsers, (key) => BROWSERS.includes(key as Browser));
  if (!fell || !browsers) return undefined;
  const stays = given.stays === undefined ? undefined : decodeStays(given.stays);
  if (given.stays !== undefined && !stays) return undefined;
  const { ended } = given;
  if (ended !== undefined && typeof ended !== "boolean") return undefined;
  const counts = Object.fromEntries(names.map((name) => [name, given[name]]));
  return {
    ...(counts as Record<PlayedCount, number>),
    ...bestsOf(given),
    ...{ fell, browsers },
    ...(stays ? { stays } : {}),
    ...(ended === undefined ? {} : { ended }),
  };
}

/**
 * Several parts of one session: the game server was started again in between. Without `stays`: each
 * part counts for the version that it was played with.
 */
export function joinPlayed(parts: readonly Played[]): Played {
  const all = nothingPlayed();
  const add = (to: Record<string, number>, from: Record<string, number>): void => {
    for (const [key, n] of Object.entries(from)) to[key] = (to[key] ?? 0) + n;
  };
  for (const part of parts) {
    for (const name of names) {
      const highest = name === "players" || name === "floor";
      all[name] = highest ? Math.max(all[name], part[name]) : all[name] + part[name];
    }
    Object.assign(
      all,
      bestsOf(part, (n, name) => Math.max(all[name] ?? 0, n)),
    );
    add(all.fell, part.fell);
    add(all.browsers, part.browsers);
  }
  return all;
}

/**
 * One player alone: what their computer and browser did is about them, and is not kept. The result
 * of the session stays.
 */
export const forKeeping = (played: Played): Played =>
  played.players < 2
    ? {
        ...{ ...played, measured: 0, loadSeconds: 0, slowLoads: 0, slowFrames: 0, browsers: {} },
        ...(played.stays ? { stays: withoutBrowsers(played.stays) } : {}),
      }
    : played;
const withoutBrowsers = (stays: StayCounts): StayCounts => ({
  ...stays,
  latest: stays.latest.map(({ at, kind, version, n }) => ({ at, kind, version, n })),
});

/** What the team lead sees of a session that is over: of the team as a whole (D17). */
export interface TeamResult extends Partial<Record<Best, number>> {
  /** The deepest; 0 is the surface. */
  floor: number;
  /** At least one run. */
  won: boolean;
  /** Of all runs together. */
  minutes: number;
  /** The most at the same time. */
  players: number;
}

/** Undefined where nothing was counted, or no run was begun. */
export function resultOf(played: Played | undefined): TeamResult | undefined {
  if (!played || (played.runs === 0 && played.floor === 0)) return undefined;
  const { floor, won, minutes, players } = played;
  return { floor, won: won > 0, minutes, players, ...bestsOf(played) };
}
