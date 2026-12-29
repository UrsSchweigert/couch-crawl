/** The words of the loading screen, for an app that has everything with it. */
import type * as Game from "../../../game/src/loadingWords";

const SLOW = "This takes longer than usual. Close the app and open it again.";
const patience = 30_000;

/** The same words as in index.html, where they stand before there is a script. */
export const OPENING: typeof Game.OPENING = {
  title: "Opening the game",
  text: "One moment.",
  ...{ late: SLOW, patience, reload: true },
};
export const FETCHING: typeof Game.FETCHING = {
  title: "Lighting the lamps",
  text: "The dungeon is almost ready.",
  ...{ late: SLOW, patience, reload: true },
};
/** Never said: nobody joins anything here. */
export const JOINING: typeof Game.JOINING = OPENING;
export const COMPUTER: string =
  "Close the app and open it again. If it happens again, restart your device.";
export const MISSING: string = `A part of the game could not be read. ${COMPUTER}`;
