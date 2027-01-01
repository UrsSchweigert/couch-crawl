/**
 * The conversations at the public address, for the operator panel (docs/specs/accounts-booking.md,
 * "Answering mails to info@"). Anybody can write there, so everything that arrives is a stranger's:
 * it is kept and quoted as text only (`mime.ts`), and nothing of it gets into the head of a mail but
 * a subject that is encoded and a Message-ID of plain characters.
 *
 * Who wrote when is in the database; each text is a file of its own in the mail store.
 */
import { createHash, randomBytes } from "node:crypto";
import type { Database, Talk, TalkMail, TalksDropped, Tx } from "./database";
import { lastOf } from "./database";
import {
  ANSWERS_IN_ALL,
  DAY,
  MAX_ANSWER_TEXT,
  MAX_QUOTE,
  RETURNED_MS,
  TALK_RENEW_DAYS,
} from "./limits";
import { MailRefused, type MailSender } from "./mail";
import { KEPT, isOurs, type MailFiles } from "./mails";
import { plainText, type ReadMail, type Report } from "./mime";
import { countWithin } from "./rate";
import { Refusal } from "./refusal";

export const TALKS = "talks/";
const keyOf = (id: string): string => `${TALKS}${id}.json`;
/** Where a mail that was also put with a booking has its text there (`mails.ts`). */
const bookingKeyOf = (id: string): string => `${KEPT}${id}.txt`;
/** Texts that are written anew in one look. */
const RENEWED_A_LOOK = 20;
const MAX_FILE = 1_000_000;
/** The mail store takes no more in one call. */
const REMOVED_AT_ONCE = 1000;

/** The file of a mail. */
interface Text {
  text: string;
  /** Of ours: what went out below it. */
  quoted?: string;
  /** Names of attached files; the files are in the copy that went to the operator's own inbox. */
  files?: string[];
  /** Its Message-ID as it came, for the answer to it. */
  message?: string;
  /** Of ours: what the mail server said that sent it back. */
  why?: string;
}

/** As the list shows it. */
export interface TalkLine {
  id: string;
  subject: string;
  /** Who wrote last. */
  with: string;
  at: string;
  mails: number;
  waits: boolean;
  /** Our last answer came back, and nothing was done about it since. */
  returned?: boolean;
}

export interface TalkMailView {
  id: string;
  at: string;
  with: string;
  ours: boolean;
  /** Missing if it is not there (any more). */
  text?: string;
  quoted?: string;
  files: string[];
  unsure?: boolean;
  /** Ours came back, with what the mail server said about it. */
  returned?: boolean;
  why?: string;
  /** A program's answer. */
  auto?: boolean;
  doubt?: "fails" | "unproven";
  forwarded?: boolean;
}

export interface TalksOptions {
  database: Database;
  mail: MailSender;
  files?: MailFiles | undefined;
  /** The public address. */
  address: string;
  /** Whether this service may write as it (`infra/aws/setup_replies.py --answer`). */
  answering: boolean;
  /** Domains whose addresses are all ours: none of them gets an answer. */
  ownDomains: string[];
  operators: string[];
  now: () => number;
}

/** What is known of a mail that has just arrived. */
export interface Arrived {
  id: string;
  at: number;
  from: string;
  doubt?: TalkMail["doubt"];
  /** A program's: an answer such as out of office, or something that it sent of its own accord. */
  auto?: "reply" | "program";
}

/** An answer of ours that came back. */
export interface Returned {
  to: string;
  talk: string;
  why: string;
}

/** Plain characters only, so that it can go into the head of an answer as it is. */
const MESSAGE_ID = /<[!-;=?-~]{1,250}>/g;
const messageIds = (values: string[]): string[] => values.join(" ").match(MESSAGE_ID) ?? [];
const printOf = (id: string): string => createHash("sha256").update(id).digest("hex").slice(0, 16);

/** Without "Re:", "AW:" and the like, however many. */
export const bareSubject = (subject: string): string =>
  subject.replace(/^(?:\s*(?:re|aw|antw|fwd?|wg)(?:\[\d{1,3}\])?\s*:)+/i, "").trim();

/** Not a program's answer, unless there is nothing else. */
function newestOfTheirs(mails: TalkMail[]): TalkMail | undefined {
  const theirs = mails.filter(({ ours }) => !ours);
  return theirs.filter(({ auto }) => !auto).at(-1) ?? theirs.at(-1);
}

const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{16}$/.test(value);

