/** The mails, and the sender behind an interface. The words are in `templates.ts`. */
import { SIZE_TARIFFS, type MailTemplate } from "@couch-crawl/protocol";
import { PLANS } from "../../game/src/limits";
import type { Booking } from "./database";

export interface Mail {
  subject: string;
  text: string;
  replyTo?: string;
  attachment?: { name: string; type: string; data: Buffer };
}

export interface MailSender {
  send(address: string, mail: Mail): Promise<void>;
}

export const toMail = ({ subject, body }: MailTemplate, more: Partial<Mail> = {}): Mail => ({
  subject,
  text: body,
  ...more,
});

/** Local mode only: the sign-in code is read off the console. */
export const consoleMail: MailSender = {
  send: async (address, { subject, text, attachment }) => {
    const attached = attachment ? `\n[${attachment.name}, ${attachment.data.length} bytes]` : "";
    console.log(`--- mail to ${address}\nSubject: ${subject}\n\n${text}${attached}\n---`);
  },
};

export const whenText = (start: number): string =>
  `${new Date(start).toISOString().slice(0, 16).replace("T", " ")} UTC`;

export function whatText({ size, host }: Pick<Booking, "size" | "host">): string {
  const session = size
    ? `Play (4 hours, ${SIZE_TARIFFS[size].from} to ${SIZE_TARIFFS[size].seats} players)`
    : `Trial (1 hour, ${PLANS.trial.players} players)`;
  if (!host) return session;
  return `${session}, with a host for ${host === "kickoff" ? "the kick-off" : "the whole session"}`;
}
