/** Days, times and the words of the account page. No DOM, so it is tested in Node. */
import {
  CREDIT_HOURS,
  EARLY_MINUTES,
  KICKOFF_MINUTES,
  LAPSE_NOTE,
  MONEY_BACK,
  SIZE_TARIFFS,
  cancelSteps,
  discounted,
  hostProduct,
  priceOf,
  timesFor,
  waitingSteps,
  waitingWords,
  type CancelTimes,
  type Choice,
  type Credits,
  type Host,
  type Product,
  type Size,
} from "@couch-crawl/protocol";
import { timeOfDay } from "../progress";
import type { Account, Booking, Step } from "./api";

export { timeOfDay };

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
    "Hello,\n\nI invite you to play Wickwardens with our team. It is a game that we play together in the " +
    "browser: nothing to install, no account, no experience with games needed.\n\n" +
    `When: ${timeRange(booking)}\nLink: ${link}\n\n` +
    `Please open the link then, or up to ${EARLY_MINUTES} minutes before, on your laptop or desktop computer, with a ` +
    "mouse and a keyboard. If you open it earlier, the page shows when we begin, in your time zone.\n\n" +
    "You can talk to each other in the game: a microphone is optional, and headphones are best.\n\n" +
    "Thank you, and see you there!\n";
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

const dateText = (time: number): string => momentText(new Date(time).toISOString());
const HOUR = 60 * 60 * 1000;

/** What the conditions, which stand beside it, come to for a paid session that starts at `start`. */
export function conditionsText(start: string, now: number): string {
  const { money, credit } = timesFor(Date.parse(start), now);
  const near = (hours: number): string =>
    `This start is less than ${hours} hours ahead: once you have paid, `;
  const fixed = "you cannot change its time.";
  if (now > credit) return `${near(CREDIT_HOURS)}nothing comes back if you cancel, and ${fixed}`;
  if (now > money) {
    return (
      `${near(MONEY_BACK.hours)}it comes back as credit if you cancel until ${dateText(credit)}, ` +
      `never as money, and ${fixed}`
    );
  }
  return (
    `For this start: money or credit until ${dateText(money)}, only credit until ` +
    `${dateText(credit)}, then nothing.`
  );
}

/** The same for a booking from before 2026-12-26 that gets a new time: it keeps its conditions. */
export function oldConditionsText(start: string, now: number, hours: number): string {
  const until = Date.parse(start) - hours * HOUR;
  if (now > until) {
    return (
      `This start is less than ${hours} hours ahead: once the session is confirmed and paid it is ` +
      "binding. Nothing comes back then if you cancel, and you cannot change its time."
    );
  }
  return (
    `Cancelling is free until ${dateText(until)} (${hours} hours before the start): what was paid ` +
    "comes back as credit. After that a confirmed and paid session is binding: nothing comes " +
    "back, and you cannot change its time."
  );
}

const numbers = ({ full, money, credit }: CancelTimes<string>): CancelTimes => ({
  ...(full ? { full: Date.parse(full) } : {}),
  ...{ money: Date.parse(money), credit: Date.parse(credit) },
});
const isToCome = (booking: Booking, now: number): boolean =>
  booking.kind === "play" && isLive(booking) && now < Date.parse(booking.start);
/** All of it was paid by credit, as far as that can be told: money never comes back for it. */
const isByCredit = ({ state, back }: Booking): boolean =>
  state === "booked" &&
  !!back?.credit &&
  back.cents === undefined &&
  (back.step === "full" || back.step === "part");

const stepsOf = (booking: Booking, now: number): string[] =>
  cancelSteps(numbers(booking.cancelTimes!), now, dateText, {
    byCredit: isByCredit(booking),
  });

/** The same while something is paid and a new time waits for us, or the rest for money. */
const waitingOf = ({ start, back }: Booking): string[] =>
  waitingSteps(
    { full: back?.until ? Date.parse(back.until) : undefined, start: Date.parse(start) },
    dateText,
    { byCredit: back?.cents === undefined },
  );
const isNewTime = ({ state }: Booking): boolean => state === "requested";
const sentence = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;

/** What cancelling means now, in a line, for a booking that is still to come; nothing for a trial. */
export function cancelText(booking: Booking, now: number): string {
  const { state, freeUntil, late, cancelTimes, paid } = booking;
  if (!isToCome(booking, now)) return "";
  if (late) {
    return "Binding: nothing comes back if you cancel now, and its time can no longer be changed.";
  }
  if (cancelTimes) {
    if (state === "booked") return `What you get back if you cancel ${stepsOf(booking, now)[0]}.`;
    if (!paid) return "Until you have paid, you can withdraw it at no cost before the start.";
    return `${waitingWords(isNewTime(booking)).until}: ${waitingOf(booking)[0]}.`;
  }
  if (!freeUntil) return "Cancelling is free until the start.";
  if (state === "booked" || now <= Date.parse(freeUntil)) {
    return `Cancelling is free until ${momentText(freeUntil)}.`;
  }
  return "It starts soon: binding once it is confirmed and paid. Until then cancelling is free.";
}

