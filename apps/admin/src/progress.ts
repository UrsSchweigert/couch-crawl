/**
 * The run against the session's time, as the team lead reads it. No DOM here but in
 * `progressView`, so the words are tested in Node.
 */
import { CASTING_HALL, LAST_HALL, type ProgressState, type VoteCount } from "@couch-crawl/protocol";

/** As in packages/sim (`BOSSES`), which this app does not load; a test holds them together. */
const BOSS_NAMES: Record<number, string> = {
  10: "Old Clapper",
  11: "Mother Morel",
  12: "The Hoarfrost Hog",
  13: "The Lantern King",
  14: "All four bosses",
};
/** Several who fight together, `ALL_BOSSES` in packages/sim. */
export const ALL_BOSSES = 14;
export const bossName = (boss: number): string => BOSS_NAMES[boss] ?? "the boss";

/** Those of a run; the three below are only for who has won it. */
export const FLOORS = LAST_HALL;

/** "Restart from floor 4", as the button for it says. */
export const retryWords = (floor: number): string =>
  `Restart from ${floor === CASTING_HALL ? "the Casting Hall" : `floor ${floor}`}`;

/** What going back to the floor below the last boss beaten brings. */
export const aboutRetry = (floor: number): string =>
  floor > FLOORS ? aboutBelow(floor) : aboutFloor(floor);
const aboutBelow = (floor: number): string =>
  `${retryWords(floor)}: everybody has the class, gear and boons, and the party the gold, ` +
  "from when it went down there. The win over the King stands. The session's time goes on.";
const aboutFloor = (floor: number): string =>
  `Restart from floor ${floor}: everybody has the class, gear and boons, and the party the gold, ` +
  // Down to the last hall there is no way back, so what was found until then is kept as well.
  `from when ${floor === FLOORS ? "it left floor 9 or, before that, from when " : ""}` +
  `${bossName(9 + (floor - 1) / 3)} fell. The session's time goes on.`;

export const BOSS_FLOORS: readonly number[] = [3, 6, 9, LAST_HALL];
/** What a whole run is planned to take, from and to. In seconds. */
export const PLANNED = { from: 90 * 60, to: 120 * 60 } as const;
const PLAN = "90 to 120 minutes";
/** Up to here a run is slow and still fine: three hours of the four that a session has. */
const FINE = 180 * 60;
/** By this much time each floor of a run within the plan is done. */
const FLOOR_SECONDS = PLANNED.to / FLOORS;

/** Seconds used by now: the server's figure, and the time since it was said. */
export const usedNow = (progress: ProgressState & { at: number }, now: number): number =>
  progress.used === 0
    ? 0
    : Math.min(progress.used + Math.floor((now - progress.at) / 1000), progress.limit);

/** "14:30", in the viewer's time zone. */
export const timeOfDay = (iso: string): string =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** "1:05" for an hour and five minutes. */
export const clock = (seconds: number): string =>
  `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}`;

/** What is still between the party and all four bosses. */
const BELOW: Readonly<Record<number, string>> = {
  11: "two floors of the Old Foundry, then ",
  12: "the second floor of the Old Foundry, then ",
};

