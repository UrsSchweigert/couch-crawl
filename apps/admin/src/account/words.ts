/** Days, times and the words of the account page. No DOM, so it is tested in Node. */
import {
  FREE_CANCEL_HOURS,
  HOST_PRICES,
  KICKOFF_MINUTES,
  SIZE_TARIFFS,
  hostProduct,
  priceOf,
  type Credits,
  type Host,
  type Product,
  type Size,
} from "@couch-crawl/protocol";
import type { Booking, Step } from "./api";

const two = (n: number): string => String(n).padStart(2, "0");

/** `2027-01-05`, of the computer's own calendar, as a date field has it. */
export const dayValue = (date: Date): string =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

const GERMAN_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
/** The calendar day in Germany, `2027-01-05`: money counts by it. */
export const germanDay = (time: number): string => GERMAN_DAY.format(time);

/** "5 Jan 2027" of such a day. */
export const dayName = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", {
    ...{ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
  });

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

/** A mail from the lead's own address, for the days before the session: whom to is left open. */
export function mailOf(link: string, booking: Pick<Booking, "start" | "end">): string {
  const text =
    `We play Wickwardens together: ${timeRange(booking)}.\n\n` +
    `Open this link in a browser on your laptop or desktop computer, with a mouse and a keyboard:\n${link}\n\n` +
    "Until the start the page shows when it begins, in your own time.\n\n" +
    "You can talk to each other in the game: a microphone is optional, and headphones are best.\n";
  return `mailto:?subject=${encodeURIComponent("Invitation: Wickwardens")}&body=${encodeURIComponent(text)}`;
}

/** The booking whose link carries that code. */
export const bookingOf = (bookings: Booking[], code: string): Booking | undefined =>
  bookings.find(({ link }) => link && new URL(link).searchParams.get("code") === code);

export const KIND_NAMES: Record<Booking["kind"], string> = {
  trial: "Free trial (1 hour, 2 players)",
  play: "Play session (4 hours)",
};

export const sizeName = (size: Size): string =>
  `${SIZE_TARIFFS[size].from} to ${SIZE_TARIFFS[size].seats} players`;

export const HOST_NAMES: Record<Host, string> = {
  kickoff: `Host for the kick-off (${KICKOFF_MINUTES} minutes)`,
  session: "Host for the whole session",
};

const HOST_WORDS: Record<Host, string> = {
  kickoff: "host for the kick-off",
  session: "host for the whole session",
};

export const PRODUCT_NAMES: Record<Product, string> = {
  small: `Session, ${sizeName("small")}`,
  medium: `Session, ${sizeName("medium")}`,
  full: `Session, ${sizeName("full")}`,
  [hostProduct("kickoff")]: HOST_NAMES.kickoff,
  [hostProduct("session")]: HOST_NAMES.session,
} as Record<Product, string>;

/** "Play session (4 hours), 6 to 7 players, host for the whole session" */
export const bookingName = ({
  kind,
  size,
  host,
}: Pick<Booking, "kind" | "size" | "host">): string =>
  [KIND_NAMES[kind], size && sizeName(size), host && HOST_NAMES[host].toLowerCase()]
    .filter(Boolean)
    .join(", ");

/** The credits that no open request will use: each pays for one booking only. */
export function spareCredits(credits: Credits, bookings: Booking[]): Credits {
  const spare = { ...credits };
  for (const { state, unpaid } of bookings) {
    if (state === "requested") for (const product of unpaid ?? []) spare[product]--;
  }
  return spare;
}

/** The conditions of a paid session that starts at `start`, before it is asked for. */
export function conditionsText(start: string, now: number, hours = FREE_CANCEL_HOURS): string {
  const until = Date.parse(start) - hours * 60 * 60 * 1000;
  if (now > until) {
    return (
      `This start is less than ${hours} hours ahead: once the session is confirmed and paid it is ` +
      "binding. Nothing comes back then if you cancel, and you cannot change its time."
    );
  }
  return (
    `Cancelling is free until ${momentText(new Date(until).toISOString())} (${hours} hours before ` +
    "the start): what was paid comes back as credit. After that a confirmed and paid session is " +
    "binding: nothing comes back, and you cannot change its time."
  );
}

