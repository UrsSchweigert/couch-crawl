/**
 * The mails with a team lead, for the operator panel (docs/specs/accounts-booking.md, "Mails kept").
 *
 * Sent ones are written down as they go out. Received ones are put into a private store by the mail
 * service; the timer picks them up here, finds the booking they are about, keeps their text and
 * sends a copy to the operator's own inbox, so that nothing depends on the panel. Those to the public
 * address are put into their conversation too (`talks.ts`). What they say is a stranger's: it is only
 * ever text (`mime.ts`).
 */
import { inviteAddress } from "@couch-crawl/protocol";
import { createHash, createHmac, randomBytes } from "node:crypto";
import type { Booking, Database, KeptMail, Tx } from "./database";
import {
  DAY,
  HOUR,
  HELD_NOTICES,
  MAILS_FROM_STRANGERS,
  MAILS_TO_PUBLIC,
  MAILS_PER_ACCOUNT,
  MAILS_UNCONFIRMED,
  MAX_RAW_MAIL,
  type Rule,
} from "./limits";
import {
  MailRefused,
  whatText,
  whenText,
  type Attachment,
  type Mail,
  type MailSender,
} from "./mail";
import { guidesNote } from "./guides";
import { readMail, readReport, type ReadMail } from "./mime";
import { countWithin } from "./rate";
import { Refusal } from "./refusal";
import type { Talks } from "./talks";
import { withParagraph } from "./templates";
import { isLive } from "./times";

/** A private store of files; on AWS a bucket that also deletes by itself. */
export interface MailFiles {
  /** At most a thousand of those that begin with `prefix`. */
  list(prefix: string): Promise<{ key: string; size: number; at: number }[]>;
  /** The first `most` bytes. */
  get(key: string, most: number): Promise<Buffer | undefined>;
  put(key: string, data: Buffer): Promise<void>;
  /** What is not there is no failure. */
  remove(keys: string[]): Promise<void>;
}

/** Everything is gone when the program ends. */
export class MemoryMails implements MailFiles {
  readonly files = new Map<string, { data: Buffer; at: number }>();
  constructor(private readonly now: () => number = Date.now) {}
  list(prefix: string) {
    const found = [...this.files].filter(([key]) => key.startsWith(prefix));
    return Promise.resolve(found.map(([key, { data, at }]) => ({ key, size: data.length, at })));
  }
  get(key: string, most: number) {
    return Promise.resolve(this.files.get(key)?.data.subarray(0, most));
  }
  put(key: string, data: Buffer) {
    this.files.set(key, { data, at: this.now() });
    return Promise.resolve();
  }
  remove(keys: string[]) {
    for (const key of keys) this.files.delete(key);
    return Promise.resolve();
  }
}

/** Where the mail service puts what arrives, and where the texts are kept. */
export const INBOX = "inbox/";
/** The same for the public address, apart: however much comes there, answers to our mails go first. */
export const PUBLIC_INBOX = "contact/";
export const KEPT = "kept/";
/** What is not handed on waits here for a look by hand, as long as the inbox would keep it. */
export const HELD = "held/";
const keyOf = (id: string): string => `${KEPT}${id}.txt`;

/**
 * A try with guides leaves time for one without: together with the 6 s of a plain mail
 * (`sesSender.ts`) less than the 10 s that a page waits for an answer.
 */
const GUIDED_MS = 3500;

/** One look at the inbox: the function runs 30 seconds at most, and a mail may take 20 to send. */
const LOOK_MS = 5000;
const MAILS_A_LOOK = 20;
/** A copy that did not go out is tried again, each time half an hour later than the last. */
const TRIES = 5;
const AGAIN_MS = 30 * 60_000;
/** Marks of tries go after this; the inbox is emptied by then (`infra/aws/setup_replies.py`). */
const TRIED_MS = 20 * DAY;

