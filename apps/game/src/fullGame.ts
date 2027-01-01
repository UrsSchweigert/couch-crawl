/**
 * What of the app for gamers has to be bought (docs/specs/solo-app.md, "The purchase"). Nothing is for
 * sale in a browser: the app has another file for this (apps/solo/src/instead/fullGame.ts).
 */
import type { World } from "@couch-crawl/sim";

export interface Gate {
  /** It lies over the game. */
  shut: boolean;
  /** Of the game that is being played: told when it shuts, and the way out, false if that failed. */
  ways: { shuts: () => void; leave: () => boolean } | undefined;
  /** The next tick of this run has to be bought first. */
  holds: (world: World) => boolean;
  /** This floor has to be bought first. */
  locks: (level: number) => boolean;
  /** Once per drawn frame: comes and goes. */
  follow: (world: World) => void;
}
export const gate: Gate = {
  shut: false,
  ways: undefined,
  holds: () => false,
  locks: () => false,
  follow: () => {},
};

/** Its part of the settings; `again` shows those anew. */
export const fullGameRows: (again: () => void) => Node[] = () => [];