/** What follows on that line, to be opened by whoever wants to read it. */
export function cancelDetails(booking: Booking, now: number): string[] {
  const { state, late, cancelTimes, back, paid } = booking;
  if (!isToCome(booking, now) || !cancelTimes || late) return [];
  const steps = stepsOf(booking, now);
  const booked = state === "booked";
  const listed = booked ? steps.slice(1) : steps;
  const movable = !isFixed(booking, now);
  return [
    ...(booked
      ? []
      : paid
        ? [
            ...waitingOf(booking).slice(1).map(sentence),
            LAPSE_NOTE,
            waitingWords(isNewTime(booking)).once,
          ]
        : ["What you get back once you have paid, if you cancel:"]),
    ...listed.map(sentence),
    ...(back?.credit && !isByCredit(booking)
      ? ["What was paid by credit comes back as credit."]
      : []),
    ...(booked && movable
      ? [`You can ask for another time until ${momentText(cancelTimes.money)}.`]
      : []),
    "What we keep is a flat-rate compensation. You may show that our loss was lower, or that we " +
      "had none. We then keep only the lower amount, or nothing.",
  ];
}

/** The service refuses a new time for it. */
export const isFixed = ({ state, late, cancelTimes }: Booking, now: number): boolean =>
  !!late || (state === "booked" && !!cancelTimes && now > Date.parse(cancelTimes.money));

/** "79.20 EUR" */
export const centsText = (cents: number): string => `${(cents / 100).toFixed(2)} EUR`;

/** One way to cancel: its button, and what the second tap on it will do. */
export interface CancelWay {
  told: Choice;
  label: string;
  outcome: string;
}

/** Two where the lead has the choice. `amounts`: where amounts are shown at all (D16). */
export function cancelWays(booking: Booking, amounts: boolean): CancelWay[] {
  const { state, late, back } = booking;
  const label = state === "booked" ? "Cancel booking" : "Cancel request";
  if (late) return [{ told: "none", label, outcome: "nothing comes back" }];
  if (!isPaid(booking)) return [{ told: "back", label, outcome: "free of charge" }];
  if (back?.cents === undefined) {
    const paid = state === "booked" ? "what was paid" : "anything already paid";
    return [{ told: "back", label, outcome: `${paid} comes back as credit` }];
  }
  const { step, percent, cents, credit } = back;
  const all = step === "full";
  const sum = amounts ? ` (${centsText(cents)})` : "";
  const share = credit ? "what you paid with money" : "what you paid";
  const rest = credit ? ", and what was paid by credit as credit" : "";
  return [
    {
      told: all ? "money" : "part",
      label: all ? "Cancel for the money" : `Cancel for ${percent}% as money`,
      outcome:
        `${all ? "all" : `${percent}%`} of ${share}${sum} comes back as money within 14 days` +
        rest,
    },
    {
      told: "back",
      label: "Cancel for a credit",
      outcome: "all of it comes back as credit, no money",
    },
  ];
}

/** Of one that was paid while our payments were being tried out; nothing for any other. */
export function testText({ test, state }: Booking): string {
  if (!test) return "";
  return state === "booked"
    ? "It was paid in our test phase, which does not count as a payment. You can still play it as " +
        "booked. If you cancel it nothing comes back, and a new time has to be paid."
    : "What was paid for it in our test phase does not count as a payment.";
}

/** What became of the money of one that fell through. */
export function refundText({ refund, exchange }: Booking, amounts: boolean): string {
  if (refund) {
    const { cents, percent, by, sent } = refund;
    const what = amounts ? centsText(cents) : `${percent}% of what you paid with money`;
    return sent
      ? `${what} went back the way you paid, on ${dayName(germanDay(Date.parse(sent)))}.`
      : `${what} goes back the way you paid, by ${dayName(by)}.`;
  }
  if (exchange === undefined) return "";
  const what = amounts ? centsText(exchange) : "the money";
  return `It is back as credit. As long as you have not used that, you can have ${what} instead.`;
}

/** Whether money or credit is in it, also while a new time waits; an older service says it less often. */
export const isPaid = ({ kind, state, paid, test, discount }: Booking): boolean =>
  !!paid || (kind === "play" && state === "booked" && !test && discount?.percent !== 100);

/** The discount of a booking that stands; nothing where there is none, or credits paid for all of it. */
export function discountText(booking: Booking): string {
  const { discount, state } = booking;
  if (!discount || !(isLive(booking) || state === "over")) return "";
  const { percent, normal, price } = discount;
  return percent === 100
    ? `100% discount: nothing to pay instead of ${euros(normal)}.`
    : `${percent}% discount: ${euros(price)} instead of ${euros(normal)}.`;
}

