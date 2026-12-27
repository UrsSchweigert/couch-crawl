/**
 * Crash-free stays (docs/specs/reports.md). One person's stay in one booked or test session is one
 * unit; it is crash-free if the game did not fail for them. The page says that it failed, the game
 * server counts, the account service adds up. Of a failure only its kind, the version and the family
 * of browser are kept; its text goes to the game server's log and nowhere else.
 */
import { MAX_NAME_LENGTH } from "./messages";
import { BROWSERS, type Browser } from "./played";

/**
 * What the page notices. `start`: the game could not start. `error`: an uncaught error stopped it.
 * `graphics`: the picture was lost and did not come back. `out`: cut off for more than a minute for
 * a reason on our side.
 */
export const PAGE_FAILURES = ["start", "error", "graphics", "out"] as const;
export type PageFailure = (typeof PAGE_FAILURES)[number];
/**
 * What the game server notices itself. `crash`: it fell over, or the session did. `restart`: it was
 * stopped and started again. `stall`: it stood still, which alone makes no stay a failed one.
 */
export const FAILURES = [...PAGE_FAILURES, "crash", "restart", "stall"] as const;
export type FailureKind = (typeof FAILURES)[number];

/** The gate: more than so many percent, over at least so many stays. */
export const CRASH_FREE_GOAL = { percent: 99, stays: 100 } as const;

/** One failure; the server's own are one for everybody they hit. */
export interface Failure {
  /** The full hour, so that it says little about anybody. */
  at: string;
  kind: FailureKind;
  version: string;
  /** Missing for the server's own, and where one player was alone. */
  browser?: Browser;
  /** How many people it hit. */
  n: number;
}

/** Of one session. */
export interface StayCounts {
  /** Of the game server. */
  version: string;
  n: number;
  /** Stays that were not crash-free. */
  failed: number;
  /** Times the game server fell over, and stood still, with somebody in the session. */
  crashes: number;
  stalls: number;
  /** People hit, by kind. */
  kinds: Partial<Record<FailureKind, number>>;
  /** The latest, the oldest first. */
  latest: Failure[];
}

export const MAX_STAYS = 100;
export const MAX_LATEST = 40;
/** Of any one count: more is refused (`decodeStays`). */
export const MAX_TIMES = 10_000;

/** A release such as "v0.1.32", the first characters of a commit, or "dev". */
const VERSION = /^(v\d{1,4}\.\d{1,4}\.\d{1,4}|[0-9a-f]{7}|dev)$/;
export const isVersion = (value: unknown): value is string =>
  typeof value === "string" && VERSION.test(value);
/** From what a build was told; anything else is a build of nobody knows what. */
export const versionOf = (built: string | undefined): string => (isVersion(built) ? built : "dev");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const within = (n: unknown, max: number, min = 0): n is number =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

function decodeOne(value: unknown): Failure | undefined {
  if (!isRecord(value)) return undefined;
  const { at, version, n } = value;
  const kind = FAILURES.find((known) => known === value.kind);
  const browser = BROWSERS.find((known) => known === value.browser);
  if (typeof at !== "string" || !/^20\d\d-\d\d-\d\dT\d\d:00:00\.000Z$/.test(at)) return undefined;
  if (!kind || Number.isNaN(Date.parse(at)) || !isVersion(version)) return undefined;
  if (!within(n, MAX_STAYS, 1) || (value.browser !== undefined && !browser)) return undefined;
  return { at, kind, version, ...(browser ? { browser } : {}), n };
}

/** Undefined unless everything in it is right. */
export function decodeStays(value: unknown): StayCounts | undefined {
  if (!isRecord(value) || !isRecord(value.kinds) || !Array.isArray(value.latest)) return undefined;
  const { version, n, failed, crashes, stalls } = value;
  if (!isVersion(version) || !within(n, MAX_STAYS) || !within(failed, n)) return undefined;
  if (!within(crashes, MAX_TIMES) || !within(stalls, MAX_TIMES)) return undefined;
  const kinds = Object.entries(value.kinds);
  const known = kinds.every(
    ([kind, times]) => FAILURES.includes(kind as FailureKind) && within(times, MAX_TIMES),
  );
  if (!known || value.latest.length > MAX_LATEST) return undefined;
  const latest = value.latest.map(decodeOne);
  if (!latest.every((one) => one !== undefined)) return undefined;
  return { version, n, failed, crashes, stalls, kinds: Object.fromEntries(kinds), latest };
}