/** As the panel shows it. */
export interface MailView {
  id: string;
  received: boolean;
  at: string;
  subject: string;
  /** Missing if a received one's text is not there (any more). */
  text?: string;
  files: string[];
  outcome?: "failed" | "unknown";
  from?: string;
  guessed?: boolean;
  doubtful?: boolean;
  forwarded?: boolean;
  talk?: string;
}

export interface CustomerMailOptions {
  database: Database;
  mail: MailSender;
  /** Where received ones are; without it none are received. */
  files?: MailFiles | undefined;
  /** Such as `reply.example.test`: answers to our mails go there. */
  replyDomain?: string | undefined;
  /** Domains whose addresses are all ours (`isOurs`): no mail is handed on to one. */
  ownDomains: string[];
  /** Makes an address of each booking that nobody can guess. */
  key: string;
  operators: string[];
  now: () => number;
  /** Where mails to the public address are put too. */
  talks: Talks;
  /** The panel's address, for the copies; empty if it is not known. */
  panel: string;
}

/**
 * Whether an address is at one of these domains or below one. On AWS nobody has a mailbox at the
 * site's own: what is sent there comes back here, or to nobody.
 */
export const isOurs = (address: string, domains: string[]): boolean =>
  isBelow(address.slice(address.lastIndexOf("@") + 1).toLowerCase(), domains);

const isBelow = (domain: string, domains: string[]): boolean =>
  domains.some((own) => domain === own || domain.endsWith(`.${own}`));

export class CustomerMails {
  constructor(private readonly options: CustomerMailOptions) {}

  /** Whether received mails can be shown. */
  get receives(): boolean {
    return !!this.options.files;
  }

  /** Whether answers arrive here whatever the operator has entered. */
  get answered(): boolean {
    return !!this.options.replyDomain;
  }

  private tokenOf(booking: string): string {
    const hmac = createHmac("sha256", this.options.key).update(`reply\n${booking}`);
    return `r-${hmac.digest("hex").slice(0, 20)}`;
  }

  /**
   * Sends to the team lead of a booking and writes it down. Rejects as the sender does. With
   * `guides` it goes once more without them if that failed: rather a mail twice than none.
   */
  async send(
    booking: { id: string; email: string },
    plain: Mail,
    guides: Attachment[] = [],
  ): Promise<void> {
    const { replyDomain } = this.options;
    const replyTo = replyDomain && `Wickwardens <${this.tokenOf(booking.id)}@${replyDomain}>`;
    let outcome: KeptMail["outcome"];
    let mail = plain;
    const hand = async (): Promise<void> => {
      await this.options.mail.send(booking.email, replyTo ? { ...mail, replyTo } : mail);
    };
    try {
      if (guides.length > 0) {
        const text = withParagraph(plain.text, guidesNote(guides));
        mail = { ...plain, text, attachments: guides, within: GUIDED_MS };
        try {
          return await hand();
        } catch {
          console.error("account: a mail did not go out with its guides, trying without");
          mail = plain;
        }
      }
      await hand();
    } catch (error) {
      outcome = error instanceof MailRefused ? "failed" : "unknown";
      throw error;
    } finally {
      await this.keep(booking.id, mail, outcome);
    }
  }

  private async keep(booking: string, mail: Mail, outcome: KeptMail["outcome"]): Promise<void> {
    const files = (mail.attachments ?? []).map(({ name }) => name);
    try {
      await this.options.database.atomically((tx) => {
        // Not of an account that was deleted meanwhile, or long ago as with an invoice sent again.
        if (!tx.bookings().some((b) => b.id === booking)) return;
        tx.putMail({
          id: randomBytes(8).toString("hex"),
          booking,
          at: this.options.now(),
          subject: mail.subject,
          text: mail.text,
          ...(files.length > 0 ? { files } : {}),
          ...(outcome ? { outcome } : {}),
        });
      });
    } catch {
      // The mail went out all the same.
      console.error("account: a sent mail could not be kept");
    }
  }

