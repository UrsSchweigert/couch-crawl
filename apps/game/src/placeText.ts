/** The words in the corner of the game: where the party is and what to do. No DOM. */
import type { Phase } from "@couch-crawl/protocol";
import { CASTING_HALL, isHall } from "@couch-crawl/sim";
import { say } from "./keymap";
import { placeLook } from "./places";
import { SOLO_APP } from "./soloApp";

export interface Whereabouts {
  level: number;
  /** Of this floor. */
  boss?: string | undefined;
  exitOpen: boolean;
  /** The party is on its way to another floor. */
  leaving: boolean;
  goingUp?: boolean | undefined;
  /** This is the screen of the host, who has no hero. */
  host?: boolean | undefined;
  /** The team rests between two floors. The host sees no panel for it. */
  resting?: boolean | undefined;
}

export function placeName(level: number): string {
  if (level === 0) return "The Surface";
  const { name } = placeLook(level);
  return isHall(level) ? name : `${name}, floor ${level}`;
}

export function goal({
  level,
  boss,
  exitOpen,
  leaving,
  goingUp,
  host,
  resting,
}: Whereabouts): string {
  if (leaving) return goingUp ? "Up the stairs" : "Down the stairs";
  if (!SOLO_APP && host && resting)
    return "The team rests and picks its rewards. It goes on in a moment";
  if (!SOLO_APP && host) return "You are the host: walk along and talk to everybody";
  if (level === 0) return say("Pick your hero, then click the stairs to go down");
  if (level === CASTING_HALL && !exitOpen) return "Beat all four of them";
  if (boss && !exitOpen) {
    const who = boss.replace(/^The /, "the ");
    return isHall(level) ? `Beat ${who}` : `Find and beat ${who}`;
  }
  return isHall(level) ? "The run is won" : "Find the stairs down";
}

/** What a player in the session has to know; mostly nothing. Who is not in it: `trouble.ts`. */
export function notice(
  status: string,
  phase: Phase | undefined,
  secondsLeft: number | undefined,
  /** The booked start, as ISO time, while it lies ahead. */
  begins?: string,
): string {
  if (SOLO_APP) return "";
  if (status === "connecting") return "Connecting to the server";
  if (status !== "playing") return "";
  const time = sessionEnds(secondsLeft);
  if (phase === "paused") return `Paused by the team lead. ${time}`.trim();
  if (phase === "lobby" && begins !== undefined) {
    const at = new Date(begins).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    return `You are early: the session begins at ${at}.`;
  }
  if (phase === "lobby") return `Waiting for the team lead to start. ${time}`.trim();
  return time;
}

/** In the last ten minutes. */
function sessionEnds(secondsLeft: number | undefined): string {
  if (secondsLeft === undefined || secondsLeft > 600) return "";
  return secondsLeft > 60
    ? `The session ends in ${Math.ceil(secondsLeft / 60)} minutes.`
    : `The session ends in ${secondsLeft} seconds.`;
}

/** How long the words in the corner stay after the last change. */
export const CORNER_MS = 30_000;

/** What is told in the corner: whenever one of these changes, it shows again. */
export interface CornerNews {
  /** Tells one floor from another, also in a new run. */
  seed: number;
  goal: string;
  quests: readonly string[];
  /** Of the secrets: which are found, the bosses beaten, and whether the map gives this one away. */
  found: number;
  beaten: number;
  hint: boolean;
  /** A ring of light waits for the party: the call to it stays, for those who are elsewhere. */
  ring: boolean;
  /** The boon of a shrine that runs, without its clock: that alone is no news. */
  boon: number;
  /** The camp screen covers the floor: when it goes, the floor is new to the player. */
  camp: boolean;
}

/** Fades the corner out when nothing in it has changed for a while. */
export class CornerClock {
  private last = "";
  private left = CORNER_MS;

  /** Once per drawn frame, `ms` after the last one. True while the words show. */
  shows(news: CornerNews, ms: number): boolean {
    const { seed, goal, quests, found, beaten, hint, ring, boon, camp } = news;
    const key = JSON.stringify([seed, goal, quests, found, beaten, hint, ring, boon, camp]);
    this.left = key === this.last && !ring ? Math.max(this.left - ms, 0) : CORNER_MS;
    this.last = key;
    return this.left > 0;
  }
}