/** What a page says, over its connection or, if the game could not start, by `POST`. */
export interface FailureMessage {
  type: "failure";
  /** Made up by the page for this failure alone: said twice, it is known to be the same. */
  id: string;
  kind: PageFailure;
  version: string;
  /** The error's words and its places in our files, for the log; both may be empty. */
  text: string;
  place: string;
}
export const MAX_FAILURE_BYTES = 2048;
const MAX_TEXT = 200;
/** What is looked at: whoever sends more must not cost us more. */
const MAX_HEARD = 300;
const MAX_STACK = 8000;
const MAX_PLACES = 5;

/**
 * Undefined for anything else. Text and place are cut, but as they came: `cleanWords` and `placesIn`
 * are for those that are news, since anybody can send the same thing again and again.
 */
export function decodeFailure(text: string): FailureMessage | undefined {
  if (text.length > MAX_FAILURE_BYTES) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(value) || value.type !== "failure") return undefined;
  const { id, version } = value;
  const kind = PAGE_FAILURES.find((known) => known === value.kind);
  if (!kind || !isVersion(version) || typeof id !== "string" || !/^[0-9a-f]{16}$/.test(id)) {
    return undefined;
  }
  const said = typeof value.text === "string" ? cut(value.text, MAX_HEARD) : "";
  const place = typeof value.place === "string" ? value.place.slice(0, 2 * MAX_HEARD) : "";
  return { type: "failure", id, kind, version, text: said, place };
}

/** At a space, and well before the end: half a name or half a code would not be known as one. */
function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const end = text.lastIndexOf(" ", max - MAX_NAME_LENGTH - 1);
  return end < 0 ? "" : text.slice(0, end);
}

/**
 * An error's words without what could be about somebody: links, addresses, tokens, codes, names and
 * whatever was quoted. One line, and not long. Whatever the text, the time it takes grows only with
 * its length, which is limited first.
 */
export function cleanWords(text: string, names: readonly string[] = []): string {
  let words = cut(
    cut(text, 10 * MAX_HEARD)
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\s]+/g, " "),
    MAX_HEARD,
  );
  // The browser quotes the data that it could not read: from the first mark to the last.
  const [first, last] = [words.search(/["`“”]/), words.search(/["`“”][^"`“”]*$/)];
  if (first >= 0)
    words = `${words.slice(0, first)}[text]${last > first ? words.slice(last + 1) : ""}`;
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    if (name.trim().length < 2) continue;
    const literal = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    words = words.replace(
      new RegExp(`(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`, "giu"),
      "[name]",
    );
    // The page may have cut the text in the middle of a name of several words.
    const parts = name.trim().toLowerCase().split(/\s+/);
    for (let n = parts.length - 1; n > 0; n--) {
      const start = ` ${parts.slice(0, n).join(" ")}`;
      if (!words.toLowerCase().endsWith(start)) continue;
      words = `${words.slice(0, -start.length)} [name]`;
      break;
    }
  }
  // The name of a property says what is missing; anything else in quotes may be data.
  words = words.replace(/'([^']*)'/g, (all, inner: string) =>
    /^[\w$.]{1,40}$/.test(inner) ? all : "[text]",
  );
  return cut(words.split(" ").map(cleanWord).join(" ").trim(), MAX_TEXT);
}

function cleanWord(word: string): string {
  if (word.includes("://") || /[?#&][\w.-]+=/.test(word)) return "[link]";
  if (/[^@]@[^@]/.test(word)) return "[address]";
  return word
    .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, "[address]")
    .replace(/\b[A-HJ-NP-Z2-9]{8}\b/g, "[code]")
    .replace(/[\w-]{12,}/g, (run) => (run.length >= 32 || /\d/.test(run) ? "[token]" : run))
    .replace(/\d{6,}/g, "[number]");
}

/** The places in our files that a stack names, the innermost first: "main-Bx1.js:1:2345". */
export function placesIn(stack: string): string {
  const found: string[] = [];
  for (const word of stack.slice(0, MAX_STACK).split(/[\s()]+/)) {
    const at = /:\d{1,7}:\d{1,7}$/.exec(word);
    if (!at) continue;
    // Without what follows the address, and without the way to the file.
    const file = word.slice(0, at.index).split("?")[0]!.split(/[/@]/).at(-1)!;
    if (file.length <= 60 && /^[\w.-]+\.m?[jt]s$/.test(file)) found.push(file + at[0]);
    if (found.length === MAX_PLACES) break;
  }
  return found.join(" < ");
}