/** The button's words: what is asked for and what it costs, so that neither changes unnoticed. */
export function requestText(
  choice: Pick<Booking, "kind" | "size" | "host">,
  due: Product[],
  percent = 0,
) {
  if (choice.kind === "trial") return `Request a free trial: ${euros(0)}`;
  const { size, host } = choice;
  const what = ["Request a play session", size && sizeName(size), host && HOST_WORDS[host]];
  const free = percent === 100 ? euros(0) : "covered by your credit";
  const cost = due.length > 0 ? euros(totalOf(due, percent)) : free;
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

/** It can be joined, a little before its booked time too: by the service's clock, not the computer's. */
export const isOpen = ({ adminKey }: Pick<Booking, "adminKey">): boolean => !!adminKey;

/** Its booked time has begun and is not over, by the same clock. */
export const isRunning = ({ adminKey, early }: Pick<Booking, "adminKey" | "early">): boolean =>
  !!adminKey && !early;

/** While it can be joined before its booked time. */
export const earlyText = ({ start }: Pick<Booking, "start">): string =>
  `You and your players can join now. The run can start at ${timeOfDay(start)}.`;

/** What became of the request, in a word or two. */
export function stateName(booking: Booking): string {
  if (isRunning(booking)) return "Running now";
  if (isOpen(booking)) return "Open for joining";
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
    case "failed":
      return "Failed, our fault";
    case "over":
      return "Over";
  }
}

const BEFORE = `${EARLY_MINUTES} minutes before the start`;

/** On the address of a session's controls while they are not open; undefined if they never will be. */
export function controlsText(booking: Booking): string | undefined {
  const time = timeRange(booking);
  if (booking.state === "booked")
    return `This session is booked for ${time}. The controls open ${BEFORE}.`;
  if (booking.state === "awaiting-payment") {
    return `This session is confirmed for ${time}, but not paid yet. The controls open ${BEFORE}, once it is paid.`;
  }
  if (booking.state === "requested") {
    return `This session is asked for, for ${time}. The controls open ${BEFORE}, once it is confirmed${booking.kind === "trial" ? "" : " and paid"}.`;
  }
  return undefined;
}

export const LINK_OPENS = `Send the link to your team. It opens ${BEFORE}.`;

/** What happens next, or is to be done; `payOnline`: the lead can pay on this page; `stripe`: on Stripe's. */
export function nextText(booking: Booking, payOnline: boolean, stripe = false): string {
  const { kind, state, due } = booking;
  if (isRunning(booking)) return "Your booked time is running.";
  if (isOpen(booking)) return earlyText(booking);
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
      const limit = booking.payBy ? momentText(booking.payBy) : "its start";
      return `You get your link once ${euros(due ?? 0)} are paid.${how} It lapses if it is not paid by ${limit}.`;
    }
    case "booked":
      return LINK_OPENS;
    case "declined":
      return "We cannot offer this time. You can request another one.";
    case "lapsed":
      if (booking.payBy) return `It was not paid by ${momentText(booking.payBy)}.`;
      return kind === "trial"
        ? "It was not confirmed before its start."
        : "It was not confirmed and paid before its start.";
    case "failed":
      return (
        "It could not be played as booked. The fault was on our side, and we are sorry." +
        (kind === "trial" ? " You are welcome to ask for another free trial." : "")
      );
    case "cancelled":
    case "over":
      return "";
  }
}

