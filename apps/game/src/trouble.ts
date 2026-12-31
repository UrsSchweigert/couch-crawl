/**
 * What stands in the way of being in the session, and what to do about it. No DOM, so it is tested
 * in Node.
 */
import type { Refusal } from "@couch-crawl/protocol";

/** Why a link opens nothing, in the words of the account service (`GET /link/<code>`). */
export const DEAD_LINKS = ["not-found", "link-waiting", "link-cancelled", "link-over"] as const;
/** `link-moved`: somebody was in the session early, and it has got another time since. */
export type DeadLink = (typeof DEAD_LINKS)[number] | "link-moved";

export interface Trouble {
  title: string;
  text: string;
}

const DEAD: Record<DeadLink, Trouble> = {
  "not-found": {
    title: "This link does not work",
    text:
      "There is no session behind it. It may have been copied incompletely, or be an old one. " +
      "Open the whole link from your invitation once more, or ask your team lead for it.",
  },
  "link-waiting": {
    title: "Not confirmed yet",
    text:
      "The time of this session still has to be confirmed. Your team lead can tell you when it is. " +
      "The link stays the same: leave this page open or come back later.",
  },
  "link-moved": {
    title: "This session was moved",
    text: "It has a new time. The link stays the same: reload this page to see when it begins.",
  },
  "link-cancelled": {
    title: "This session does not take place",
    text: "It was cancelled. Ask your team lead whether there is a new one; it has a new link.",
  },
  "link-over": {
    title: "This session is over",
    text:
      "Its time has passed, so there is nothing left to join. " +
      "If your team plays again, your team lead has a new link for you.",
  },
};

export const deadLink = (why: DeadLink): Trouble => DEAD[why];

const REFUSED: Record<Refusal | "unreachable", Trouble> = {
  full: {
    title: "This party is full",
    text: "Every place is taken. Ask your team lead to free one, then reload this page.",
  },
  outdated: {
    title: "The game has been updated",
    text:
      "Reload this page to get the new version. If this message comes back, wait a few minutes " +
      "and reload again.",
  },
  locked: {
    title: "The session is locked",
    text: "Your team lead lets nobody new in. Ask them to unlock it, then reload this page.",
  },
  removed: {
    title: "You were removed",
    text: "Your team lead has removed you from the session. Ask them if that was a mistake.",
  },
  ended: {
    title: "The session has ended",
    text:
      "Thank you for playing. You can close this page. If your team lead opens the session " +
      "again, reload it to come back.",
  },
  hosted: {
    title: "The host is already there",
    text:
      "This link is for one host at a time, and it is open somewhere else. " +
      "Close it there, wait a moment and reload this page.",
  },
  noHost: {
    title: "This is not the host's link",
    text: "It may have been copied incompletely, or the team lead has closed it. Open the whole link that you were sent once more.",
  },
  personal: {
    title: "This link is switched off",
    text:
      "Your team lead lets people in by their personal invitation only. Open the link in the mail " +
      "that was sent to you, or ask your team lead for one.",
  },
  moved: {
    title: "You are playing somewhere else",
    text:
      "Your link has been opened in another tab or on another computer, and your hero is there now. " +
      "You can close this page. To play here instead, reload it.",
  },
  unreachable: {
    title: "The game server does not answer",
    text: "Check your network connection, then reload this page. If that does not help, tell your team lead.",
  },
};

type Status = "connecting" | "playing" | "disconnected" | "gone" | "unreachable" | Refusal;

/** Whether only loading the page again gets the player in; it does not try by itself any more. */
export const outForGood = (status: Status): boolean =>
  status !== "connecting" && status !== "playing" && status !== "disconnected";

/** After this many seconds a drop is no longer a short one. */
const LONG_DROP = 45;

/**
 * Undefined while there is none. `lost`: for how many seconds the connection has been gone; the
 * page is trying to get back all that time. `joined`: they have been in the session before.
 */
export function troubleOf(
  status: Status,
  lost = 0,
  dead: DeadLink = "not-found",
  joined = true,
): Trouble | undefined {
  if (status === "connecting" || status === "playing") return undefined;
  if (status === "gone") return deadLink(dead);
  if (status !== "disconnected") return REFUSED[status];
  if (!joined) {
    return {
      title: "No connection yet",
      text:
        "The game server may still be starting, which can take a few minutes. This page keeps trying " +
        "to let you in. If it takes longer, check your network or VPN, or tell your team lead.",
    };
  }
  if (lost < LONG_DROP) {
    return {
      title: "Connection lost",
      text: "Getting you back in. You need not do anything: your hero stays with the party.",
    };
  }
  return {
    title: "Still no connection",
    text:
      "This page keeps trying, and your hero comes back with you. " +
      "Check your network or VPN. If the others are cut off too, tell your team lead.",
  };
}