/** Below the answer, as mail programs do it. In no language, as the answer may be in any. */
export function quoteOf(from: string, at: number, text: string): string {
  const time = new Date(at).toISOString().slice(0, 16).replace("T", " ");
  const cut = text.length > MAX_QUOTE ? `${text.slice(0, MAX_QUOTE).trimEnd()}\n[...]` : text;
  const lines = plainText(cut).split("\n");
  return [`${from}, ${time} UTC:`, ...lines.map((line) => `> ${line}`.trimEnd())].join("\n");
}

/** The text without these addresses, whoever wrote them there. */
const without = (text: string, addresses: string[]): string =>
  addresses.reduce((rest, address) => {
    const literal = address.replace(/[^a-z0-9@]/gi, "\\$&");
    return rest.replace(new RegExp(literal, "gi"), "[...]");
  }, text);

export class Talks {
  constructor(private readonly options: TalksOptions) {}

  /** What the panel says above the list. */
  get state(): { address: string; receiving: boolean; answering: boolean } {
    const { address, files, answering } = this.options;
    return { address, receiving: !!files, answering: answering && !!files };
  }

  /** Puts a mail that has just arrived into its conversation, or begins one. Gives its id. */
  join(tx: Tx, mail: ReadMail, { id, at, from, doubt, auto }: Arrived): string {
    const own = messageIds(mail.header("message-id"))[0];
    const named = ["in-reply-to", "references"].flatMap((name) => messageIds(mail.header(name)));
    const refs = new Set(named.slice(-50).map(printOf));
    const talks = tx.talks().sort((a, b) => lastOf(b) - lastOf(a));
    const subject = bareSubject(mail.subject);
    const talk =
      talks.find(({ mails }) => mails.some(({ ref }) => ref !== undefined && refs.has(ref))) ??
      // Some programs do not say what they answer. Not for a sender who may be somebody else.
      (from && subject && doubt !== "fails"
        ? talks.find(
            (t) => bareSubject(t.subject) === subject && t.mails.some((m) => m.with === from),
          )
        : undefined) ??
      ({ id: randomBytes(8).toString("hex"), subject: mail.subject, mails: [] } satisfies Talk);
    // A program's first mail may be a notice for the operator; in a conversation it only answers.
    const quiet = auto === "reply" || (auto === "program" && talk.mails.length > 0);
    const mails: TalkMail[] = [
      ...talk.mails,
      {
        ...{ id, at, with: from },
        ...(own ? { ref: printOf(own) } : {}),
        ...(doubt ? { doubt } : {}),
        ...(quiet ? { auto: true as const } : {}),
      },
    ];
    mails.sort((a, b) => a.at - b.at);
    tx.putTalk({ ...talk, mails, ...(quiet ? {} : { waits: true as const }) });
    return talk.id;
  }

  /** The conversation that a mail is in, while it is there. */
  of(tx: Tx, mail: string): Talk | undefined {
    return tx.talks().find(({ mails }) => mails.some(({ id }) => id === mail));
  }

  /** The text of a mail that `join` has written down. */
  async keep(files: MailFiles, id: string, mail: ReadMail, text: string): Promise<void> {
    const message = messageIds(mail.header("message-id"))[0];
    await this.write(files, id, {
      text,
      ...(mail.files.length > 0 ? { files: mail.files } : {}),
      ...(message ? { message } : {}),
    });
  }

  /**
   * Marks the answer that a mail server sent back, and the conversation as waiting again. Nothing if
   * the report is about none of ours, or about one that is marked already.
   */
  async returned({ ids, recipients, why }: Report): Promise<Returned | undefined> {
    const { database, files, now } = this.options;
    const refs = new Set(messageIds(ids).map(printOf));
    const back = await database.atomically((tx) => {
      const ours = tx
        .talks()
        .flatMap((talk) => talk.mails.filter((m) => m.ours).map((mail) => ({ talk, mail })))
        .sort((a, b) => b.mail.at - a.mail.at);
      const found =
        ours.find(({ mail }) => mail.ref !== undefined && refs.has(mail.ref)) ??
        // Some servers do not say which mail it was: then the last one to that address.
        ours.find(({ mail }) => recipients.includes(mail.with) && mail.at > now() - RETURNED_MS);
      if (!found || found.mail.returned) return undefined;
      this.change(tx, found.mail.id, (mail, talk) => {
        delete mail.unsure;
        mail.returned = true;
        talk.waits = true;
      });
      return { id: found.mail.id, to: found.mail.with, talk: found.talk.id };
    });
    if (!back) return undefined;
    const text = why && files ? await this.textOf(back.id) : undefined;
    if (text && files) {
      await this.write(files, back.id, { ...text, why }).catch(() => {
        console.error("account: why an answer came back could not be kept");
      });
    }
    return { to: back.to, talk: back.talk, why };
  }

