/** Days, times and the words of the account page. No DOM, so it is tested in Node. */
import type { Booking } from "./api";

const two = (n: number): string => String(n).padStart(2, "0");

/** `2027-01-05`, of the computer's own calendar, as a date field has it. */
export const dayValue = (date: Date): string =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** The first and last moment of that day here. A day is not always 24 hours long. */
export function dayRange(day: string): [from: Date, to: Date] | undefined {
  const [, y, m, d] = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day) ?? [];
  if (!y) return undefined;
  const from = new Date(Number(y), Number(m) - 1, Number(d));
  const next = new Date(Number(y), Number(m) - 1, Number(d) + 1);
  return [from, new Date(next.getTime() - 1)];
}

export const timeOfDay = (iso: string): string =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** "Tue, 5 January 2027, 14:00 to 18:00 CET", in the viewer's time zone. */
export function timeRange({ start, end }: Pick<Booking, "start" | "end">): string {
  const day = new Date(start).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const zone = new Intl.DateTimeFormat("en-GB", { timeZoneName: "short" })
    .formatToParts(new Date(start))
    .find((part) => part.type === "timeZoneName")?.value;
  return `${day}, ${timeOfDay(start)} to ${timeOfDay(end)}${zone ? ` ${zone}` : ""}`;
}

export const KIND_NAMES: Record<Booking["kind"], string> = {
  trial: "Free trial (1 hour, 2 players)",
  play: "Play session (4 hours, 10 players)",
};

const PROBLEMS: Record<string, string> = {
  offline: "No answer from the server. Check your connection and try again.",
  "bad-email": "That does not look like an email address.",
  "too-many": "Too many tries. Wait a while and try again.",
  "no-mail": "The mail could not be sent. Try again later.",
  "wrong-code": "That code is not right, or it has expired. Ask for a new one if in doubt.",
  "signed-out": "You were signed out. Sign in again.",
  "trial-used": "The free trial of this account is used or already booked.",
  "no-credit": "You have no play credit left.",
  "credit-limit": "The account cannot hold more credits.",
  "not-paid": "The purchase did not go through.",
  closed: "That time is not open for bookings. Choose another.",
  full: "That time has just been taken. Choose another.",
  "out-of-reach": "Book between 15 minutes and 90 days ahead.",
  started: "That session has already started.",
  cancelled: "That booking is already cancelled.",
  "no-booking": "That booking no longer exists.",
};

export const problemText = (reason: string): string =>
  PROBLEMS[reason] ?? "That did not work. Try again.";
