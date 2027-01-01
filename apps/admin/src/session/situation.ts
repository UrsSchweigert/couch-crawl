/**
 * What the lead's first screen says and offers, by what the players are in right now. No DOM, so
 * it is tested in Node.
 */
import {
  CASTING_HALL,
  HeroClass,
  LAST_HALL,
  type AdminCommand,
  type LeadHero,
  type LeadState,
} from "@couch-crawl/protocol";
import type { Phase, ProgressState, RosterEntry } from "@couch-crawl/protocol";
import { afterEnding, canReopen } from "../ending";
import type { Room, Tone } from "../look";
import {
  ALL_BOSSES,
  bossName,
  clock,
  paceLine,
  retryWords,
  timeOfDay,
  usedNow,
  voteLine,
} from "../progress";
import type { IconName } from "./icons";

/** Three floors each, then the last hall, whose picture stands for all below it too; a test holds them to packages/sim and the game. */
const ROOMS: readonly Room[] = ["crypt", "moss", "ice", "hall"];
export const PLACE_NAMES = ["The Crypt", "The Mossworks", "The Icehouse", "The Last Hall"] as const;
const placeOf = (floor: number): number =>
  Math.min(Math.floor((Math.max(floor, 1) - 1) / 3), ROOMS.length - 1);

/** As the game calls it; floor 0 has a title of its own. */
const placeAt = (floor: number): string =>
  floor === CASTING_HALL
    ? "The Casting Hall"
    : floor > LAST_HALL
      ? "The Old Foundry"
      : PLACE_NAMES[placeOf(floor)]!;

/** By the number of the ware, as in the game's shop. */
export const WARES = [
  "Barrow Soup",
  "Spare Wick",
  "Mend and Polish",
  "Chalk Note",
  "Spare Cage Key",
  "Door Rubbing",
  "Floor Map",
  "Next Floor's Map",
] as const;

export const CLASS_NAMES: Record<number, string> = {
  [HeroClass.Warrior]: "Warrior",
  [HeroClass.Cleric]: "Cleric",
  [HeroClass.Ranger]: "Ranger",
  [HeroClass.Battlemage]: "Battlemage",
  [HeroClass.Rogue]: "Rogue",
};

/** The row the server sends of a hero, by name. */
export function heroOf(row: LeadHero) {
  const [slot, heroClass, health, delay, done] = row;
  const [, , , , , kills, healing, revives, damageTaken, barrels, explored] = row;
  const stats = { kills, healing, revives, damageTaken, barrels, explored };
  return { slot, heroClass, health, delay, done: done === 1, stats };
}

/** 0 lost, 1 weak, 2 fair, 3 good; undefined while nobody knows. */
export type Signal = 0 | 1 | 2 | 3;
export const signalOf = (delay: number): Signal | undefined =>
  delay < 0 ? undefined : delay <= 100 ? 3 : delay <= 250 ? 2 : 1;

export type SituationKind =
  | "lobby"
  | "exploring"
  | "away"
  | "camp"
  | "boss"
  | "intro"
  | "paused"
  | "wiped"
  | "vote"
  | "won"
  | "ended";

/** One thing to tap: a command to the server, or the way to another screen. */
export type Action = { icon: IconName; words: string; sub: string; tone?: Tone } &
  /**
   * `atOnce`: without the second tap that the command takes elsewhere. `waits`: shown, and not to be
   * tapped yet.
   */
  (
    | { command: AdminCommand; slot?: number; atOnce?: boolean; waits?: boolean }
    | { screen: string }
    | { leave: true }
  );

export interface Situation {
  kind: SituationKind;
  room: Room;
  title: string;
  sub: string;
  /** The large button. */
  main: Action;
  /** Beside or below it. */
  others: Action[];
}

export interface Known {
  phase: Phase;
  /** The booked start, as ISO time, while it lies ahead. */
  begins?: string | undefined;
  /** Players only, without a host. */
  roster: readonly RosterEntry[];
  progress: (ProgressState & { at: number }) | undefined;
  lead: LeadState | undefined;
  seats: number;
  endsAt: number | undefined;
  now: number;
}