  markForwarded(tx: Tx, mail: string): void {
    this.change(tx, mail, (found) => (found.forwarded = true));
  }

  private change(tx: Tx, mail: string, work: (found: TalkMail, talk: Talk) => void): void {
    const talk = this.of(tx, mail);
    if (!talk) return;
    work(
      talk.mails.find(({ id }) => id === mail)!,
      talk,
    );
    if (talk.mails.length > 0) tx.putTalk(talk);
    else tx.deleteTalk(talk.id);
  }

  private write(files: MailFiles, id: string, text: Text): Promise<void> {
    return files.put(keyOf(id), Buffer.from(JSON.stringify(text)));
  }

  private async textOf(id: string): Promise<Text | undefined> {
    try {
      const data = await this.options.files?.get(keyOf(id), MAX_FILE);
      return data && (JSON.parse(data.toString("utf8")) as Text);
    } catch {
      console.error("account: the text of a mail to the public address could not be read");
      return undefined;
    }
  }

  waiting(tx: Tx): number {
    return tx.talks().filter(({ waits }) => waits).length;
  }

  /** Conversations that went for lack of room, which the panel says. */
  dropped(): Promise<TalksDropped | undefined> {
    return this.options.database.atomically((tx) => tx.talksDropped());
  }

  /** The newest first. */
  async list(): Promise<TalkLine[]> {
    const talks = await this.options.database.atomically((tx) => tx.talks());
    return talks
      .sort((a, b) => lastOf(b) - lastOf(a))
      .map(({ id, subject, mails, waits }) => ({
        ...{ id, subject, mails: mails.length, waits: !!waits },
        ...(waits && mails.filter(({ ours }) => ours).at(-1)?.returned ? { returned: true } : {}),
        with: (newestOfTheirs(mails) ?? mails[0]!).with,
        at: new Date(mails.at(-1)!.at).toISOString(),
      }));
  }

  private find(tx: Tx, id: unknown): Talk {
    const talk = tx.talks().find((t) => t.id === id);
    if (!talk) throw new Refusal(404, "no-talk");
    return talk;
  }

  /** One conversation, the oldest mail first. */
  async read(id: unknown): Promise<{ id: string; subject: string; mails: TalkMailView[] }> {
    const talk = await this.options.database.atomically((tx) => this.find(tx, id));
    const mails = talk.mails.map(async ({ at, ours, ...mail }) => {
      const { text, quoted, why, files = [] } = (await this.textOf(mail.id)) ?? {};
      delete mail.ref;
      return {
        ...{ ...mail, at: new Date(at).toISOString(), ours: !!ours, files },
        ...(text === undefined ? {} : { text }),
        ...(quoted === undefined ? {} : { quoted }),
        ...(why ? { why } : {}),
      };
    });
    return { id: talk.id, subject: talk.subject, mails: await Promise.all(mails) };
  }