  /** How many there are of each booking. */
  counts(tx: Tx): Map<string, { sent: number; received: number }> {
    const counts = new Map<string, { sent: number; received: number }>();
    for (const { booking, received } of tx.mails()) {
      const count = counts.get(booking) ?? { sent: 0, received: 0 };
      count[received ? "received" : "sent"]++;
      counts.set(booking, count);
    }
    return counts;
  }

  /** Those of one booking, the newest first. */
  async list(booking: string): Promise<MailView[]> {
    const own = await this.options.database.atomically((tx) => {
      if (!tx.bookings().some((b) => b.id === booking)) throw new Refusal(404, "no-booking");
      return tx.mails().filter((mail) => mail.booking === booking);
    });
    own.reverse().sort((a, b) => b.at - a.at);
    return Promise.all(
      own.map(async ({ id, at, subject, text, files = [], outcome, received }) => {
        const words = received ? await this.textOf(id) : text;
        return {
          ...{ id, received: !!received, at: new Date(at).toISOString(), subject, files },
          ...(words === undefined ? {} : { text: words }),
          ...(outcome ? { outcome } : {}),
          ...received,
        };
      }),
    );
  }

  private async textOf(id: string): Promise<string | undefined> {
    try {
      return (await this.options.files?.get(keyOf(id), 1_000_000))?.toString("utf8");
    } catch {
      console.error("account: the text of a received mail could not be read");
      return undefined;
    }
  }

  /** Texts of mails whose booking is deleted. What fails here is done by `tidy`. */
  async forget(mails: KeptMail[]): Promise<void> {
    const keys = mails.filter(({ received }) => received).map(({ id }) => keyOf(id));
    if (keys.length === 0) return;
    try {
      await this.options.files?.remove(keys);
    } catch {
      console.error("account: texts of received mails could not be deleted at once");
    }
  }

  /** Picks up what has arrived (the timer). */
  async take(): Promise<void> {
    const { files, now } = this.options;
    if (!files) return;
    const began = performance.now();
    let left = MAILS_A_LOOK;
    for (const inbox of [INBOX, PUBLIC_INBOX]) {
      left = await this.takeFrom(files, inbox, left, began);
    }
    // Once an hour, as the timer comes every five minutes.
    if (now() % HOUR < 5 * 60_000) {
      await this.tidy(files);
      await this.options.talks.tidy(files);
    }
  }

  /** At most `left` of them, and says how many more a look may take. */
  private async takeFrom(
    files: MailFiles,
    inbox: string,
    left: number,
    began: number,
  ): Promise<number> {
    const { database, now } = this.options;
    if (left <= 0 || performance.now() - began > LOOK_MS) return 0;
    const waiting = await files.list(inbox);
    const due = await database.atomically((tx) =>
      waiting.filter(({ key }) => {
        const times = tx.counter(triesOf(key))?.times ?? [];
        return times.length < TRIES && now() >= (times.at(-1) ?? 0) + times.length * AGAIN_MS;
      }),
    );
    due.sort((a, b) => a.at - b.at);
    for (const mail of due.slice(0, left)) {
      if (performance.now() - began > LOOK_MS) return 0;
      try {
        await this.takeOne(files, mail);
      } catch {
        // Without the error: it may hold an address. It is tried again.
        console.error("account: a received mail could not be handled");
      }
    }
    return left - Math.min(due.length, left);
  }

  /** Texts that belong to no kept mail any more. The entry is always written before the text. */
  private async tidy(files: MailFiles): Promise<void> {
    const there = await files.list(KEPT);
    if (there.length === 0) return;
    const known = await this.options.database.atomically(
      (tx) => new Set(tx.mails().map(({ id }) => keyOf(id))),
    );
    const lost = there.map(({ key }) => key).filter((key) => !known.has(key));
    if (lost.length > 0) await files.remove(lost);
  }