/** The same in a line, for a booking that is still to come; nothing for a trial. */
export function cancelText(booking: Booking, now: number): string {
  const { kind, state, start, freeUntil, late } = booking;
  if (kind === "trial" || !isLive(booking) || now >= Date.parse(start)) return "";
  if (late) {
    return "Binding: nothing comes back if you cancel now, and its time can no longer be changed.";
  }
  if (!freeUntil) return "Cancelling is free until the start.";
  if (state === "booked" || now <= Date.parse(freeUntil)) {
    return `Cancelling is free until ${momentText(freeUntil)}.`;
  }
  return "It starts soon: binding once it is confirmed and paid. Until then cancelling is free.";
}

/** What a second tap on "Cancel" will do. */
export function outcomeText(booking: Booking): string {
  if (booking.late) return "nothing comes back";
  if (!isPaid(booking)) return "free of charge";
  return booking.state === "booked"
    ? "what was paid comes back as credit"
    : "anything already paid comes back as credit";
}

/** Whether money or credit is in it, also while a new time waits; an older service says it less often. */
export const isPaid = ({ kind, state, paid }: Booking): boolean =>
  !!paid || (kind === "play" && state === "booked");

/** The button's words: what is asked for and what it costs, so that neither changes unnoticed. */
export function requestText(choice: Pick<Booking, "kind" | "size" | "host">, due: Product[]) {
  if (choice.kind === "trial") return `Request a free trial: ${euros(0)}`;
  const { size, host } = choice;
  const what = ["Request a play session", size && sizeName(size), host && HOST_WORDS[host]];
  const cost = due.length > 0 ? euros(totalOf(due)) : "covered by your credit";
  return `${what.filter(Boolean).join(", ")}: ${cost}`;
}

/** What the lead is told about pictures of a session that is still to come, or running. */
export const picturesText = (on: boolean): string =>
  on
    ? "Pictures of the best fights are taken, up to ten, without names, chat or voice. Your " +
      "players are told before they join. Only you and we see them, for 30 days."
    : "No pictures are taken.";

/** Whether it still holds its time and can be changed. */
export const isLive = ({ state }: Pick<Booking, "state">): boolean =>
  state === "requested" || state === "awaiting-payment" || state === "booked";

/** Its booked time has begun and is not over: by the service's clock, not by the computer's. */
export const isRunning = ({ adminKey }: Pick<Booking, "adminKey">): boolean => !!adminKey;

/** What became of the request, in a word or two. */
export function stateName(booking: Booking): string {
  if (isRunning(booking)) return "Running now";
  switch (booking.state) {
    case "requested": {
      const last = booking.history?.at(-1);
      return last?.what === "moved" && last.by === "lead" ? "New time requested" : "Requested";
    }
    case "awaiting-payment":
      return "Confirmed, not paid yet";
    case "booked":
      return "Confirmed";
    case "declined":
      return "Declined";
    case "cancelled":
      return "Cancelled";
    case "lapsed":
      return "Lapsed";
    case "over":
      return "Over";
  }
}

/** What happens next, or is to be done; `payOnline`: the lead can pay on this page; `stripe`: on Stripe's. */
export function nextText(booking: Booking, payOnline: boolean, stripe = false): string {
  const { kind, state, due } = booking;
  if (isRunning(booking)) return "Your booked time is running.";
  switch (state) {
    case "requested":
      return (
        "Waiting for our answer; we mail you. It lapses if we have not confirmed it by its start." +
        (due ? ` Price: ${euros(due)}. Credits on your account are used first.` : "")
      );
    case "awaiting-payment": {
      const how = booking.payPage
        ? " You pay by card on the page of Stripe, our payment provider, where your invoice is too."
        : stripe && !booking.byHand
          ? " Your invoice is being made: we mail you the page to pay on."
          : payOnline
            ? ""
            : " Payment details follow from the organiser.";
      return `You get your link once ${euros(due ?? 0)} are paid.${how} It lapses if it is not paid by its start.`;
    }
    case "booked":
      return "Send the link to your team. It opens at the start.";
    case "declined":
      return "We cannot offer this time. You can request another one below.";
    case "lapsed":
      return kind === "trial"
        ? "It was not confirmed before its start."
        : "It was not confirmed and paid before its start.";
    case "cancelled":
    case "over":
      return "";
  }
}

/** "Thu, 24 Dec 2026, 14:02", in the viewer's time zone. */
export const momentText = (iso: string): string =>
  `${new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  })}, ${timeOfDay(iso)}`;

