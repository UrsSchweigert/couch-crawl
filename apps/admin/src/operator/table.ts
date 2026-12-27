/** The table of bookings: its three parts, the words of a line, order and search. No DOM. */
import { triedText } from "./aside";
import { centsText, euros, isLive, sizeName, timeOfDay } from "../account/words";
import type { Invoice, OperatorBooking } from "./api";

export const PARTS = ["future", "ongoing", "archived"] as const;
export type Part = (typeof PARTS)[number];

export const PART_NAMES: Record<Part, string> = {
  future: "Future",
  ongoing: "Ongoing",
  archived: "Archived",
};

/** The columns that can be sorted by. */
export const COLUMNS = {
  day: "Day",
  contact: "Contact",
  company: "Company",
  session: "Session",
  host: "Host",
  state: "State",
  payment: "Payment",
  invoice: "Invoice",
} as const;
export type Column = keyof typeof COLUMNS;

export interface Order {
  column: Column;
  down: boolean;
}

export const isRunning = ({ state, start }: OperatorBooking, now: number): boolean =>
  state === "booked" && now >= Date.parse(start);

export function partOf(booking: OperatorBooking, now: number): Part {
  if (isRunning(booking, now)) return "ongoing";
  return ["requested", "awaiting-payment", "booked"].includes(booking.state)
    ? "future"
    : "archived";
}

/** "Tue, 5 Jan 2027" */
export const shortDay = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export const shortTime = ({ start, end }: Pick<OperatorBooking, "start" | "end">): string =>
  `${timeOfDay(start)} to ${timeOfDay(end)}`;

const STATES: Record<OperatorBooking["state"], string> = {
  requested: "Requested",
  "awaiting-payment": "Awaiting payment",
  booked: "Confirmed",
  over: "Over",
  declined: "Declined",
  cancelled: "Cancelled",
  lapsed: "Lapsed",
  failed: "Failed, our fault",
};

function paymentText(booking: OperatorBooking): string {
  const { kind, state, due, late, refund, tried } = booking;
  if (kind === "trial") return "Free";
  if (refund) return `${centsText(refund.cents)} ${refund.sent ? "paid back" : "to pay back"}`;
  if (booking.discount?.percent === 100) {
    return isLive(booking) || state === "over" ? "Nothing to pay" : "";
  }
  // A request that was moved may have been paid before.
  if (state === "requested") return due ? euros(due) : "Paid";
  if (state === "awaiting-payment") return `${euros(due ?? 0)} open`;
  // Nothing came back: what was received stays ours.
  if (state === "cancelled" && late) return "Paid, kept";
  if (state !== "booked" && state !== "over") return "";
  return tried ? `Not real: ${triedText(tried)}` : "Paid";
}

/** What stands in a line, without its buttons. */
export function lineOf(
  booking: OperatorBooking,
  invoice: Pick<Invoice, "number"> | undefined,
  now: number,
): Record<Column, string> {
  const { start, email, kind, size, host, state, billing, late } = booking;
  const became = state === "cancelled" && late ? "Cancelled late" : STATES[state];
  return {
    day: shortDay(start),
    contact: email,
    company: billing?.company ?? "",
    session: size
      ? `Play, ${sizeName(size).replace(" players", "")}`
      : kind === "play"
        ? "Play"
        : "Trial",
    host: host === "kickoff" ? "Kick-off" : host ? "Whole session" : "",
    state: isRunning(booking, now) ? "Running" : became,
    payment: paymentText(booking),
    invoice: invoice?.number ?? "",
  };
}

/** Every word of the search has to be somewhere in the line. */
function matches(booking: OperatorBooking, line: Record<Column, string>, search: string): boolean {
  const { billing, link = "" } = booking;
  const all = [...Object.values(line), shortTime(booking), link, ...Object.values(billing ?? {})];
  const text = all.join("\n").toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

export interface Look {
  now: number;
  /** Without one: what comes next is on top, and in the archive what was last. */
  order: Order | undefined;
  search: string;
  invoiceOf: (booking: string) => Pick<Invoice, "number"> | undefined;
}

export function arrange(
  bookings: readonly OperatorBooking[],
  { now, order, search, invoiceOf }: Look,
): Record<Part, OperatorBooking[]> {
  const parts: Record<Part, OperatorBooking[]> = { future: [], ongoing: [], archived: [] };
  const lines = new Map(bookings.map((b) => [b.id, lineOf(b, invoiceOf(b.id), now)]));
  for (const booking of bookings) {
    if (matches(booking, lines.get(booking.id)!, search)) parts[partOf(booking, now)].push(booking);
  }
  const byTime = (a: OperatorBooking, b: OperatorBooking): number =>
    Date.parse(a.start) - Date.parse(b.start);
  for (const part of PARTS) {
    parts[part].sort((a, b) => {
      if (!order) return part === "archived" ? byTime(b, a) : byTime(a, b);
      const turn = order.down ? -1 : 1;
      if (order.column === "day") return turn * byTime(a, b);
      const [one, other] = [lines.get(a.id)![order.column], lines.get(b.id)![order.column]];
      // Nothing comes last either way.
      if (!one !== !other) return one ? -1 : 1;
      return turn * one.localeCompare(other, "en", { numeric: true }) || byTime(a, b);
    });
  }
  return parts;
}

/** A click on a column: up, down, and back to the usual order. */
export function nextOrder(order: Order | undefined, column: Column): Order | undefined {
  if (order?.column !== column) return { column, down: false };
  return order.down ? undefined : { column, down: true };
}
