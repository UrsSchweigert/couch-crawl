/** The words in the corner of the game: where the party is and what to do. No DOM. */
import type { Phase, Refusal } from "@couch-crawl/protocol";
import { FINAL_FLOOR } from "@couch-crawl/sim";
import { placeLook } from "./places";

export interface Whereabouts {
  level: number;
  /** Of this floor. */
  boss?: string | undefined;
  exitOpen: boolean;
  /** The party is on its way to another floor. */
  leaving: boolean;
  goingUp?: boolean | undefined;
}

export function placeName(level: number): string {
  if (level === 0) return "The Surface";
  const { name } = placeLook(level);
  return level === FINAL_FLOOR ? name : `${name}, floor ${level}`;
}

export function goal({ level, boss, exitOpen, leaving, goingUp }: Whereabouts): string {
  if (leaving) return goingUp ? "Up the stairs" : "Down the stairs";
  if (level === 0) return "Pick your hero, then click the stairs to go down";
  if (boss && !exitOpen) {
    const who = boss.replace(/^The /, "the ");
    return level === FINAL_FLOOR ? `Beat ${who}` : `Find and beat ${who}`;
  }
  return level === FINAL_FLOOR ? "The run is won" : "Find the stairs down";
}

type Status = "connecting" | "playing" | "disconnected" | Refusal;

const TROUBLE: Record<Exclude<Status, "playing">, string> = {
  connecting: "Connecting to the server",
  disconnected: "The connection is lost. Reload the page to come back.",
  full: "This party is full.",
  outdated: "There is a newer version of the game. Reload the page.",
  locked: "The team lead has locked the session.",
  removed: "The team lead has removed you from the session.",
  ended: "The session has ended.",
};

/** What stands in the way of playing, or soon will; mostly nothing. */
export function notice(
  status: Status | "unreachable",
  phase: Phase | undefined,
  secondsLeft: number | undefined,
): string {
  if (status === "unreachable") return "The game server cannot be reached.";
  if (status !== "playing") return TROUBLE[status];
  const time = sessionEnds(secondsLeft);
  if (phase === "paused") return `Paused by the team lead. ${time}`.trim();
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