  private async takeOne(
    files: MailFiles,
    { key, size, at }: { key: string; size: number; at: number },
  ): Promise<void> {
    const { database, now, talks } = this.options;
    const raw = await files.get(key, MAX_RAW_MAIL);
    // The mail service leaves one such note when it is set up.
    if (!raw || size === 0 || key.endsWith("AMAZON_SES_SETUP_NOTIFICATION")) {
      return files.remove([key]);
    }
    const mail = readMail(raw);
    // The first of each is the mail service's own; what a sender writes comes after it.
    const verdict = (name: string): string => (mail.header(name)[0] ?? "").trim();
    const failed = (name: string): boolean => /^FAIL/i.test(verdict(name));
    const infected = failed("x-ses-virus-verdict");
    // A scan that did not finish says neither yes nor no; the original then stays behind.
    const scan = verdict("x-ses-virus-verdict");
    const unscanned = !infected && scan !== "" && !/^PASS/i.test(scan);
    const from = inviteAddress(mail.from)?.toLowerCase() ?? "";
    const id = createHash("sha256").update(key).digest("hex").slice(0, 16);
    // First of all: such a report has an odd sender, and is a program's.
    if (key.startsWith(PUBLIC_INBOX) && isReport(mail)) {
      return this.takeReport(files, key, raw, mail);
    }
    const found = await database.atomically((tx) => {
      const { booking, guessed } = this.bookingOf(tx, mail, from);
      if (!booking) {
        // Nobody waits for an answer to these, and they could go round in circles.
        if (isOurs(from, this.options.ownDomains)) return { dropped: "from our own address" };
        if (isAutomatic(mail)) return { dropped: "an automatic answer" };
        // These may be a mistake, of the mail service's or of ours.
        if (failed("x-ses-spam-verdict")) return { aside: "spam" as const };
        if (!from) return { aside: "sender" as const };
      }
      const tried = tx.counter(triesOf(key))?.times ?? [];
      if (tried.length === 0) {
        if (!countWithin(tx, now(), this.limitsFor(tx, booking, key))) {
          const tell = countWithin(tx, now(), [["mails held, told", HELD_NOTICES]]);
          return { held: true as const, tell, replyTo: tx.settings()?.replyTo };
        }
        const doubt = checksFail(mail) ? "fails" : isProven(mail, from) ? undefined : "unproven";
        const talk = key.startsWith(PUBLIC_INBOX)
          ? talks.join(tx, mail, {
              ...{ id, at, from },
              ...(doubt ? { doubt } : {}),
              ...(isAutomatic(mail) ? { auto: true as const } : {}),
            })
          : undefined;
        if (booking) {
          tx.putMail({
            ...{ id, booking: booking.id, at, subject: mail.subject },
            ...(mail.files.length > 0 ? { files: mail.files } : {}),
            received: {
              from,
              ...(guessed ? { guessed } : {}),
              ...(doubt === "fails" || (guessed && doubt) ? { doubtful: true } : {}),
              ...(talk ? { talk } : {}),
            },
          });
        }
      }
      tx.putCounter(triesOf(key), { times: [...tried, now()], expires: now() + TRIED_MS });
      return {
        booking,
        guessed,
        // Missing if the operator has deleted it since the first try.
        talk: talks.of(tx, id)?.id,
        tried: tried.length,
        replyTo: tx.settings()?.replyTo,
        zone: booking && tx.account(booking.email)?.zone,
      };
    });
    if (found.dropped !== undefined) {
      console.log(`account: a received mail was dropped: ${found.dropped}`);
      return files.remove([key]);
    }
    if (found.aside) {
      console.log(`account: a received mail was set aside: ${found.aside}`);
      return this.setAside(files, key, raw, `${found.aside}/`);
    }
    if (found.held) return this.holdBack(files, key, raw, found);
    if (found.booking) await files.put(keyOf(id), Buffer.from(textWithNote(mail)));
    if (found.talk) await talks.keep(files, id, mail, textWithNote(mail));
    // The mail service takes some files from nobody: the second try goes without.
    const whole =
      !infected && !unscanned && size <= MAX_RAW_MAIL && found.tried === 0 ? raw : undefined;
    const copy = this.copyOf(mail, from, found, whole, infected);
    const inboxes = this.inboxes(found.replyTo);
    // Nobody to hand it to: it stays where it is, and is not marked as handed on.
    if (inboxes.length === 0) throw new Error("no inbox");
    for (const inbox of inboxes) await this.options.mail.send(inbox, copy);
    await files.remove([key]);
    await database.atomically((tx) => {
      tx.deleteCounter(triesOf(key));
      const kept = tx.mails().find((m) => m.id === id);
      if (kept?.received) tx.putMail({ ...kept, received: { ...kept.received, forwarded: true } });
      talks.markForwarded(tx, id);
    });
  }

