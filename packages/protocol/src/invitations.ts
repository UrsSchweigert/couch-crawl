/**
 * Invitation mails: what the team lead may enter. The admin page checks it to explain mistakes;
 * the server checks it again, because names and addresses go into mails.
 */
import { MAX_NAME_LENGTH, cleanName } from "./messages";

export const MAX_INVITATIONS = 10;
export const MAX_INVITE_NAME = 40;
const MAX_ADDRESS = 254;
const MAX_LOCAL_PART = 64;

export interface Invitee {
  name: string;
  address: string;
}

export interface Invitations {
  /** The team lead's name, as the mails give it. */
  from: string;
  players: Invitee[];
}

/**
 * What became of one mail.
 * - sent: the mail service took it; a bounce later is not seen
 * - refused: the mail service does not send to this address
 * - failed: not sent, trying again may help
 * - unsure: no answer, so it may have been sent
 * - off: this server sends no mail
 */
export const INVITE_OUTCOMES = ["sent", "refused", "failed", "unsure", "off"] as const;
export type InviteOutcome = (typeof INVITE_OUTCOMES)[number];

/** Letters of any script with spaces, apostrophes and hyphens; a dot only at the end of a word. */
const NAME = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}'’ -]|\.(?=[ -]|$))*$/u;
const LOCAL_PART = /^[a-z0-9_+&'~=-]+(?:\.[a-z0-9_+&'~=-]+)*$/i;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/i;

/** The name as it may stand in a mail, or undefined. No markup, no line breaks, no web addresses. */
export function inviteName(text: unknown): string | undefined {
  if (typeof text !== "string" || text.length > 4 * MAX_INVITE_NAME) return undefined;
  const name = text.normalize("NFC").trim().replace(/ +/g, " ");
  return name.length <= MAX_INVITE_NAME && NAME.test(name) ? name : undefined;
}

/** One plain address, or undefined. Stricter than the standard, as mail to real people is. */
export function inviteAddress(text: unknown): string | undefined {
  if (typeof text !== "string" || text.length > MAX_ADDRESS) return undefined;
  const at = text.lastIndexOf("@");
  const local = text.slice(0, at);
  if (at < 1 || local.length > MAX_LOCAL_PART) return undefined;
  return LOCAL_PART.test(local) && DOMAIN.test(text.slice(at + 1)) ? text : undefined;
}

/** What stands for one invited person: made by the game server, no name or address in it. */
export const SEAT_TOKEN = /^[A-Za-z0-9_-]{40}$/;

/** The invited name as a player's name: as many whole words as fit. */
export function seatName(name: string): string {
  const whole = name.replace(/’/g, "'");
  const cut = cleanName(whole);
  if ([...whole].length <= MAX_NAME_LENGTH || whole[cut.length] === " ") return cut;
  return cut.includes(" ") ? cut.slice(0, cut.lastIndexOf(" ")) : cut;
}

/**
 * The link of one invited person. Seat and name stand after the "#", so that no server on the way
 * gets to see them; the name only fills in the form.
 */
export const personalLink = (site: string, code: string, seat: string, name: string): string =>
  `${site}?code=${code}#${new URLSearchParams({ seat, name: seatName(name) }).toString()}`;

const sameAddress = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Undefined unless everything in it is right. */
export function decodeInvitations(value: unknown): Invitations | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { from, players } = value as { from?: unknown; players?: unknown };
  const lead = inviteName(from);
  if (!lead || !Array.isArray(players)) return undefined;
  if (players.length < 1 || players.length > MAX_INVITATIONS) return undefined;
  const checked: Invitee[] = [];
  for (const player of players as unknown[]) {
    if (typeof player !== "object" || player === null) return undefined;
    const entry = player as { name?: unknown; address?: unknown };
    const name = inviteName(entry.name);
    const address = inviteAddress(entry.address);
    if (!name || !address || checked.some((c) => sameAddress(c.address, address))) return undefined;
    checked.push({ name, address });
  }
  return { from: lead, players: checked };
}

/**
 * Reads one player a line: `Name, address`, `Name <address>`, or pasted from a table.
 * `problems` say what to correct, by line.
 */
export function parseInvitees(text: string): { players: Invitee[]; problems: string[] } {
  const players: Invitee[] = [];
  const problems: string[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    // Mail clients copy lists with a separator at the end.
    const line = raw.replace(/[\s,;]+$/, "").trimStart();
    if (!line) return;
    const wrong = (what: string): void => void problems.push(`Line ${index + 1}: ${what}`);
    const cut = Math.max(...[" ", "\t", ",", ";", "<"].map((c) => line.lastIndexOf(c)));
    const address = inviteAddress(line.slice(cut + 1).replace(/>$/, ""));
    const name = inviteName(line.slice(0, cut + 1).replace(/[\s,;<]+$/, ""));
    if (!address) wrong("no valid email address at the end.");
    else if (!name) {
      wrong(
        `needs a name before the address: letters, a space after a dot, up to ${MAX_INVITE_NAME}.`,
      );
    } else if (players.some((p) => sameAddress(p.address, address))) {
      wrong("this address is there twice.");
    } else players.push({ name, address });
  });
  if (players.length > MAX_INVITATIONS) problems.push(`At most ${MAX_INVITATIONS} at a time.`);
  return { players, problems };
}
