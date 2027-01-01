/**
 * What a team lead tells us after a session: feedback for us, and a testimonial that we may quote if
 * they say so (docs/specs/accounts-booking.md, "As built: feedback and testimonials"). A testimonial
 * is not bought: nothing of the thank-you that follows one is said before it is sent, neither by the
 * mails nor by any answer of this service. Nothing is published by the service.
 */
import { MAX_FEEDBACK, MAX_SHOWN_AS, MAX_TESTIMONIAL, resultOf } from "@couch-crawl/protocol";
import type { Account, Booking, Database, Feedback, Tx } from "./database";
import { giveThanks } from "./discounts";
import {
  FEEDBACK_IN_ALL,
  GIFT_MONTHS,
  GIFT_PERCENT,
  MAX_FEEDBACK_PER_ACCOUNT,
  MAX_FEEDBACK_TEXT,
} from "./limits";
import { toMail, type MailSender } from "./mail";
import { plainText } from "./mime";
import { countWithin } from "./rate";
import { Refusal } from "./refusal";
import type { Secrets } from "./secrets";
import { FORWARD_NOTE, render } from "./templates";
import { dayText, endOf, germanMonthsAfter } from "./times";
import { playedOf } from "./totals";

/** For the team lead's page. Missing for one who has not played and has written nothing. */
export interface FeedbackView {
  /** When they last wrote. */
  sent?: string;
  /** The thank-you for a testimonial, while no address is chosen. Only after one was sent. */
  gift?: { percent: number; months: number };
}

/** For the operator. */
export interface FeedbackEntry extends Omit<Feedback, "at"> {
  at: string;
}

export interface Untold {
  email: string;
  to: string;
  until: string;
}

export interface FeedbackOptions {
  database: Database;
  mail: MailSender;
  secrets: Secrets;
  now: () => number;
  accountPage?: string | undefined;
  /** Where answers to our mails arrive. */
  replyDomain?: string | undefined;
}

/** Whether there was a session to write about: it was played, or we have mailed pictures of it. */
const wasPlayed = (booking: Booking, now: number): boolean =>
  booking.state === "booked" &&
  (booking.thanked !== undefined || (endOf(booking) <= now && !!resultOf(playedOf(booking))));

const lengthOf = ({ feedback, testimonial, name, role, company }: Partial<Feedback>): number =>
  [feedback, testimonial, name, role, company].reduce((sum, text) => sum + (text?.length ?? 0), 0);

/** Undefined for nothing; refused if it is no text or too long. */
function words(value: unknown, most: number, lines: boolean): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > most) throw new Refusal(400, "bad-request");
  const text = plainText(lines ? value : value.replace(/\s+/g, " ")).trim();
  return text === "" ? undefined : text;
}

export class FeedbackBox {
  constructor(private readonly options: FeedbackOptions) {}

  /** Also once the session itself is forgotten, for whoever wrote about one before. */
  private mayWrite(tx: Tx, email: string): boolean {
    return (
      tx.bookings().some((b) => b.email === email && wasPlayed(b, this.options.now())) ||
      tx.feedback().some((entry) => entry.email === email)
    );
  }

  private accountOf(tx: Tx, email: string): Account {
    const account = tx.account(email);
    if (!account) throw new Refusal(404, "no-account");
    return account;
  }

  view(email: string): Promise<FeedbackView | undefined> {
    return this.options.database.atomically((tx) => {
      const own = tx.feedback().filter((entry) => entry.email === email);
      const { offered, gifted } = this.accountOf(tx, email);
      const open = !!offered && !gifted;
      if (!open && !this.mayWrite(tx, email)) return undefined;
      const last = Math.max(0, ...own.map(({ at }) => at));
      return {
        ...(last ? { sent: new Date(last).toISOString() } : {}),
        ...(open ? { gift: { percent: GIFT_PERCENT, months: GIFT_MONTHS } } : {}),
      };
    });
  }

