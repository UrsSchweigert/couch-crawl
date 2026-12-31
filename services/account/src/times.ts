/** Opening times and capacity: which starts are free. All times are UTC. */
import { KICKOFF_MINUTES, type Host } from "@couch-crawl/protocol";
import { PLANS } from "../../game/src/limits";
import type { Booking, Kind, Opening, Window } from "./database";
import {
  AHEAD_MS,
  DAY,
  EARLY_MS,
  HOUR,
  MAX_CAPACITY,
  MAX_CLOSED_DATES,
  MAX_WINDOWS,
  MIN_PAY_MS,
  NOTICE_MS,
  PAY_BEFORE_START_MS,
  PAY_GRACE_MS,
  PAY_WITHIN_MS,
  START_STEP_MS,
} from "./limits";

/** How long a booking holds its place: as long as the game server lets the session run (D15). */
export const lengthMs = (kind: Kind): number =>
  PLANS[kind === "trial" ? "trial" : "team"].seconds * 1000;

/** How long the host is taken from the start of a play session. */
export const hostMs = (host: Host): number =>
  host === "kickoff" ? KICKOFF_MINUTES * 60_000 : lengthMs("play");

export const endOf = ({ kind, start }: Booking): number => start + lengthMs(kind);

/** From when on it can be joined, once it is booked. The run still waits for the start. */
export const opensAt = ({ start }: Pick<Booking, "start">): number => start - EARLY_MS;

/** Whether it takes its time: a request holds its slot until it falls through. */
export const isLive = ({ state }: Booking): boolean =>
  state === "requested" || state === "awaiting-payment" || state === "booked";

/** Whether all of the time from `start` to `end` lies in windows and on no closed date. */
export function isOpen(
  opening: Pick<Opening, "windows" | "closed">,
  start: number,
  end: number,
): boolean {
  for (let day = Math.floor(start / DAY) * DAY; day < end; day += DAY) {
    if (opening.closed.includes(new Date(day).toISOString().slice(0, 10))) return false;
  }
  let time = start;
  while (time < end) {
    const midnight = Math.floor(time / DAY) * DAY;
    const minute = (time - midnight) / 60_000;
    const weekday = new Date(time).getUTCDay();
    // Windows that touch or overlap count as one, also over midnight.
    const until = opening.windows
      .filter((w) => w.day === weekday && w.from <= minute && minute < w.to)
      .reduce((latest, w) => Math.max(latest, midnight + w.to * 60_000), time);
    if (until === time) return false;
    time = until;
  }
  return true;
}

/** Whether one more session fits from `start` to `end` beside those in `others`. */
export function hasRoom(others: Booking[], capacity: number, start: number, end: number): boolean {
  const held = others.filter((b) => isLive(b) && b.start < end && endOf(b) > start);
  // The number running only goes up where one starts.
  const moments = [start, ...held.map((b) => b.start).filter((time) => time > start)];
  return moments.every(
    (time) => held.filter((b) => b.start <= time && time < endOf(b)).length < capacity,
  );
}

/** Whether no other booking has the host from `start` to `end`: there is only one. */
export const hostFree = (others: Booking[], start: number, end: number): boolean =>
  !others.some((b) => isLive(b) && b.host && b.start < end && b.start + hostMs(b.host) > start);

/** Until when one that is confirmed automatically `now` has to be paid, on a whole minute. */
export function payUntil(now: number, start: number): number {
  const by = Math.min(now + PAY_WITHIN_MS, start - PAY_BEFORE_START_MS);
  return by - now < MIN_PAY_MS ? start : by - (by % 60_000);
}

/** It has to be paid before its start: only one that was confirmed automatically. */
export const isDueEarly = ({ payBy, start }: Pick<Booking, "payBy" | "start">): boolean =>
  payBy !== undefined && payBy < start;

/** When a request that is not confirmed or not paid lapses. */
export const lapsesAt = (booking: Booking): number =>
  booking.state === "awaiting-payment" && isDueEarly(booking)
    ? booking.payBy! + PAY_GRACE_MS
    : booking.start;

