/**
 * Which of the shared files (apps/game/public) the app does without. A list of exceptions on purpose:
 * whatever is new for the game is in the app as well, without a line here (docs/specs/solo-app.md,
 * "One source for content").
 */
import { cpSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { HOST_PAGE } from "../game/src/pages";

/** The pages of the atlas that only a session shows. */
export const SESSION_PAGES: readonly string[] = [HOST_PAGE];

const LEFT_OUT: readonly RegExp[] = [
  // Tells old browsers so; an iPhone new enough for the app runs the game.
  /^able\.js$/,
  // The screen of a team, with its chat and its calls.
  /^screen\.webp$/,
  // Notes on where files come from.
  /\.md$/,
  /\.gitkeep$/,
  // Copies for computers.
  /^assets\/bc7(\/|$)/,
  ...SESSION_PAGES.map((page) => new RegExp(`^assets/(atlas|etc2)/${page}(_n)?\\.`)),
];

/** `file`: below the public folder, with "/" between its parts. */
export const inApp = (file: string): boolean => !LEFT_OUT.some((one) => one.test(file));

/** The shared files that the app has. */
export const appFiles = (from: string): string[] =>
  readdirSync(from, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(from, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter(inApp)
    .sort();

export function copyShared(from: string, to: string): void {
  for (const file of appFiles(from)) cpSync(join(from, file), join(to, file));
}
