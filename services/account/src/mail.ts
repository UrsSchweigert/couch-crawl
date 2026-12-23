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

export type Change = "booked" | "moved" | "upgraded" | "cancelled";

const SUBJECTS: Record<Change, string> = {
  booked: "Your Couch Crawl session is booked",
  moved: "Your Couch Crawl session has a new time",
  upgraded: "Your Couch Crawl session has more seats",
  cancelled: "Your Couch Crawl session is cancelled",
};

export function bookingMail(
  change: Change,
  booking: Booking,
  link: string,
  accountPage?: string,
): Mail {
  const when = `${new Date(booking.start).toISOString().slice(0, 16).replace("T", " ")} UTC`;
  const { size, host } = booking;
  const what = size
    ? `Play (4 hours, ${SIZE_TARIFFS[size].from} to ${SIZE_TARIFFS[size].seats} players)`
    : `Trial (1 hour, ${PLANS.trial.players} players)`;
  const lines = [`${what}\nStart: ${when}`];
  if (host && change !== "cancelled") {
    lines.push(`With a host for ${host === "kickoff" ? "the kick-off" : "the whole session"}.`);
  }
  if (change === "cancelled") {
    lines.push("The link of this session no longer works.");
    if (booking.kind === "play") {
      lines.push(`${host ? "The credits are" : "The credit is"} back in your account.`);
    }
  } else {
    lines.push(
      `Link: ${link}\nSend it to your team. It opens at the start time, without an account.`,
    );
    if (accountPage) {
      lines.push(`Sign in to start the run, or to change or cancel the booking:\n${accountPage}`);
    }
  }
  return { subject: SUBJECTS[change], text: lines.join("\n\n") };
}
