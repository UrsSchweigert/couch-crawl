/** The words of the end screen. No DOM, so they are tested in Node. */
import type { RunSummary } from "@couch-crawl/protocol";
import { CASTING_HALL, FINAL_FLOOR, FIRST_STAFF, LAST_FLOOR, Quest } from "@couch-crawl/sim";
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

type Outcome = Pick<RunSummary, "won" | "floor" | "bosses">;
/** The party has gone on below the King and has beaten all four at once. */
const allHands = ({ won, floor, bosses }: Outcome): boolean =>
  won && floor === CASTING_HALL && bosses > BOSS_NAMES.length;
/** Or it has fallen there, on the way or in the hall. */
export const fellBelow = (run: Outcome): boolean =>
  run.won && run.floor > FINAL_FLOOR && !allHands(run);

/** The button, and what the team lead has for the same. */
export const retryWords = (floor: number): string =>
  `Restart from ${floor === CASTING_HALL ? "the Casting Hall" : `floor ${floor}`}`;

const belowName = (floor: number): string =>
  floor === CASTING_HALL ? "the Casting Hall" : "the Old Foundry";

/** What can come next, for players who wait for the team lead. */
export const whatNext = (run: Outcome): string =>
  SOLO_APP
    ? ""
    : fellBelow(run)
      ? `Your team lead can restart from ${belowName(run.floor)}, or start a new run.`
      : nextRun(run);
const nextRun = ({ won, bosses }: Outcome): string =>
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

/** The vote on going on below the King, as the player sees it. */
export interface Vote {
  /** The names of those who want to. */
  yes: readonly string[];
  needed: number;
  voters: number;
  /** What this player has said: 1 down, 0 not today, -1 nothing yet. */
  own: number;
  /** Until the vote is over, and until the session is. */
  seconds: number;
  left: number | undefined;
  paused: boolean;
  /** The host has no hero and no vote. */
  host: boolean;
}

/** The offer on the end screen. */
export interface OfferScreen {
  title: string;
  text: string;
  /** How long the session still runs, and how the vote stands; empty where one plays alone. */
  time: string;
  count: string;
  /** By the second. */
  clock: string;
  /** The button for down, then the other; none for who has no vote. `chosen`: of a vote only. */
  ways: { yes: boolean; words: string; chosen?: boolean; able: boolean }[];
}

const listed = (names: readonly string[]): string =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

function hoursLeft(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const [h, min] = [Math.floor(minutes / 60), minutes % 60];
  return [h && `${h} h`, min && `${min} min`].filter(Boolean).join(" ");
}

/** Without a `vote`: for one who plays alone, whose one press decides. */
export function offerScreen(vote?: Vote): OfferScreen {
  const about = {
    title: "One more shift?",
    text:
      "Two floors through the Old Foundry, then all four of them at once in the Casting Hall. " +
      "Very hard: almost nobody beats it. About 50 minutes.",
  };
  if (SOLO_APP || !vote) {
    const ways = [
      { yes: true, words: "Go down", able: true },
      { yes: false, words: "End here", able: true },
    ];
    return { ...about, time: "", count: "", clock: "", ways };
  }
  const { yes, needed, voters, own, seconds, left, paused, host } = vote;
  const wants =
    yes.length === 0 ? "" : `${listed(yes)} ${yes.length === 1 ? "wants" : "want"} to: `;
  return {
    ...about,
    time: left === undefined ? "" : `Your session still runs for ${hoursLeft(left)}.`,
    count: `Who wants to go down? ${wants}${yes.length} of ${voters}, ${needed} needed.`,
    clock: paused
      ? "Paused by the team lead: the vote waits."
      : `The vote ends in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}.`,
    ways: host
      ? []
      : [
          { yes: true, words: "Go down", chosen: own === 1, able: !paused },
          { yes: false, words: "Not today", chosen: own === 0, able: !paused },
        ],
  };
}

/** `stopped`: the session ended before the run was won or lost. */
export function endScreen(summary: RunSummary, stopped = false): EndScreen {
  const { won, floor, bosses, seconds, beaten, revives, awards, quests } = summary;
  const fallen = BOSS_NAMES.slice(0, bosses);
  const card = won && quests.some(([quest, done, of]) => quest === Quest.Card && done === of);
  const minutes = Math.floor(seconds / 60);
  const [fell, hands] = [fellBelow(summary), allHands(summary)];
  const inHall = floor === CASTING_HALL;
  const fallenBelow = inHall ? "handsWiped" : "foundryWiped";
  const ending = hands ? "hands" : fell ? fallenBelow : won ? "won" : "wiped";
  return {
    title: stopped
      ? SOLO_APP
        ? ""
        : "The session has ended"
      : hands
        ? "All Hands: beaten"
        : fell
          ? `You fell in ${belowName(floor)}. Your win stands.`
          : won
            ? "You did it: the dungeon is yours"
            : "The party is down",
    story: stopped
      ? "This is how far you came together."
      : storyLine(ending).text + (card && ending === "won" ? ` ${storyLine("wonCard").text}` : ""),
    reward: won ? summary.reward : undefined,
    lines: [
      won
        ? `All ${LAST_FLOOR} floors and the Lantern King in one run` +
          (hands
            ? ", then all four bosses at once"
            : fell
              ? `, then down to ${inHall ? belowName(floor) : `floor ${floor}`}`
              : "")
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