  /** One or both of the texts. */
  async send(email: string, given: Record<string, unknown>): Promise<void> {
    const { database, now, secrets } = this.options;
    const feedback = words(given.feedback, MAX_FEEDBACK, true);
    const testimonial = words(given.testimonial, MAX_TESTIMONIAL, true);
    const shown = {
      name: words(given.name, MAX_SHOWN_AS, false),
      role: words(given.role, MAX_SHOWN_AS, false),
      company: words(given.company, MAX_SHOWN_AS, false),
    };
    const { publish = false } = given;
    if (typeof publish !== "boolean") throw new Refusal(400, "bad-request");
    if (!feedback && !testimonial) throw new Refusal(400, "no-words");
    await database.atomically((tx) => {
      const account = this.accountOf(tx, email);
      const all = tx.feedback();
      const own = all.filter((entry) => entry.email === email);
      if (!this.mayWrite(tx, email)) throw new Refusal(409, "not-played");
      const entry: Feedback = {
        ...{ id: secrets.token().slice(0, 32), email, at: now() },
        ...(feedback ? { feedback } : {}),
        // Without a testimonial there is nothing that a name could stand under.
        ...(testimonial
          ? {
              testimonial,
              ...Object.fromEntries(Object.entries(shown).filter(([, text]) => text)),
              ...(publish ? { publish } : {}),
              // They had seen by then what follows one.
              ...(account.offered ? { knew: true as const } : {}),
            }
          : {}),
      };
      const room = all.reduce((sum, kept) => sum + lengthOf(kept), lengthOf(entry));
      if (own.length >= MAX_FEEDBACK_PER_ACCOUNT) throw new Refusal(429, "feedback-used");
      if (room > MAX_FEEDBACK_TEXT) throw new Refusal(503, "feedback-full");
      if (!countWithin(tx, now(), [["feedback", FEEDBACK_IN_ALL]]))
        throw new Refusal(429, "too-many");
      tx.putFeedback(entry);
      if (testimonial && !account.offered) tx.putAccount({ ...account, offered: now() });
    });
  }

  /**
   * The thank-you for a testimonial: a discount for an address that the lead chooses, once for each
   * account. The answer is the same whatever that address has already. We never write to it: the lead
   * gets a mail to forward. `mailed`: whether that one went out.
   */
  async give(email: string, to: string): Promise<{ until: string; mailed: boolean }> {
    const { database, mail, now, accountPage, replyDomain } = this.options;
    const until = germanMonthsAfter(now(), GIFT_MONTHS);
    const sent = await database.atomically((tx) => {
      const account = this.accountOf(tx, email);
      if (!account.offered || account.gifted) throw new Refusal(409, "no-gift");
      giveThanks(tx, to, GIFT_PERCENT, until);
      // Marked before the mail goes, so that a cut-off in between is seen too.
      tx.putAccount({ ...account, gifted: now(), untold: { to, until } });
      const values = {
        ...{ address: to, percent: String(GIFT_PERCENT), until: dayText(until) },
        forward_note: to === email ? "" : FORWARD_NOTE,
        account_page: accountPage ?? "",
        privacy_page: accountPage ? new URL("../#privacy", accountPage).href : "",
      };
      // Not the operator's own mailbox where there is an address that leads to it.
      const replyTo = replyDomain ? `Wickwardens <answers@${replyDomain}>` : tx.settings()?.replyTo;
      return toMail(render(tx.templates(), "gift", values), replyTo ? { replyTo } : {});
    });
    try {
      await mail.send(email, sent);
    } catch {
      // The discount counts all the same. The page says so, and the operator sees whom to tell.
      console.error("account: a mail about a discount could not be sent");
      return { until, mailed: false };
    }
    try {
      await this.markTold(email);
    } catch {
      // It went out all the same.
      console.error(
        "account: a mail about a discount was sent, but that could not be written down",
      );
    }
    return { until, mailed: true };
  }

  /** The mail went out, or the operator has told them. */
  markTold(email: string): Promise<void> {
    return this.options.database.atomically((tx) => {
      const account = tx.account(email);
      if (!account?.untold) return;
      delete account.untold;
      tx.putAccount(account);
    });
  }

  /** Team leads whose mail about the discount did not go out, or may not have. */
  untold(): Promise<Untold[]> {
    return this.options.database.atomically((tx) =>
      tx.accounts().flatMap(({ email, untold }) => (untold ? [{ email, ...untold }] : [])),
    );
  }

  /** The newest first. */
  list(): Promise<FeedbackEntry[]> {
    return this.options.database.atomically((tx) =>
      tx
        .feedback()
        .sort((a, b) => b.at - a.at)
        .map((entry) => ({ ...entry, at: new Date(entry.at).toISOString() })),
    );
  }

  /** By the operator, such as when a team lead takes back what they wrote. */
  remove(id: unknown): Promise<void> {
    return this.options.database.atomically((tx) => {
      if (!tx.feedback().some((entry) => entry.id === id)) throw new Refusal(404, "not-found");
      tx.deleteFeedback(id as string);
    });
  }
}
