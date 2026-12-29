/** The words of the end screen. No DOM, so they are tested in Node. */
import type { RunSummary } from "@couch-crawl/protocol";
import { FINAL_FLOOR, FIRST_STAFF, LAST_FLOOR, Quest } from "@couch-crawl/sim";
import { SOLO_APP } from "./soloApp";
import { storyLine } from "./storyText";

export const BOSS_NAMES = [
  "Old Clapper",
  "Mother Morel",
  "the Hoarfrost Hog",
  "the Lantern King",
] as const;

const some = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;

/** By the number of the award (`AWARDS` in packages/sim): its name and what it is for. */
const AWARDS: readonly (readonly [name: string, reason: (n: number) => string])[] = [
  ["Lifesaver", (n) => `helped up ${some(n, "teammate", "teammates")}`],
  ["Medic", (n) => `gave back ${n} health`],
  ["Bulwark", (n) => `took ${n} damage for the team`],
  ["Pest control", (n) => `beat ${some(n, "fiend", "fiends")}`],
  ["Demolition", (n) => `broke ${some(n, "barrel or crate", "barrels and crates")}`],
  ["Trailblazer", (n) => `found ${n} squares of the map`],
  ["Good company", () => "was there"],
];

/** By the number of the quest. */
const QUEST_RESULTS = ["Prisoners freed", "Sealed doors"] as const;

/** A line for each quest, and one for all of the King's Staff. */
function questLines(quests: RunSummary["quests"]): string[] {
  const line = (name: string, done: number, total: number): string =>
    `${name}: ${done} of ${total}`;
  const staff = quests.filter(([quest]) => quest >= FIRST_STAFF);
  const favours = staff.filter(([, done, total]) => done === total).length;
  return [
    ...quests
      .filter(([quest]) => quest < FIRST_STAFF)
      .map(([quest, done, total]) => line(QUEST_RESULTS[quest]!, done, total)),
    ...(staff.length > 0 ? [line("Favours done", favours, staff.length)] : []),
  ];
}

export interface EndScreen {
  title: string;
  /** How the story ends. */
  story: string;
  /** What the team lead has promised; only after a win. */
  reward: string | undefined;
  lines: string[];
  awards: { slot: number; name: string; reason: string }[];
}

/** What can come next, for players who wait for the team lead. */
export const whatNext = ({ won, bosses }: Pick<RunSummary, "won" | "bosses">): string =>
  SOLO_APP
    ? ""
    : won || bosses === 0
      ? "Your team lead can start a new run."
      : "Your team lead can restart below the last boss you beat, or start a new run.";

/**
 * Whether the line with the website's address stands under it: once it is the end, not when a party
 * has just lost and may try again. Not for the host, who plays with other people's teams.
 */
export const namesWebsite = (
  won: boolean,
  { ended, allowed, host }: { ended: boolean; allowed: boolean; host: boolean },
): boolean => !SOLO_APP && (won || ended) && allowed && !host;

/** `stopped`: the session ended before the run was won or lost. */
export function endScreen(summary: RunSummary, stopped = false): EndScreen {
  const { won, floor, bosses, seconds, beaten, revives, awards, quests } = summary;
  const fallen = BOSS_NAMES.slice(0, bosses);
  const card = won && quests.some(([quest, done, of]) => quest === Quest.Card && done === of);
  const minutes = Math.floor(seconds / 60);
  return {
    title: stopped
      ? SOLO_APP
        ? ""
        : "The session has ended"
      : won
        ? "You did it: the dungeon is yours"
        : "The party is down",
    story: stopped
      ? "This is how far you came together."
      : storyLine(won ? "won" : "wiped").text + (card ? ` ${storyLine("wonCard").text}` : ""),
    reward: won ? summary.reward : undefined,
    lines: [
      won
        ? `All ${LAST_FLOOR} floors and the Lantern King in one run`
        : floor === FINAL_FLOOR
          ? "Reached the hall of the Lantern King"
          : `Reached floor ${floor} of ${LAST_FLOOR}`,
      fallen.length > 0 ? `Beaten: ${fallen.join(", ")}` : "No boss beaten yet",
      `Time ${minutes}:${String(seconds % 60).padStart(2, "0")}`,
      `${some(beaten, "fiend", "fiends")} beaten, ${some(revives, "hero", "heroes")} helped up`,
      ...questLines(quests),
    ],
    awards: awards.map(([slot, award, value]) => {
      const [name, reason] = AWARDS[award] ?? AWARDS.at(-1)!;
      return { slot, name, reason: reason(value) };
    }),
  };
}
