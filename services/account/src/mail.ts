/** The mails to a team lead, and the sender behind an interface. */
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

export type Change = "booked" | "moved" | "cancelled";

const SUBJECTS: Record<Change, string> = {
  booked: "Your Couch Crawl session is booked",
  moved: "Your Couch Crawl session has a new time",
  cancelled: "Your Couch Crawl session is cancelled",
};

export function bookingMail(
  change: Change,
  booking: Booking,
  link: string,
  accountPage?: string,
): Mail {
  const when = `${new Date(booking.start).toISOString().slice(0, 16).replace("T", " ")} UTC`;
  const what =
    booking.kind === "trial" ? "Trial (1 hour, 2 players)" : "Play (4 hours, 10 players)";
  const lines = [`${what}\nStart: ${when}`];
  if (change === "cancelled") {
    lines.push("The link of this session no longer works.");
    if (booking.kind === "play") lines.push("The credit is back in your account.");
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
