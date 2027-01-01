/** The mails, and the sender behind an interface. The words are in `templates.ts`. */
import { SIZE_TARIFFS, type MailTemplate } from "@couch-crawl/protocol";
import { PLANS } from "../../game/src/limits";
import type { Booking } from "./database";

export interface Mail {
  /** Instead of the sender of all others: an address this service may write as. */
  from?: string;
  subject: string;
  text: string;
  replyTo?: string;
  attachments?: Attachment[];
  /** More headers, of plain characters. */
  headers?: Record<string, string>;
  /** How long the mail service may take, in ms, where another try follows. */
  within?: number;
}

export interface Attachment {
  name: string;
  type: string;
  data: Buffer;
}

/** The mail service has answered that it does not take the mail: it did not go out. */
export class MailRefused extends Error {}

export interface MailSender {
  /**
   * Rejects with `MailRefused`, or with anything else if it may have gone out all the same. Gives the
   * Message-ID that the mail service has put on it, if that is known.
   */
  send(address: string, mail: Mail): Promise<string | void>;
}

export const toMail = ({ subject, body }: MailTemplate, more: Partial<Mail> = {}): Mail => ({
  subject,
  text: body,
  ...more,
});

/** Local mode only: the sign-in code is read off the console. */
export const consoleMail: MailSender = {
  send: async (address, { subject, text, attachments = [] }) => {
    const attached = attachments
      .map(({ name, data }) => `\n[${name}, ${data.length} bytes]`)
      .join("");
    console.log(`--- mail to ${address}\nSubject: ${subject}\n\n${text}${attached}\n---`);
  },
};

/** Whether it names a time zone that this program knows. */
export function isZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !/^[A-Za-z0-9_+/-]{1,64}$/.test(zone)) return false;
  try {
    return !!new Intl.DateTimeFormat("en-GB", { timeZone: zone });
  } catch {
    return false;
  }
}

/** "Tue, 5 January 2027, 14:00 CET (Europe/Berlin)", as on the account page; else in UTC. */
export function whenText(start: number, zone?: string): string {
  const part = (options: Intl.DateTimeFormatOptions): string =>
    new Intl.DateTimeFormat("en-GB", { ...options, timeZone: zone ?? "UTC" }).format(start);
  // The weekday apart: whether a comma follows it depends on the runtime.
  const day = `${part({ weekday: "short" })}, ${part({ day: "numeric", month: "long", year: "numeric" })}`;
  const time = part({ hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
  return `${day}, ${time}${zone && zone !== "UTC" ? ` (${zone})` : ""}`;
}

export function whatText({ size, host }: Pick<Booking, "size" | "host">): string {
  const session = size
    ? `Play (4 hours, ${SIZE_TARIFFS[size].from} to ${SIZE_TARIFFS[size].seats} players)`
    : `Trial (1 hour, ${PLANS.trial.players} players)`;
  if (!host) return session;
  return `${session}, with a host for ${host === "kickoff" ? "the kick-off" : "the whole session"}`;
}