/** Right after a request, or one for a new time (`moved`): `booking` as the service answered. */
export function askedText({ kind, state, due }: Booking, moved: boolean): string {
  if (state === "booked") {
    if (moved) return "The new time is confirmed. We mailed you the links.";
    const free = kind === "trial" ? "" : " Nothing is left to pay.";
    return `Confirmed.${free} We mailed you two links: one for your players, and your own.`;
  }
  if (state === "awaiting-payment") {
    const what = moved ? "The new time is confirmed" : "Confirmed";
    return `${what}. ${euros(due ?? 0)} are to be paid; we mail you how.`;
  }
  return `${moved ? "New time requested" : "Requested"}. We mail you when it is confirmed.`;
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
export const stepText = (step: Step, kind: Booking["kind"], reader: "lead" | "operator"): string =>
  plainStep(step, kind, reader) +
  (step.test ? " That was in our test phase and does not count now." : "");

function plainStep(
  { what, by, start, due, credit, money, late, freeUntil, at, day, auto, unpaid }: Step,
  kind: Booking["kind"],
  reader: "lead" | "operator",
): string {
  const lead = reader === "lead" ? "You" : "The team lead";
  const time = start && momentText(start);
  const back = money
    ? ` ${money}% of what was paid with money goes back${credit ? ", what was paid by credit is back as credit" : ""}.`
    : credit
      ? " What was paid is back as credit."
      : "";
  switch (what) {
    case "requested":
      return `${lead} requested ${time ? `a session for ${time}` : "this session"}.`;
    case "moved":
      if (!by) return `New time: ${time ?? "not recorded"}.`;
      if (by === "us") {
        const free =
          freeUntil &&
          (money
            ? ` ${reader === "lead" ? "You" : "They"} can cancel for everything back until ${momentText(freeUntil)}.`
            : ` Cancelling is free until ${momentText(freeUntil)}.`);
        return `We moved it to ${time}.${free ?? ""}`;
      }
      return `${lead} asked for a new time: ${time}.`;
    case "confirmed": {
      const who = auto ? "It was confirmed automatically" : "We confirmed it";
      const said = `${who}${time ? ` for ${time}` : ""}`;
      if (due) return `${said}. ${credit ? "After credit, " : ""}${euros(due)} left to pay.`;
      // Of one that was not written down it is not known whether it was paid by then.
      if (!at) return `${said}.`;
      const released = auto ? "the link was released" : "released the link";
      return `${said}${credit ? ", paid by credit," : ""} and ${released}.`;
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
    case "failed": {
      const given = by === "us" && reader === "operator" ? " You gave it back." : "";
      return `It failed through our fault.${given}${back}`;
    }
    case "exchanged":
      return `${lead} took the money instead of the credit.`;
    case "lapsed":
      if (unpaid) return `It lapsed: not paid in time.${back}`;
      return `It lapsed: not confirmed ${kind === "trial" ? "" : "and paid "}by its start.${back}`;
  }
}

/** "199 EUR", "159.20 EUR" */
export const euros = (amount: number): string => {
  const cents = Math.round(amount * 100);
  return cents % 100 === 0 ? `${cents / 100} EUR` : centsText(cents);
};
/** What the service asks for them: each price with `percent` off. */
export const pricesOf = (products: Product[], percent = 0): Partial<Record<Product, number>> =>
  Object.fromEntries(products.map((product) => [product, discounted(priceOf(product), percent)]));
export const totalOf = (products: Product[], percent = 0): number =>
  Object.values(pricesOf(products, percent)).reduce((sum, p) => sum + Math.round(p * 100), 0) / 100;

/** "159.20 EUR instead of 199 EUR", or only the price where nothing is taken off. */
export const priceWith = (products: Product[], percent = 0): string =>
  percent > 0
    ? `${euros(totalOf(products, percent))} instead of ${euros(totalOf(products))}`
    : euros(totalOf(products));

/** Above the choice: what the account has. */
export const offerText = ({ percent, until }: NonNullable<Account["discount"]>): string =>
  `You get a ${percent}% discount on paid sessions` +
  (until ? ` that you request until ${dayName(until)}` : "") +
  ", host included.";

/** Beside the button, for a paid session: `due` is what no credit covers. */
export function costText(due: Product[], percent = 0): string {
  if (percent === 100) {
    return "Nothing to pay: your discount covers it, and your credits stay. We confirm it first.";
  }
  if (due.length === 0) return "Covered by your credit: nothing to pay. We confirm it first.";
  const discount = percent > 0 ? `, with your ${percent}% discount` : "";
  return `Price: ${priceWith(due, percent)}${discount}. No VAT is charged (§ 19 UStG). Nothing is charged now: payment starts only after we confirm.`;
}

const PROBLEMS: Record<string, string> = {
  offline: "No answer from the server. Check your connection and try again.",
  busy: "The server has too much to do right now. Try again in a moment.",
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
  late: "Nothing was cancelled: by now it is too close to the start for what this page said. Look at it again.",
  "credit-used": "That credit is used, so it can no longer become money.",
  "money-back":
    "Money has already gone back for that session, so nothing more is given back for it here.",
  given:
    "Nothing was given back: in the meantime this team lead got a credit, or money paid back was entered. Look at the session again.",
  stripe: "Only Stripe can say that: refund it in Stripe's dashboard.",
  started: "That session has already started.",
  cancelled: "That booking is already cancelled.",
  "no-picture": "That picture no longer exists.",
  "no-booking": "That booking no longer exists.",
  "not-found": "That no longer exists.",
  "no-words": "Write something in at least one of the two fields.",
  "not-played": "You can write to us here once your team has played.",
  "feedback-used": "You have written to us 5 times. Answer one of our mails if there is more.",
  "feedback-full": "That cannot be taken right now. Try again later, or answer one of our mails.",
  "no-gift": "That is done already.",
};

export const problemText = (reason: string): string =>
  PROBLEMS[reason] ?? "That did not work. Try again.";