const many = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;
/** "0:42" */
export const seconds = (n: number): string =>
  `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;

const PAUSE: Action = {
  ...{ icon: "pause", words: "Pause", sub: "Stops the dungeon for everybody" },
  command: "pause",
};
const CHRONICLE: Action = {
  ...{ icon: "book", words: "See the chronicle", sub: "Awards and statistics of the run" },
  screen: "chronicle",
};
const SKIP: Action = {
  ...{ icon: "play", words: "Skip the introduction", sub: "For everybody, at once" },
  command: "skip",
};
const NEW_RUN: Action = {
  ...{ icon: "play", words: "New run", sub: "From the first floor again" },
  command: "restart",
};

/** The floor the party is on; from an older server the lowest it has reached. */
export const floorOf = ({ lead, progress }: Pick<Known, "lead" | "progress">): number =>
  lead?.level ?? progress?.floor ?? 0;

export function situation(known: Known): Situation {
  const { phase, roster, progress, lead, seats, endsAt, now } = known;
  const floor = floorOf(known);
  const place = placeOf(floor);
  const room = ROOMS[place]!;
  const here = roster.filter(({ away }) => !away).length;

  if (phase === "ended") {
    const again = canReopen(endsAt, now);
    const chronicle = lead && lead.heroes.length > 0 ? [CHRONICLE] : [];
    const leave: Action = {
      ...{ icon: "leave", words: "Leave", sub: "Back to where you came from" },
      leave: true,
    };
    const open: Action = {
      ...{ icon: "key", words: "Open it again", sub: "Everybody meets in the village" },
      ...{ command: "restart", atOnce: true },
    };
    const [main, ...others] = [...(again ? [open] : []), ...chronicle, leave];
    const title = "The session has ended";
    return {
      kind: "ended",
      room: "crypt",
      title,
      sub: afterEnding(endsAt, now),
      main: main!,
      others,
    };
  }

  if (phase === "lobby") {
    const { begins } = known;
    const from = begins === undefined ? undefined : timeOfDay(begins);
    const start: Action = {
      ...{ icon: "play", words: "Start the run" },
      sub: from === undefined ? "Everybody goes down together" : `From ${from} on`,
      ...{ tone: "emerald", command: "start", waits: from !== undefined },
    };
    const free = Math.max(seats - roster.length, 0);
    const invite: Action = {
      ...{ icon: "mail", words: "Invite players", screen: "setup/link" },
      sub: free === 0 ? "All seats are taken" : `${many(free, "seat is", "seats are")} free`,
    };
    return {
      ...{ kind: "lobby", room: "crypt" },
      sub:
        from === undefined
          ? "In the village, not started"
          : `In the village. The session begins at ${from}`,
      title:
        here === 0 ? "Nobody is here yet" : `${here} of ${seats} ${here === 1 ? "is" : "are"} here`,
      ...(roster.length > 0
        ? { main: start, others: [invite] }
        : { main: invite, others: [start] }),
    };
  }

  const below = floor > LAST_HALL;
  if (phase === "over" && lead?.vote) {
    return {
      ...{ kind: "vote", room, title: "The King is beaten. One more shift?" },
      sub: `${voteLine(lead.vote)} · ${seconds(lead.vote.seconds)} left`,
      main: {
        ...PAUSE,
        sub: "Your players vote on going down to all four bosses. Holds the vote",
      },
      others: [CHRONICLE, NEW_RUN],
    };
  }
  if (phase === "over" && progress?.result === 1 && below) {
    return {
      ...{ kind: "won", room, title: "All four bosses are beaten" },
      sub: lead ? `The King, then all four at once, in ${clock(lead.seconds)}` : "All in one run",
      main: CHRONICLE,
      others: [NEW_RUN],
    };
  }
  if (phase === "over" && progress?.result === 1) {
    return {
      ...{ kind: "won", room: "hall", title: "The King is beaten" },
      sub: lead ? `All ten floors in ${clock(lead.seconds)}` : "All ten floors in one run",
      main: CHRONICLE,
      others: [NEW_RUN],
    };
  }
  if (phase === "over") {
    const back = progress?.retry ?? 0;
    const left = endsAt === undefined ? 0 : Math.max(0, Math.floor((endsAt - now) / 1000));
    const retry: Action = {
      ...{ icon: "stairs", words: retryWords(back), command: "retry" },
      sub: "With class, gear and gold from before",
    };
    return {
      ...{ kind: "wiped", room, title: "Everybody is down" },
      sub:
        (below ? "The win over the King stands. " : "") +
        (left > 0 ? `${clock(left)} of your session left` : "The run is over"),
      main: back > 0 ? retry : NEW_RUN,
      others: [...(back > 0 ? [NEW_RUN] : []), CHRONICLE],
    };
  }
  if (phase === "paused") {
    return {
      ...{ kind: "paused", room, title: "Paused" },
      sub: lead?.vote
        ? `The vote waits: ${voteLine(lead.vote)}`
        : "The dungeon stands still for everybody",
      main: {
        ...{ icon: "play", words: "Resume", sub: "The dungeon goes on" },
        ...{ tone: "emerald", command: "resume" },
      },
      others: progress?.intro ? [SKIP] : [],
    };
  }

  if (progress?.intro) {
    return {
      ...{ kind: "intro", room, title: bossName(progress.intro) },
      sub: "Your players are watching the introduction",
      main: SKIP,
      others: [PAUSE],
    };
  }
  if (lead && lead.camp > 0) {
    return {
      ...{ kind: "camp", room, title: lead.shop ? "The merchant" : "Choosing boons" },
      sub: `Down to ${floor === CASTING_HALL ? "the Casting Hall" : `floor ${floor}`} in ${seconds(lead.camp)} at the latest`,
      main: { ...PAUSE, sub: "Holds the countdown" },
      others: [],
    };
  }
  if (lead && lead.boss > 0) {
    const all4 = lead.boss === ALL_BOSSES;
    const down = lead.heroes.filter(([, , health]) => health === 0).length;
    const all = lead.heroes.length;
    const fallen =
      down === 0 ? "nobody is down" : `${down} of ${all} ${down === 1 ? "is" : "are"} down`;
    const left = progress?.target === lead.boss ? progress.left : 0;
    const mercy: Action = {
      ...{ icon: "sun", words: "Divine intervention", tone: "ruby", command: "intervene" },
      sub: `A quarter off ${all4 ? "all four" : "the boss"} · ${left} left`,
    };
    return {
      ...{ kind: "boss", room, title: bossName(lead.boss) },
      sub: `${lead.bossHealth} % of ${all4 ? "their" : "its"} health left, ${fallen}`,
      main: left > 0 ? mercy : PAUSE,
      others: left > 0 ? [PAUSE] : [],
    };
  }
  const gone = roster.filter(({ away, bot }) => away && !bot);
  const pace = progress ? paceLine(progress, usedNow(progress, now)) : "";
  if (gone.length > 0) {
    const [first] = gone;
    return {
      ...{ kind: "away", room },
      title: gone.length === 1 ? `${first!.name} is away` : `${gone.length} players are away`,
      sub: `${floor === 0 ? "On the surface" : `In ${placeAt(floor).replace("The", "the")}`}. Their ${gone.length === 1 ? "hero waits" : "heroes wait"}`,
      main: {
        ...{ icon: "bot", words: "Let a bot play", sub: `For ${first!.name}, until they are back` },
        ...{ command: "bot", slot: first!.slot },
      },
      others: [PAUSE],
    };
  }
  return {
    kind: "exploring",
    room,
    // Floor 0, as the game calls it: heroes are chosen there, and the stairs lead down.
    title: floor === 0 ? "The Surface" : placeAt(floor),
    sub: floor === 0 ? "Before the first floor, at the stairs down" : pace,
    main: PAUSE,
    others: [],
  };
}

/**
 * What run the chronicle is of. After the end that is the one on the final screen of the players: a
 * run that was won, even if another one was begun after it.
 */
export const chronicleOf = (phase: Phase): string =>
  ({
    lobby: "The run has not started",
    running: "This run, so far",
    paused: "This run, so far",
    over: "The whole run",
    ended: "The run on your players' final screen",
  })[phase];

/** How the connections are, and for whom a bot plays; `bad`: something the lead may want to see to. */
export function connectionNote(
  roster: readonly RosterEntry[],
  lead: LeadState | undefined,
): { words: string; signal: Signal; bad: boolean } | undefined {
  if (!lead || roster.length === 0) return undefined;
  const delays = new Map(lead.heroes.map(([slot, , , delay]) => [slot, delay]));
  const words: string[] = [];
  const lost = roster.filter(({ away }) => away);
  const weak = roster.filter(({ slot, away }) => !away && signalOf(delays.get(slot) ?? -1) === 1);
  const names = (of: readonly RosterEntry[]): string =>
    of.length <= 2 ? of.map(({ name }) => name).join(" and ") : `${of.length} players`;
  if (lost.length) words.push(`${names(lost)} ${lost.length === 1 ? "is" : "are"} away`);
  if (weak.length === 1) words.push(`${weak[0]!.name}'s connection is weak`);
  if (weak.length > 1) words.push(`${names(weak)} have weak connections`);
  const bots = roster.filter(({ bot }) => bot);
  if (bots.length) words.push(`${names(bots)}: a bot plays`);
  if (words.length > 0) {
    const bad = lost.length + weak.length > 0;
    return { words: words.join(" · "), signal: lost.length ? 0 : weak.length ? 1 : 3, bad };
  }
  const known = roster.every(({ slot }) => (delays.get(slot) ?? -1) >= 0);
  if (!known) return undefined;
  return { words: "Everybody has a good connection", signal: 3, bad: false };
}