/** It lapsed because it was not paid by its deadline, before its start. */
export const isReleased = (booking: Booking): boolean =>
  booking.state === "lapsed" && isDueEarly(booking);

/**
 * When a request that nobody has confirmed or paid is about to lapse: a day before its start. One
 * made later than that gets an hour, or half of the time that is left if that is less.
 */
export const noticeAt = ({ start, since = 0 }: Pick<Booking, "start" | "since">): number =>
  Math.max(start - DAY, Math.min(since + HOUR, (since + start) / 2));

export const onGrid = (start: number): boolean => start % START_STEP_MS === 0;

export const inReach = (start: number, now: number): boolean =>
  start >= now + NOTICE_MS && start <= now + AHEAD_MS;

const GERMAN_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
const GERMAN_HOUR = new Intl.DateTimeFormat("en-GB", {
  ...{ timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" },
});
/** The calendar day in Germany, `2027-01-04`. */
export const germanDay = (time: number): string => GERMAN_DAY.format(time);
/** A moment on that day in Germany. */
export const momentOn = (day: string): number => Date.parse(`${day}T12:00:00Z`);
/** The calendar day in Germany so many days after that of `time`: a day there can have 23 or 25 hours. */
export const germanDayAfter = (time: number, days: number): string =>
  new Date(momentOn(germanDay(time)) + days * DAY).toISOString().slice(0, 10);
/** The same day of the month so many months later, or the last one of a shorter month. */
export function germanMonthsAfter(time: number, months: number): string {
  const [year, month, day] = germanDay(time).split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  const then = Date.UTC(year, month - 1 + months, Math.min(day, last));
  return new Date(then).toISOString().slice(0, 10);
}
/** "4 July 2027" */
export const dayText = (day: string): string =>
  new Date(momentOn(day)).toLocaleDateString("en-GB", {
    ...{ day: "numeric", month: "long", year: "numeric", timeZone: "UTC" },
  });
/** The last moment of that day in Germany: midnight there is at 22:00 or 23:00 UTC. */
export function endOfDay(day: string): number {
  const early = momentOn(day) + 10 * HOUR;
  return (germanHour(early) % 24 === 0 ? early : early + HOUR) - 1000;
}
/** The hour of the week in Germany: 0 is midnight on Sunday, 167 the last one of Saturday. */
export const germanHour = (time: number): number =>
  new Date(`${germanDay(time)}T00:00:00Z`).getUTCDay() * 24 + Number(GERMAN_HOUR.format(time));

const DATE = /^\d{4}-\d\d-\d\d$/;
export const isDate = (text: unknown): text is string =>
  typeof text === "string" &&
  DATE.test(text) &&
  new Date(`${text}T00:00:00Z`).toJSON()?.slice(0, 10) === text;

const within = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

/** Undefined unless everything in it is right. */
export function decodeOpening(value: unknown): Opening | undefined {
  const { windows, hosting, closed, capacity } = (value ?? {}) as Record<string, unknown>;
  if (!Array.isArray(closed) || closed.length > MAX_CLOSED_DATES) return undefined;
  if (!within(capacity, 0, MAX_CAPACITY) || !closed.every(isDate)) return undefined;
  const open = decodeWindows(windows);
  const hosted = decodeWindows(hosting);
  if (!open || !hosted) return undefined;
  return { windows: open, hosting: hosted, closed, capacity };
}

function decodeWindows(windows: unknown): Window[] | undefined {
  if (!Array.isArray(windows) || windows.length > MAX_WINDOWS) return undefined;
  const checked: Window[] = [];
  for (const window of windows as unknown[]) {
    const { day, from, to } = (window ?? {}) as Record<string, unknown>;
    if (!within(day, 0, 6) || !within(from, 0, 1439) || !within(to, from + 1, 1440)) {
      return undefined;
    }
    checked.push({ day, from, to });
  }
  return checked;
}