  /**
   * Answers one mail of a conversation. `id` is the page's, a new one for each answer: the same once
   * more sends nothing. What was refused leaves nothing behind; what may have gone out stays. Where
   * the checks speak against the sender the page has to say `sure`, and nothing of theirs is quoted:
   * else anybody could have us send their words to an address that is not theirs.
   */
  async answer(asked: Record<string, unknown>): Promise<void> {
    const { database, files, address, answering, now } = this.options;
    const { talk: talkId, mail: answered, id, text, sure } = asked;
    if (!answering || !files) throw new Refusal(409, "answering-off");
    if (!isId(talkId) || !isId(answered) || !isId(id) || typeof text !== "string") {
      throw new Refusal(400, "bad-request");
    }
    const words = plainText(text).trim();
    if (!words) throw new Refusal(400, "empty-answer");
    if (words.length > MAX_ANSWER_TEXT) throw new Refusal(400, "long-answer");
    const source = await this.textOf(answered);
    const found = await database.atomically((tx) => {
      const talk = this.find(tx, talkId);
      if (talk.mails.some((mail) => mail.id === id)) return undefined;
      const mail = talk.mails.find((m) => m.id === answered && !m.ours);
      if (!mail) throw new Refusal(404, "no-talk");
      if (!mail.with || isOurs(mail.with, this.options.ownDomains)) {
        throw new Refusal(409, "no-sender");
      }
      const doubtful = mail.doubt === "fails";
      if (doubtful && sure !== true) throw new Refusal(409, "doubtful-sender");
      if (!source) throw new Refusal(503, "text-missing");
      const { operators } = this.options;
      // Whoever gets the answer may see their own.
      const mine = [...operators, tx.settings()?.replyTo?.toLowerCase() ?? ""].filter(
        (own) => own !== "" && own !== mail.with,
      );
      if (without(words, mine) !== words) throw new Refusal(400, "own-mailbox");
      if (!countWithin(tx, now(), [["answers from the public address", ANSWERS_IN_ALL]])) {
        throw new Refusal(429, "answers-used");
      }
      // Before it goes out: if this breaks off, the panel says that it may have.
      const ours: TalkMail = { id, at: now(), with: mail.with, ours: true, unsure: true };
      tx.putTalk({ ...talk, mails: [...talk.mails, ours] });
      return { mail, mine, subject: doubtful ? "" : bareSubject(talk.subject), doubtful };
    });
    if (!found || !source) return;

    const quoted = found.doubtful
      ? undefined
      : without(quoteOf(found.mail.with, found.mail.at, source.text), found.mine);
    const { message } = source;
    let sent: string | void;
    let handed = false;
    try {
      await this.write(files, id, { text: words, ...(quoted ? { quoted } : {}) });
      handed = true;
      sent = await this.options.mail.send(found.mail.with, {
        from: `Wickwardens <${address}>`,
        subject: `Re: ${without(found.subject, found.mine) || "Your mail to Wickwardens"}`,
        text: quoted ? `${words}\n\n${quoted}\n` : `${words}\n`,
        ...(message ? { headers: { "In-Reply-To": message, References: message } } : {}),
      });
    } catch (error) {
      // Anything else than a clear no of the mail service: it may be out.
      if (handed && !(error instanceof MailRefused)) throw new Refusal(502, "mail-unknown");
      await database.atomically((tx) =>
        this.change(tx, id, (_, talk) => (talk.mails = talk.mails.filter((m) => m.id !== id))),
      );
      await this.drop([id]);
      throw new Refusal(502, "answer-refused");
    }
    await database.atomically((tx) =>
      this.change(tx, id, (mail, talk) => {
        delete mail.unsure;
        if (sent) mail.ref = printOf(sent);
        // Not if they have written again meanwhile.
        if (newestOfTheirs(talk.mails)?.id === answered) delete talk.waits;
      }),
    );
  }

  /** It needs no answer, or it was answered from elsewhere. */
  settle(id: unknown): Promise<void> {
    return this.options.database.atomically((tx) => {
      const talk = this.find(tx, id);
      delete talk.waits;
      tx.putTalk(talk);
    });
  }

  /** All of a conversation, at once. */
  async delete(id: unknown): Promise<void> {
    const mails = await this.options.database.atomically((tx) => {
      const talk = this.find(tx, id);
      tx.deleteTalk(talk.id);
      return talk.mails;
    });
    await this.drop(mails.map((mail) => mail.id));
  }

  /** Every conversation that this address has written in, with its account. */
  async forget(email: string): Promise<void> {
    const gone = await this.options.database.atomically((tx) => {
      const theirs = tx.talks().filter(({ mails }) => mails.some((mail) => mail.with === email));
      for (const { id } of theirs) tx.deleteTalk(id);
      return theirs.flatMap(({ mails }) => mails.map(({ id }) => id));
    });
    await this.drop(gone);
  }

  /** What fails here is done by `tidy`. */
  private async drop(ids: string[]): Promise<void> {
    const keys = ids.flatMap((id) => [keyOf(id), bookingKeyOf(id)]);
    try {
      for (let i = 0; i < keys.length; i += REMOVED_AT_ONCE) {
        await this.options.files?.remove(keys.slice(i, i + REMOVED_AT_ONCE));
      }
    } catch {
      console.error("account: texts of mails to the public address could not be deleted at once");
    }
  }

  /** Deletes the texts of mails that are gone. Those of a long conversation are kept from their end. */
  async tidy(files: MailFiles): Promise<void> {
    const there = await files.list(TALKS);
    if (there.length === 0) return;
    const known = await this.options.database.atomically(
      (tx) => new Set(tx.talks().flatMap(({ mails }) => mails.map(({ id }) => keyOf(id)))),
    );
    const lost = there.map(({ key }) => key).filter((key) => !known.has(key));
    if (lost.length > 0) await files.remove(lost);
    const old = this.options.now() - TALK_RENEW_DAYS * DAY;
    const ageing = there.filter(({ key, at }) => known.has(key) && at < old);
    for (const { key } of ageing.slice(0, RENEWED_A_LOOK)) {
      const data = await files.get(key, MAX_FILE);
      if (data) await files.put(key, data);
    }
  }
}