/** "Bought so far: Spare Wick, Mend and Polish for Ada"; empty when nothing was. */
export function boughtLine({ bought }: LeadState, nameOf: (slot: number) => string): string {
  if (bought.length === 0) return "";
  const things = bought.map(
    ([ware, target]) =>
      `${WARES[ware] ?? "something"}${target < 0 ? "" : ` for ${nameOf(target)}`}`,
  );
  return `Bought so far: ${things.join(", ")}`;
}

export type StatName = keyof ReturnType<typeof heroOf>["stats"];
const AWARDS: readonly { stat: StatName; icon: IconName; words: string }[] = [
  { stat: "kills", icon: "sword", words: "Most fiends" },
  { stat: "healing", icon: "heart", words: "Most healing" },
  { stat: "revives", icon: "bring", words: "Most helped up" },
  { stat: "explored", icon: "map", words: "Explorer" },
  { stat: "damageTaken", icon: "shield", words: "Took the most" },
  { stat: "barrels", icon: "barrel", words: "Most barrels" },
];

/** Up to three, for different heroes as long as there are some; nobody gets one for nothing. */
export function leaders(
  lead: LeadState,
): { slot: number; value: number; award: (typeof AWARDS)[number] }[] {
  const heroes = lead.heroes.map(heroOf);
  const best = AWARDS.flatMap((award) => {
    const top = [...heroes].sort((a, b) => b.stats[award.stat] - a.stats[award.stat])[0];
    const value = top?.stats[award.stat] ?? 0;
    return top && value > 0 ? [{ slot: top.slot, value, award }] : [];
  });
  const fresh = best.filter(({ slot }, i) => best.findIndex((b) => b.slot === slot) === i);
  return [...fresh, ...best.filter((b) => !fresh.includes(b))].slice(0, 3);
}
