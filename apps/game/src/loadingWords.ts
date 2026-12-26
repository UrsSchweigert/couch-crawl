/** What the game page is waiting for before there is a game to see, in its order. No DOM. */
import type { Wait } from "@couch-crawl/admin/loading";

const SLOW =
  "This takes longer than usual. Check your network connection or VPN, then reload this page.";

/** The same words as in index.html, where they stand before there is a script. */
export const OPENING: Wait = {
  title: "Opening the game",
  text: "One moment.",
  ...{ late: SLOW, patience: 30_000, reload: true },
};
/** Its patience counts from the last bit that came. */
export const FETCHING: Wait = {
  title: "Fetching the dungeon",
  text: "The pictures of the game are on their way. The first time this can take a minute or two.",
  ...{ late: SLOW, patience: 30_000, reload: true },
};
export const LOOKING: Wait = {
  title: "Looking for your session",
  text: "Asking the game server.",
};
export const JOINING: Wait = {
  title: "Joining the party",
  text: "The game server makes room for you.",
  ...{ late: SLOW, patience: 30_000, reload: true },
};

export const COMPUTER =
  "Reload this page. If it happens again, or if this is a tablet or phone, open your link on a laptop or desktop computer.";

export const MISSING =
  "The connection was cut while the game was being fetched. Check your network connection or VPN, then reload this page.";
