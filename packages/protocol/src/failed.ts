/**
 * When a session counts as failed through our fault (#129, docs/specs/accounts-booking.md, "A session
 * that failed"). The account service decides, the operator panel gives the reasons in words.
 */

/** The game server could not be reached for so many minutes of the booked time, all together. */
export const FAILED_MINUTES = 30;

/**
 * Why nothing came back by itself although something was wrong.
 *
 * - `maybe`: it may have been `FAILED_MINUTES`, or may not
 * - `unwatched`: nobody looked whether the game server was there
 * - `unseen`: it was away for that long, but nobody is known to have wanted to play then
 * - `ended`: it was away for that long, but the team lead has ended the session
 * - `given`: the operator has given the lead a credit, or entered money paid back, since it began
 * - `money-back`: money has gone back for it, or the payer's bank disputes it
 * - `not-opened`: somebody opened the link, and the session never opened
 * - `game-failed`: the game failed for at least half of the people
 */
export const DOUBTS = [
  ...["maybe", "unwatched", "unseen", "ended", "given"],
  ...["money-back", "not-opened", "game-failed"],
] as const as readonly Doubt[];
export type Doubt =
  | "maybe"
  | "unwatched"
  | "unseen"
  | "ended"
  | "given"
  | "money-back"
  | "not-opened"
  | "game-failed";

/** What the operator is to look at. */
export interface Look {
  doubts: Doubt[];
  /** Whole minutes for which the game server was away: at least, and at most. */
  away?: [least: number, most: number];
  /** For how many people the game failed, of how many. */
  hit?: [failed: number, of: number];
}
