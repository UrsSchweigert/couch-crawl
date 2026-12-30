import { SIZE_TARIFFS, TRIAL_PLAYERS } from "@couch-crawl/protocol";

/**
 * What a session may do (D15). Enforced here, never by a client. `small` and `medium` are booked
 * group sizes; `team` is the full one.
 */
export const PLANS = {
  trial: { players: TRIAL_PLAYERS, seconds: 60 * 60 },
  small: { players: SIZE_TARIFFS.small.seats, seconds: 4 * 60 * 60 },
  medium: { players: SIZE_TARIFFS.medium.seats, seconds: 4 * 60 * 60 },
  team: { players: SIZE_TARIFFS.full.seats, seconds: 4 * 60 * 60 },
} as const;
export type Plan = keyof typeof PLANS;
/** Lines a player can write in the chat at once, and how long until there is one more. */
export const CHAT_BURST = 5;
export const CHAT_REFILL_MS = 2000;
/**
 * So much of the session has to be left when the King falls for the party to be offered all four
 * bosses at once (docs/specs/foundry.md). A trial is shorter than that and never sees it.
 */
export const OFFER_SECONDS = 75 * 60;
/** So long the players vote on it at most; a pause does not count. */
export const VOTE_SECONDS = 2 * 60;
/** How long before the end everybody is warned. */
export const WARNING_SECONDS = 10 * 60;
/** Session codes: no 0/O or 1/I, so a code can be read out loud. */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 8;
export const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);
/** Invitation mails: a full team three times over for a session, and all sessions of a day (UTC). */
export const MAILS_PER_SESSION = 30;
export const MAILS_PER_DAY = 100;
/** A session is kept this long with nobody in it once it has invited, as long as the server on AWS. */
export const INVITED_SESSION_MS = 30 * 60 * 1000;
/**
 * Players waiting in a lobby that nobody starts keep the server on AWS awake for this long after the
 * latest of them came: a forgotten tab must not cost money for days. A booked session has an end anyway.
 */
export const LOBBY_AWAKE_MS = PLANS.team.seconds * 1000;
/** The mail program starts no new mail after this long, and the game server waits a little longer. */
export const SENDING_MS = 25_000;
export const MAIL_ANSWER_MS = 40_000;
/** Ten of the longest names and addresses fit. */
export const MAX_INVITATION_BYTES = 16 * 1024;