  /**
   * A report on a mail of ours. Only the mail service's own counts, as it tells the sender of every
   * answer that does not arrive: from anybody else it would be their words under our name.
   */
  private async takeReport(
    files: MailFiles,
    key: string,
    raw: Buffer,
    mail: ReadMail,
  ): Promise<void> {
    const { database, now, talks, panel } = this.options;
    const drop = (what: string): Promise<void> => {
      console.log(`account: a received mail was dropped: ${what}`);
      return files.remove([key]);
    };
    const from = inviteAddress(mail.from)?.toLowerCase() ?? "";
    if (!isOfMailService(mail, from)) {
      return drop("an automatic answer, a delivery report that is not from the mail service");
    }
    const report = readReport(raw);
    const back =
      report &&
      (await database.atomically((tx) => {
        const tried = tx.counter(triesOf(key))?.times ?? [];
        // Marked already, but the operator was not told: only then once more.
        const found = talks.returned(tx, report, tried.length > 0);
        if (!found) return undefined;
        tx.putCounter(triesOf(key), { times: [...tried, now()], expires: now() + TRIED_MS });
        return { ...found, replyTo: tx.settings()?.replyTo };
      }));
    if (!back) return drop("an automatic answer, a delivery report with nothing to do");
    await talks.keepWhy(files, back.id, report!.why);
    // In nobody's words but ours. What the other server says is in the panel only.
    const notice: Mail = {
      subject: "Wickwardens: an answer came back",
      text:
        `Your answer to ${back.to} from the operator panel came back: it was not delivered.\n` +
        (report!.status ? `Code of the mail server: ${report!.status}\n` : "") +
        (panel ? `${panel}#mails/${back.talk}\n` : ""),
      headers: FORWARDED,
    };
    for (const inbox of this.inboxes(back.replyTo)) await this.options.mail.send(inbox, notice);
    await files.remove([key]);
    await database.atomically((tx) => tx.deleteCounter(triesOf(key)));
  }

  /** What a mail counts against. */
  private limitsFor(tx: Tx, booking: Booking | undefined, key: string): [string, Rule[]][] {
    if (!booking) {
      return key.startsWith(PUBLIC_INBOX)
        ? [["mails to the public address", MAILS_TO_PUBLIC]]
        : [["mails from strangers", MAILS_FROM_STRANGERS]];
    }
    const account = createHmac("sha256", this.options.key).update(`mails\n${booking.email}`);
    const own: [string, Rule[]] = [
      `mails of ${account.digest("hex").slice(0, 20)}`,
      MAILS_PER_ACCOUNT,
    ];
    const confirmed = tx
      .bookings()
      .some(({ email, state }) => email === booking.email && state === "booked");
    return confirmed ? [own] : [own, ["mails of the unconfirmed", MAILS_UNCONFIRMED]];
  }

  private async setAside(files: MailFiles, key: string, raw: Buffer, folder = ""): Promise<void> {
    await files.put(`${HELD}${folder}${key.slice(key.lastIndexOf("/") + 1)}`, raw);
    await files.remove([key]);
  }