export function paceLine(progress: ProgressState, used: number): string {
  const { floor, result, limit, since } = progress;
  // The run itself is won: what is down there comes on top, and there is no pace to it.
  if (floor > FLOORS) {
    if (result === 1) return "The run is won, and all four bosses at once are beaten too.";
    const next =
      result === 0
        ? `Now ${BELOW[floor] ?? ""}all four bosses at once.`
        : `The whole party is down. ${retryWords(floor)}, or start a new run.`;
    return `The King is beaten, and that win stands. ${next}`;
  }
  if (result === 1) return "The run is won.";
  if (result === 2) {
    return progress.retry > 0
      ? `The whole party is down. Restart from floor ${progress.retry}, or start a new run.`
      : "The whole party is down. Start a new run to try again.";
  }
  if (used === 0) return `Not started. The run is planned for ${PLAN}.`;
  if (limit < PLANNED.to) return `A trial: it ends before a whole run of ${PLAN} does.`;
  if (since > 0 && limit - since < PLANNED.to) {
    return `This run began with less than 2 hours of the session left: a whole one takes ${PLAN}.`;
  }
  // The pace is that of this run; what it has of the session is what was left when it began.
  const taken = Math.max(used - since, 0);
  // The floor they are on should be done by this time.
  const due = Math.max(floor, 1) * FLOOR_SECONDS;
  if (taken > (due * (limit - since)) / PLANNED.to) {
    return "At this pace the run will not be finished in the session.";
  }
  if (taken <= due) return `On pace for the planned ${PLAN}.`;
  if (taken <= (due * FINE) / PLANNED.to)
    return "Slower than planned, still fine: on course for under 3 hours.";
  return "Slow: more than 3 hours at this pace, but inside the session.";
}

/** How the players' vote on going on below the King stands. */
export const voteLine = ({ yes, voters, needed }: VoteCount): string =>
  `${yes} of ${voters} ${yes === 1 ? "wants" : "want"} to go down, ${needed} needed`;

/** Below the last floor are two more, and one hall. */
export const placeOnTheWay = (floor: number): string =>
  floor > FLOORS
    ? floor === CASTING_HALL
      ? "The Casting Hall"
      : `Floor ${floor}, the Old Foundry`
    : floor === 0
      ? "Not below yet"
      : `Floor ${floor} of ${FLOORS}`;

/** The two bars and the line under them. */
export function progressView(progress: ProgressState, used: number): HTMLElement {
  const div = (className: string, text = ""): HTMLDivElement => {
    const node = document.createElement("div");
    node.className = className;
    node.textContent = text;
    return node;
  };
  const share = (part: number, whole: number): string => `${Math.min(part / whole, 1) * 100}%`;
  type Mark = [at: string, className: string, width?: string];
  const bar = (className: string, filled: string, marks: Mark[]) => {
    const node = div(`bar ${className}`);
    const fill = div("fill");
    fill.style.width = filled;
    node.append(fill);
    for (const [at, kind, width] of marks) {
      const mark = div(kind);
      mark.style.left = at;
      if (width) mark.style.width = width;
      node.append(mark);
    }
    return node;
  };
  const { floor, bosses, result, limit } = progress;
  // The way below the King is on the bar only once the party is there: nobody has to go.
  const below = floor > FLOORS;
  const all = below ? CASTING_HALL : FLOORS;
  const marks = below ? [...BOSS_FLOORS, CASTING_HALL] : BOSS_FLOORS;
  const done = result === 1 ? all : Math.max(floor - 1, 0);
  const where = placeOnTheWay(floor);
  // A trial is over before that.
  const planned = limit >= PLANNED.to;
  const root = div("progress");
  root.append(
    div(
      "label",
      `${where} · ${Math.min(bosses, BOSS_FLOORS.length)} of ${BOSS_FLOORS.length} bosses beaten`,
    ),
    bar(
      "floors",
      share(done, all),
      marks.map((at, i) => [share(at, all), i < bosses ? "boss beaten" : "boss"]),
    ),
    div("label", `Time used ${clock(used)} of ${clock(limit)}`),
    bar(
      "time",
      share(used, limit),
      planned
        ? [[share(PLANNED.from, limit), "planned", share(PLANNED.to - PLANNED.from, limit)]]
        : [],
    ),
  );
  if (planned) {
    const scale = div("scale");
    const label = div("", `planned: ${clock(PLANNED.from)} to ${clock(PLANNED.to)}`);
    label.style.left = share((PLANNED.from + PLANNED.to) / 2, limit);
    scale.append(label);
    root.append(scale);
  }
  root.append(div("pace", paceLine(progress, used)));
  return root;
}
