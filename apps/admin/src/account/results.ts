/**
 * How far the team got, in words, for the account page and the app: of a session that is over, and
 * the best of those that are kept. Of the team as a whole only (D17). No DOM, so it is tested in Node.
 */
import { BESTS, CASTING_HALL, LAST_HALL, type TeamResult } from "@couch-crawl/protocol";
import type { Booking } from "./api";

export type Row = [name: string, value: string];

export function floorWords(floor: number): string {
  if (floor === 0) return "The surface";
  if (floor === CASTING_HALL) return "The Casting Hall";
  if (floor > LAST_HALL) return `Floor ${floor}, the Old Foundry`;
  return floor === LAST_HALL ? "The Last Hall" : `Floor ${floor} of ${LAST_HALL - 1}`;
}

export function timeWords(minutes: number): string {
  if (minutes < 1) return "Less than a minute";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ");
}

type Bests = Pick<TeamResult, keyof typeof BESTS>;
/** What an older game server has not counted is left out, and so are quests where there were none. */
const bestRows = ({ bosses, quests, secrets, allHands }: Bests): Row[] => [
  ...(bosses === undefined ? [] : [["Bosses beaten", `${bosses} of ${BESTS.bosses}`] as Row]),
  // Only of those who went down there: it is no part of a run.
  ...(allHands === undefined
    ? []
    : [["All four bosses at once", allHands > 0 ? "Beaten" : "Not this time"] as Row]),
  ...(quests === undefined ? [] : [["Quests done", `${quests}`] as Row]),
  ...(secrets === undefined ? [] : [["Secrets found", `${secrets} of ${BESTS.secrets}`] as Row]),
];

export const resultRows = (result: TeamResult): Row[] => [
  ["Won", result.won ? "Yes" : "Not this time"],
  ["Deepest floor", floorWords(result.floor)],
  ...bestRows(result),
  ["Time played", timeWords(result.minutes)],
  ["Players at the same time", `${result.players}`],
];

export const NO_RESULT = "No result: nobody played, or it was not counted.";
export const RESULT_NOTE =
  "Floor, bosses, quests and secrets: the most in one run. Time: all runs together. These are " +
  "figures of the team as a whole, without names. They are kept with this booking for up to " +
  "about 90 days, and deleted with it or with your account.";

/** For the line of a session in a list; empty for one that did not take place. */
export function resultShort({ result }: Pick<Booking, "result">): string {
  if (result === undefined) return "";
  if (result === null) return "No result";
  if (result.won) return "Won";
  return result.floor === 0 ? "The surface" : floorWords(result.floor).replace(/ of .*/, "");
}

export interface Best {
  rows: Row[];
  note: string;
}

/** Undefined until there are two to compare. */
export function bestSoFar(bookings: readonly Pick<Booking, "result">[]): Best | undefined {
  const results = bookings.flatMap(({ result }) => (result ? [result] : []));
  if (results.length < 2) return undefined;
  const most = (name: keyof Bests | "floor"): number | undefined => {
    const known = results.flatMap((result) => result[name] ?? []);
    return known.length > 0 ? Math.max(...known) : undefined;
  };
  const all = {
    ...{ bosses: most("bosses"), allHands: most("allHands") },
    ...{ quests: most("quests"), secrets: most("secrets") },
  };
  return {
    rows: [
      ["Sessions won", `${results.filter(({ won }) => won).length} of ${results.length}`],
      ["Deepest floor", floorWords(most("floor")!)],
      ...bestRows(all as Bests),
    ],
    note: `Floor, bosses, quests and secrets: the most in one run. From the ${results.length} sessions with a result that are still kept.`,
  };
}