  /** Over the day's limit: set aside, not deleted, and the operator is told once a day. */
  private async holdBack(
    files: MailFiles,
    key: string,
    raw: Buffer,
    { tell, replyTo }: { tell: boolean; replyTo: string | undefined },
  ): Promise<void> {
    await this.setAside(files, key, raw);
    console.error("account: too many mails arrive; one is held back");
    if (!tell) return;
    const notice: Mail = {
      subject: "Wickwardens: mails are being held back",
      text:
        "More mails arrived than are handled in a day. Those over the limit are not shown in the " +
        "panel and not handed on.\nThey wait for 14 days in the mail bucket, under held/.\n",
    };
    for (const inbox of this.inboxes(replyTo)) await this.options.mail.send(inbox, notice);
  }

  /** By the address that was answered; else by the sender's, whose likeliest booking it is. */
  private bookingOf(tx: Tx, mail: ReadMail, from: string): { booking?: Booking; guessed?: true } {
    const bookings = tx.bookings();
    const to = ["to", "cc", "delivered-to", "x-original-to", "received"]
      .flatMap((name) => mail.header(name))
      .join(" ")
      .toLowerCase();
    const tokens = new Set(to.match(/\br-[0-9a-f]{20}(?=@)/g));
    const answered = tokens.size > 0 && bookings.find(({ id }) => tokens.has(this.tokenOf(id)));
    if (answered) return { booking: answered };
    const theirs = bookings.filter(({ email }) => from !== "" && email === from);
    const at = this.options.now();
    const distance = (booking: Booking): number =>
      Math.abs(booking.start - at) + (isLive(booking) ? 0 : 365 * DAY);
    const [likeliest] = theirs.sort((a, b) => distance(a) - distance(b));
    return likeliest ? { booking: likeliest, guessed: true } : {};
  }

  /** The operator's own: never the address that the copies would come back to. */
  private inboxes(replyTo: string | undefined): string[] {
    const { operators, ownDomains } = this.options;
    const outside = (address: string): boolean => !isOurs(address, ownDomains);
    const entered = replyTo && outside(replyTo) ? [replyTo] : [];
    return entered.length > 0 ? entered : operators.filter(outside);
  }

  /** The first words of a copy. */
  private whereToAnswer(from: string, talk: string | undefined): string {
    const { talks, panel } = this.options;
    const { address, answering } = talks.state;
    if (!talk || !answering || !panel || !from) {
      return `A mail to Wickwardens. Your answer goes to ${from || "nobody: there is no address"}.`;
    }
    return (
      `A mail to ${address}. Answer it in the operator panel, then the answer comes from ` +
      `${address}:\n${panel}#mails/${talk}\n\nIf you answer this copy instead, your answer goes to ` +
      `${from} and shows the address of your own mailbox.`
    );
  }

  private copyOf(
    mail: ReadMail,
    from: string,
    {
      booking,
      guessed,
      zone,
      talk,
    }: {
      booking?: Booking | undefined;
      guessed?: true | undefined;
      zone?: string | undefined;
      talk?: string | undefined;
    },
    whole: Buffer | undefined,
    infected: boolean,
  ): Mail {
    const sure = guessed ? " (found by the sender's address only: not certain)" : "";
    const about = booking
      ? `${whatText(booking)}, ${whenText(booking.start, zone)}, ${booking.email}${sure}`
      : "none was found for this sender";
    const files = mail.files.length === 0 ? "" : `Files: ${mail.files.join(", ")}\n`;
    const original = infected
      ? "The mail service has found a virus in it: the original is not attached."
      : whole
        ? "The original is attached. Open files in it only if you expect them."
        : "The original is not attached: too large, not scanned for viruses, or not accepted.";
    const doubt = checksFail(mail)
      ? " (the checks speak against this sender)"
      : (guessed || !booking) && !isProven(mail, from)
        ? " (no check confirms this sender)"
        : "";
    return {
      subject: `Fwd: ${mail.subject || "(no subject)"}`,
      text:
        `${this.whereToAnswer(from, talk)}\n\n` +
        `From: ${from || "unknown"}${doubt}\nBooking: ${about}\n${files}${original}\n\n` +
        `----------\n\n${textWithNote(mail)}\n`,
      ...(from ? { replyTo: from } : {}),
      headers: FORWARDED,
      ...(whole
        ? {
            attachments: [{ name: "original.eml", type: "application/octet-stream", data: whole }],
          }
        : {}),
    };
  }
}

