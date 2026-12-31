/**
 * What the app says otherwise than the account page: how far a payment is, but never an amount, how
 * to pay or where (D16). Everything about money comes through here; no DOM, so it is tested in Node.
 */
import type { Booking, Step } from "../../admin/src/account/api";
import {
  LINK_OPENS,
  earlyText,
  isOpen,
  isRunning,
  momentText,
  problemText,
  stepText,
} from "../../admin/src/account/words";

/** What happens next. */
export function nextText(booking: Booking): string {
  if (isRunning(booking)) return "Your booked time is running.";
  if (isOpen(booking)) return earlyText(booking);
  switch (booking.state) {
    case "requested":
      return "Waiting for our answer; we mail you. It lapses if we have not confirmed it by its start.";
    case "awaiting-payment":
      return `Your link appears here as soon as the session is released. It lapses if that has not happened by ${booking.payBy ? momentText(booking.payBy) : "its start"}.`;
    case "booked":
      return LINK_OPENS;
    case "declined":
      return "We cannot offer this time.";
    case "lapsed":
      return booking.payBy
        ? `It was still open on ${momentText(booking.payBy)}.`
        : "It was still open at its start.";
    case "failed":
      return "It could not be played as booked. The fault was on our side, and we are sorry.";
    case "cancelled":
    case "over":
      return "";
  }
}

/** Right after a new time was asked for: `booking` as the service answered. */
export function askedWords({ state }: Booking): string {
  if (state === "booked") return "The new time is confirmed. We mailed you the links.";
  if (state === "awaiting-payment") {
    return "The new time is confirmed. Your link appears here as soon as the session is released.";
  }
  return "New time requested. We mail you when it is confirmed.";
}

export function stepWords(step: Step, kind: Booking["kind"]): string {
  if (step.what !== "confirmed" || !step.due) return stepText(step, kind, "lead");
  // The page tells the amount here.
  const auto = step.auto ? { auto: true } : {};
  const plain: Step = { what: "confirmed", ...auto, ...(step.start ? { start: step.start } : {}) };
  return `${stepText(plain, kind, "lead")} It was not paid yet.`;
}

const OWN: Record<string, string> = {
  "old-page": "This app is out of date. Update it and try again.",
  "no-host": "The host is not free at that time. Choose another.",
};

export const problemWords = (reason: string): string => OWN[reason] ?? problemText(reason);
