/** The mails to a team lead, and the sender behind an interface. */
import { SIZE_TARIFFS } from "@couch-crawl/protocol";
import { PLANS } from "../../game/src/limits";
import type { Booking } from "./database";

export interface Mail {
  subject: string;
  text: string;
}

export interface MailSender {
  send(address: string, mail: Mail): Promise<void>;
}

/** Local mode only: the sign-in code is read off the console. */
export const consoleMail: MailSender = {
  send: async (address, { subject, text }) => {
    console.log(`--- mail to ${address}\nSubject: ${subject}\n\n${text}\n---`);
  },
};

export const signInMail = (code: string): Mail => ({
  subject: "Your Couch Crawl sign-in code",
  text:
    `Your code: ${code}\n\nIt works once, for 10 minutes. ` +
    "If you did not ask for it, ignore this mail.",
});

export type Change = "booked" | "payment" | "declined" | "moved" | "rerequested" | "cancelled";

const SUBJECTS: Record<Change, string> = {
  booked: "Your Couch Crawl session is confirmed",
  payment: "Your Couch Crawl request is confirmed: payment is next",
  declined: "Your Couch Crawl request is declined",
  moved: "Your Couch Crawl session has a new time",
  rerequested: "Your new Couch Crawl time waits for confirmation",
  cancelled: "Your Couch Crawl session is cancelled",
};

const when = (start: number): string =>
  `${new Date(start).toISOString().slice(0, 16).replace("T", " ")} UTC`;

function what({ size }: Booking): string {
  return size
    ? `Play (4 hours, ${SIZE_TARIFFS[size].from} to ${SIZE_TARIFFS[size].seats} players)`
    : `Trial (1 hour, ${PLANS.trial.players} players)`;
}

export interface MailDetails {
  accountPage?: string | undefined;
  /** Whether the lead can pay on the account page. */
  payOnline?: boolean;
  /** EUR still to pay. */
  due?: number;
}

/** To the team lead. The link goes out only for a booking that is confirmed and paid. */
export function bookingMail(
  change: Change,
  booking: Booking,
  link: string,
  { accountPage, payOnline, due }: MailDetails = {},
): Mail {
  const { host } = booking;
  const lines = [`${what(booking)}\nStart: ${when(booking.start)}`];
  const gone = change === "cancelled" || change === "declined";
  if (host && !gone) {
    lines.push(`With a host for ${host === "kickoff" ? "the kick-off" : "the whole session"}.`);
  }
  if (gone) {
    if (change === "cancelled") lines.push("There is no link to this session any more.");
    if (booking.held.length > 0) lines.push("What was paid is back in your account as credit.");
  } else if (booking.state === "booked") {
    lines.push(
      `Link: ${link}\nSend it to your team. It opens at the start time, without an account.`,
    );
  } else if (booking.state === "awaiting-payment") {
    lines.push(`To pay: ${due} EUR, VAT included.`);
    lines.push(
      payOnline
        ? "Pay on your account page. The link follows once it is paid."
        : "Payment details follow from the organiser. The link follows once it is paid.",
    );
    lines.push("If it is not paid by the start time, the request lapses.");
  } else {
    lines.push("We confirm it or decline it by mail. Until then there is no link.");
  }
  if (!gone && accountPage) {
    lines.push(`Sign in to see, change or cancel it:\n${accountPage}`);
  }
  return { subject: SUBJECTS[change], text: lines.join("\n\n") };
}

/** To the operator, about a request that waits. */
export function requestMail(booking: Booking, operatorPage?: string): Mail {
  const lines = [`${booking.email}\n${what(booking)}\nStart: ${when(booking.start)}`];
  if (booking.host) {
    lines.push(`Asks for a host for ${booking.host === "kickoff" ? "the kick-off" : "all of it"}.`);
  }
  lines.push(
    `Confirm or decline it in the operator panel.${operatorPage ? `\n${operatorPage}` : ""}`,
  );
  return { subject: "Couch Crawl: a session request", text: lines.join("\n\n") };
}
