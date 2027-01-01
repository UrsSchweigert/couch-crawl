/**
 * Opening times between the service's UTC and the operator's time zone, and the panel's words. No
 * DOM, so it is tested in Node.
 *
 * `offset` is how many minutes the operator's clocks are ahead of UTC. A weekly window has no
 * date, so today's offset is used; where clocks change, the hours shown move with them.
 */
import { problemText } from "../account/words";
import type { Opening } from "./api";

/** A weekly window: `day` 0 is Sunday, `from` and `to` are minutes after midnight. */
export interface UtcWindow {
  day: number;
  from: number;
  to: number;
}

/** A row of the form. `to` at or before `from` means the next day; `00:00` to `00:00` all day. */
export interface Row {
  day: number;
  from: string;
  to: string;
}

const DAY_MINUTES = 24 * 60;
const WEEK_MINUTES = 7 * DAY_MINUTES;

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** `09:30` of minutes; midnight at the end of a day is `00:00`, as a time field has it. */
export function clock(minutes: number): string {
  const m = ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${two(Math.floor(m / 60))}:${two(m % 60)}`;
}

const minutesOf = (time: string): number | undefined => {
  const [, h, m] = /^([01]\d|2[0-3]):([0-5]\d)/.exec(time) ?? [];
  return h === undefined ? undefined : Number(h) * 60 + Number(m);
};

/**
 * The same open time, `offset` minutes later in the week: windows that touch become one, and none
 * goes over midnight.
 */
export function shiftWindows(windows: UtcWindow[], offset: number): UtcWindow[] {
  const spans: [number, number][] = [];
  for (const { day, from, to } of windows) {
    const length = to - from;
    const start =
      (((day * DAY_MINUTES + from + offset) % WEEK_MINUTES) + WEEK_MINUTES) % WEEK_MINUTES;
    spans.push([start, Math.min(start + length, WEEK_MINUTES)]);
    if (start + length > WEEK_MINUTES) spans.push([0, start + length - WEEK_MINUTES]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [start, end] of spans) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  const result: UtcWindow[] = [];
  for (const [from, end] of merged) {
    let start = from;
    while (start < end) {
      const day = Math.floor(start / DAY_MINUTES);
      const midnight = day * DAY_MINUTES;
      const stop = Math.min(end, midnight + DAY_MINUTES);
      result.push({ day, from: start - midnight, to: stop - midnight });
      start = stop;
    }
  }
  return result;
}

/** The form's rows for the stored windows, Monday first. */
export function toRows(windows: UtcWindow[], offset: number): Row[] {
  const monday = (day: number): number => (day + 6) % 7;
  return shiftWindows(windows, offset)
    .sort((a, b) => monday(a.day) - monday(b.day) || a.from - b.from)
    .map(({ day, from, to }) => ({ day, from: clock(from), to: clock(to) }));
}

/** The windows to store, or what is wrong with a row. */
export function fromRows(rows: Row[], offset: number): UtcWindow[] | string {
  const local: UtcWindow[] = [];
  for (const row of rows) {
    const from = minutesOf(row.from);
    let to = minutesOf(row.to);
    if (from === undefined || to === undefined) return "Each window needs a start and an end.";
    if (from === to && from !== 0) return "A window cannot start and end at the same time.";
    if (to <= from) to += DAY_MINUTES;
    local.push({ day: row.day, from, to });
  }
  return shiftWindows(local, -offset);
}

/** When a closed date, which is a day in UTC, begins and ends here. */
export const closedDaySpan = (offset: number): string =>
  offset === 0
    ? "midnight to midnight here"
    : `${clock(offset)}${offset < 0 ? " the day before" : ""} to ${clock(offset)}` +
      `${offset > 0 ? " the day after" : ""}, your time`;

/** Beside the switch for automatic confirmation: what to know about it. */
export function automaticNotes({ stripe, ready }: NonNullable<Opening["automatic"]>) {
  return {
    warning:
      stripe === "test"
        ? "Stripe is in test mode: its made-up cards pay, so anyone could get a session for free. " +
          "Untick this if you do not want that."
        : "",
    note: !stripe
      ? "Payments do not go through Stripe: sessions with something to pay still wait for you."
      : !ready
        ? "Invoice details are missing: sessions with something to pay still wait for you."
        : "",
  };
}

const OPERATOR_PROBLEMS: Record<string, string> = {
  "not-operator": "This address is not an operator.",
  "no-host": "You already host another session then.",
  "too-many-corrections": "No more corrections fit in. Tell whoever looks after the service.",
  "too-many-tests": "Three test sessions run already. End one first.",
  "tests-used": "That is enough test sessions for one day. Try again later.",
  "samples-used": "That is enough samples for one day.",
  "no-test": "That test session is over.",
  "no-account": "No account has that address. The team lead has to sign in once first.",
  "credit-limit": "That would leave fewer than 0 or more than 100 credits.",
  "bad-percent": "A discount is a whole number from 1 to 100.",
  "bad-until": "The last day of a discount cannot be over already.",
  "too-many-discounts": "No more discounts fit in. Remove some that are no longer needed.",
  "out-of-reach": "That time is in the past.",
  full: "That time is taken. Raise the number of sessions at once, or choose another.",
  "bad-start": "Starts are on quarter hours.",
  "bad-settings":
    "Check the invoice details: IBAN, BIC, VAT ID, email addresses and a payment term of 1 to 60 days.",
  "own-address":
    '"Replies to mails go to" needs a mailbox of your own: mails to an address of this website come back here.',
  "no-settings": "Fill in the invoice details first.",
  "bad-billing": "Check the invoice address: company, street, postcode and city are needed.",
  "no-billing": "Enter whom the invoice goes to.",
  "already-invoiced": "This booking has an invoice. Send it again, or cancel it first.",
  "unknown-credit":
    "A credit from before prices were kept paid for this. What was received for it is not known, so write this invoice by hand.",
  "not-billable": "Only a confirmed paid session is invoiced.",
  stripe: "Stripe writes the invoices and says when one is paid. Look at the booking's line.",
  "stripe-off": "Payments do not go through Stripe.",
  "no-stripe": "Stripe could not be asked. Try again in a minute.",
  "already-cancelled": "That invoice is cancelled already.",
  "no-invoice": "There is no such invoice.",
  "no-mail": "The mail could not be sent. Try again; an invoice is kept and has Send again.",
  "mail-unknown":
    "The mail service did not answer: it is not known whether the mail went out. It is not sent again.",
  "answering-off":
    "Answering from here is not set up yet: run infra/aws/setup_replies.py --answer once. Nothing was sent.",
  "no-talk": "These mails are no longer there.",
  "doubtful-sender":
    "The checks speak against this sender. Nothing was sent. Look at the mail again before you answer.",
  "no-sender": "That mail has no address that can be answered.",
  "empty-answer": "Write your answer first.",
  "long-answer": "That is too long: an answer has up to 10,000 characters.",
  "own-mailbox":
    "Your own mailbox address is in the text. Take it out: answers from here do not show it. Nothing was sent.",
  "text-missing":
    "The mail could not be read, so it cannot be quoted. Nothing was sent. Try again.",
  "answer-refused": "The answer did not go out. Your text is still here: try again in a minute.",
  "answers-used": "That is enough answers for one day. Try again tomorrow.",
  thanked: "That thank-you mail has been sent already, or may have been. It goes only once.",
  "no-reply-address":
    'The mail asks for a reply: enter in the settings, under "Invoice details", where replies go, then try again.',
  "bad-template":
    "Check the text: one-line subject, not too long, no web address in an invitation.",
  "unknown-placeholder": "The text has a placeholder that does not exist.",
  "missing-placeholder": "A required placeholder is missing.",
  "not-published": "The game server could not be given the text. Try again.",
  "bad-request": "The server refused that. Check the values.",
};

export const operatorProblem = (reason: string): string =>
  OPERATOR_PROBLEMS[reason] ?? problemText(reason);