const triesOf = (key: string): string => `mail ${key}`;

/** No program is to answer a copy: whoever wrote would get the operator's out-of-office notice. */
const FORWARDED = { "Auto-Submitted": "auto-forwarded", "X-Auto-Response-Suppress": "All" };

/**
 * The results of the mail service's checks, one after the other. What a sender can choose (names in
 * quotes, remarks in brackets) is taken out first, as it may look like a result. None if anything is
 * odd about them. The first header is the mail service's own.
 */
function checksOf(mail: ReadMail): string[] {
  let text = mail.header("authentication-results")[0] ?? "";
  text = text.replace(/"(?:[^"\\]|\\.)*"/g, "");
  for (let depth = 0; depth < 5; depth++) text = text.replace(/\([^()]*\)/g, " ");
  const [server = "", ...results] = text.split(";").map((part) => part.trim().toLowerCase());
  return server === "amazonses.com" && !/["()]/.test(text) ? results : [];
}

/** A clear no, wherever it stands: many honest senders have set up none of this. */
const checksFail = (mail: ReadMail): boolean =>
  /\bdmarc=fail\b/i.test(mail.header("authentication-results")[0] ?? "");

/**
 * Whether the sender's domain itself is vouched for: by DMARC, or by SPF or DKIM for that domain or
 * one above or below it. A pass for any other domain says only who has sent it, not for whom.
 */
function isProven(mail: ReadMail, from: string): boolean {
  const domain = from.slice(from.lastIndexOf("@") + 1);
  const fits = (other: string | undefined): boolean =>
    !!other && (isBelow(other, [domain]) || isBelow(domain, [other]));
  const results = checksOf(mail);
  const only = (pattern: RegExp): string | undefined => {
    const found = results.filter((result) => pattern.test(result));
    return found.length === 1 ? found[0] : undefined;
  };
  const dmarc = /^dmarc=pass\s+header\.from=([\w.-]+)$/.exec(only(/^dmarc=/) ?? "");
  if (dmarc) return isBelow(domain, [dmarc[1]!]);
  const envelope = /^envelope-from=\S*@([\w.-]+)$/.exec(only(/^envelope-from=/) ?? "");
  if (/^spf=pass\b/.test(only(/^spf=/) ?? "") && fits(envelope?.[1])) return true;
  return results.some((result) =>
    fits(/^dkim=pass\s+header\.[id]=(?:\S*@)?([\w.-]+)$/.exec(result)?.[1]),
  );
}

/**
 * Out of office, or "could not be delivered" about a mail that somebody sent in our name. Not what
 * a program sends of its own accord (`auto-generated`), such as a notice from Apple.
 */
const isAutomatic = (mail: ReadMail): boolean =>
  /^auto-replied\b/i.test(mail.header("auto-submitted")[0] ?? "") ||
  /^auto_reply\b/i.test(mail.header("precedence")[0] ?? "") ||
  [...mail.header("x-autoreply"), ...mail.header("x-autorespond")].length > 0 ||
  isReport(mail);

/** "Could not be delivered", or that it is late. */
const isReport = (mail: ReadMail): boolean =>
  /^multipart\/report\b.*\bdelivery-status\b/i.test(mail.header("content-type")[0] ?? "");

/** Where the mail service writes its own reports from. */
const MAIL_SERVICE = ["amazonses.com"];

/**
 * Whether the mail service itself wrote this. Anybody can write a report that looks like one. Two
 * senders are none: a check may be about the one and the page show the other.
 */
const isOfMailService = (mail: ReadMail, from: string): boolean =>
  mail.header("from").length === 1 &&
  isOurs(from, MAIL_SERVICE) &&
  !checksFail(mail) &&
  isProven(mail, from);

const textWithNote = ({ text, cut }: ReadMail): string =>
  cut ? `${text}\n\n[The rest is cut off here.]` : text || "[No text.]";