/** When a step was. Nothing is made up for one that was not written down. */
export const stepTime = ({ at }: Step): string => (at ? momentText(at) : "Time not recorded");

/** One step in plain words. `reader`: the team lead ("you"), or the operator in the panel. */
export function stepText(
  { what, by, start, due, credit, late, freeUntil, at, day }: Step,
  kind: Booking["kind"],
  reader: "lead" | "operator",
): string {
  const lead = reader === "lead" ? "You" : "The team lead";
  const time = start && momentText(start);
  const back = credit ? " What was paid is back as credit." : "";
  switch (what) {
    case "requested":
      return `${lead} requested ${time ? `a session for ${time}` : "this session"}.`;
    case "moved":
      if (!by) return `New time: ${time ?? "not recorded"}.`;
      if (by === "us") {
        const free = freeUntil && ` Cancelling is free until ${momentText(freeUntil)}.`;
        return `We moved it to ${time}.${free ?? ""}`;
      }
      return `${lead} asked for a new time: ${time}.`;
    case "confirmed": {
      const said = `We confirmed it${time ? ` for ${time}` : ""}`;
      if (due) return `${said}. ${credit ? "After credit, " : ""}${euros(due)} left to pay.`;
      // Of one that was not written down it is not known whether it was paid by then.
      if (!at) return `${said}.`;
      return `${said}${credit ? ", paid by credit," : ""} and released the link.`;
    }
    case "paid":
      return `It was paid${day ? ` (the money arrived on ${dayName(day)})` : ""}, and we released the link.`;
    case "declined":
      return `We declined it${time ? ` for ${time}` : ""}.${back}`;
    case "cancelled":
      if (late) {
        return `${lead} cancelled it less than ${late} hours before the start. What was paid does not come back, and an invoice for it stays valid.`;
      }
      return `${by === "lead" ? `${lead} cancelled it.` : by === "us" ? "We cancelled it." : "It was cancelled."}${back}`;
    case "lapsed":
      return `It lapsed: not confirmed ${kind === "trial" ? "" : "and paid "}by its start.${back}`;
  }
}

export const euros = (amount: number): string => `${amount} EUR`;
export const totalOf = (products: Product[]): number =>
  products.reduce((sum, product) => sum + priceOf(product), 0);
export const hostPrice = (host: Host): number => HOST_PRICES[host];

const PROBLEMS: Record<string, string> = {
  offline: "No answer from the server. Check your connection and try again.",
  "bad-email": "That does not look like an email address.",
  "too-many": "Too many tries. Wait a while and try again.",
  "codes-used": "No more codes are sent to this address for now. Try again later.",
  "old-page": "This page is out of date. Reload it and try again.",
  "no-mail": "The mail could not be sent. Try again later.",
  "wrong-code": "That code is not right, or it has expired. Ask for a new one if in doubt.",
  "signed-out": "You were signed out. Sign in again.",
  "no-host": "The host is not free at that time. Choose another, or book without a host.",
  "too-many-requests":
    "You already have 3 requests waiting. Cancel one, or wait until one is confirmed and paid.",
  "bad-billing":
    "Check the invoice address: company, street, postcode and city are needed, and only Latin, Greek or Cyrillic letters.",
  "no-shop": "Paying on this page is not possible. Payment details follow from the organiser.",
  "bad-day": "That day cannot be right: it is still to come, or too long ago.",
  changed: "That booking changed meanwhile. Look at it again.",
  "credit-limit": "The account cannot hold more credits.",
  "not-paid": "The payment did not go through.",
  closed: "That time is not open for bookings. Choose another.",
  full: "That time has just been taken. Choose another.",
  "out-of-reach": "Book between 15 minutes and 90 days ahead.",
  "too-late":
    "It is too close to its start: the time of a paid session can no longer be changed here. Answer one of our mails if it has to be.",
  late: "Nothing was cancelled: by now it is too close to the start for anything to come back. Look at it again.",
  started: "That session has already started.",
  cancelled: "That booking is already cancelled.",
  "no-picture": "That picture no longer exists.",
  "no-booking": "That booking no longer exists.",
  "not-found": "That no longer exists.",
};

export const problemText = (reason: string): string =>
  PROBLEMS[reason] ?? "That did not work. Try again.";
