/**
 * A booked session as it was played, in counts for all of its players together (docs/specs/
 * reports.md). The game server counts, the account service adds up. Nothing about one player: no
 * name, no address, no chat, no hero.
 */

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
  /** The deepest floor of all runs. */
  floor: 10,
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

export interface Played extends Record<PlayedCount, number> {
  /** On which floors the whole party fell, and how often. */
  fell: Record<string, number>;
  /** How many joined with which browser. */
  browsers: Partial<Record<Browser, number>>;
}

export const nothingPlayed = (): Played => ({
  ...{ players: 0, minutes: 0, floor: 0, runs: 0, won: 0, reconnects: 0 },
  ...{ measured: 0, loadSeconds: 0, slowLoads: 0, slowFrames: 0 },
  fell: {},
  browsers: {},
});

const MAX_COUNT = 1000;
const names = Object.keys(COUNTS) as PlayedCount[];

/** Whole and within the limits, so that it always passes `decodePlayed`. */
export function boundPlayed(played: Played): Played {
  const least = (by: Record<string, number>): Record<string, number> =>
    Object.fromEntries(Object.entries(by).map(([key, n]) => [key, Math.min(n, MAX_COUNT)]));
  return {
    ...(Object.fromEntries(
      names.map((name) => [name, Math.min(Math.floor(played[name]), COUNTS[name])]),
    ) as Record<PlayedCount, number>),
    ...{ fell: least(played.fell), browsers: least(played.browsers) },
  };
}

/** Undefined unless everything in it is right; what it does not know is left out. */
export function decodePlayed(value: unknown): Played | undefined {
  const given = (value ?? {}) as Record<string, unknown>;
  const within = (n: unknown, max: number): boolean =>
    Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
  if (!names.every((name) => within(given[name], COUNTS[name]))) return undefined;
  const table = (of: unknown, known: (key: string) => boolean) => {
    if (typeof of !== "object" || of === null) return undefined;
    const all = Object.entries(of);
    const right = all.length <= 20 && all.every(([key, n]) => known(key) && within(n, MAX_COUNT));
    return right ? (Object.fromEntries(all) as Record<string, number>) : undefined;
  };
  const fell = table(given.fell, (key) => /^([0-9]|10)$/.test(key));
  const browsers = table(given.browsers, (key) => BROWSERS.includes(key as Browser));
  if (!fell || !browsers) return undefined;
  const counts = Object.fromEntries(names.map((name) => [name, given[name]]));
  return { ...(counts as Record<PlayedCount, number>), fell, browsers };
}

/** Several parts of one session: the game server was started again in between. */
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
    add(all.fell, part.fell);
    add(all.browsers, part.browsers);
  }
  return all;
}
