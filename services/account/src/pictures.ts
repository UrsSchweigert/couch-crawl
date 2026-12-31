/**
 * Pictures of booked sessions (docs/specs/pictures.md): kept in a private store for 30 days, shown
 * to the booking's team lead and the operator, and attached to a thank-you mail by the operator's
 * click. Who is asking has been settled before: `email` is the signed-in team lead, and undefined
 * for an operator.
 */
import {
  MAX_PICTURE_BYTES,
  MAX_BODY,
  MAX_SUBJECT,
  PICTURES_PER_SESSION,
  PICTURE_DAYS,
  cleanJpeg,
  isTicket,
  type MailTemplate,
  type Pictures,
} from "@couch-crawl/protocol";
import type { Booking, BookingPicture, Database, Tx } from "./database";
import { DAY } from "./limits";
import { MailRefused, toMail, whatText, whenText, type Attachment } from "./mail";
import type { CustomerMails } from "./mails";
import { Refusal } from "./refusal";
import { feedbackNote, insisting, render } from "./templates";
import { endOf, isLive, opensAt } from "./times";

/** Where the files are; the list of them is with the booking. */
export interface PictureFiles {
  put(key: string, jpeg: Buffer): Promise<void>;
  get(key: string): Promise<Buffer | undefined>;
  /** What is not there is no failure. */
  remove(keys: string[]): Promise<void>;
  /** The keys that begin with `prefix`. */
  list(prefix: string): Promise<string[]>;
}

/** Everything is gone when the program ends. */
export class MemoryPictures implements PictureFiles {
  readonly files = new Map<string, Buffer>();
  put(key: string, jpeg: Buffer): Promise<void> {
    this.files.set(key, jpeg);
    return Promise.resolve();
  }
  get(key: string): Promise<Buffer | undefined> {
    return Promise.resolve(this.files.get(key));
  }
  remove(keys: string[]): Promise<void> {
    for (const key of keys) this.files.delete(key);
    return Promise.resolve();
  }
  list(prefix: string): Promise<string[]> {
    return Promise.resolve([...this.files.keys()].filter((key) => key.startsWith(prefix)));
  }
}

const KEPT_MS = PICTURE_DAYS * DAY;
/** The last picture may still be on its way when the time is up. */
const LATE_MS = 10 * 60_000;
/** A file that is in no list after this time never will be: the function runs 30 seconds at most. */
const WRITING_MS = 5 * 60_000;
/** The body of the game server's call: the picture in base64 and a little about it. */
export const MAX_PICTURE_BODY = Math.ceil((MAX_PICTURE_BYTES * 4) / 3) + 1024;

/** All files of a booking, also those that are in no list. */
const allOf = (booking: string): string => `${booking}/`;
const bookingOf = (target: string): string => target.slice(0, target.indexOf("/"));
const keyOf = (booking: string, picture: string): string => `${allOf(booking)}${picture}.jpg`;

/** Those to be seen: not what is switched off or too old, even if it could not be deleted yet. */
const shown = ({ noPictures, pictures = [] }: Booking, now: number): BookingPicture[] =>
  noPictures ? [] : pictures.filter(({ at }) => at + KEPT_MS > now);

export interface PicturesView {
  /** Whether some are taken in the session. */
  on: boolean;
  /** In the order they were taken. */
  list: { id: string; at: string; until: string }[];
  /** When the thank-you mail went out. */
  thanked?: string;
  /** It is not known whether it did. */
  unsure?: boolean;
}

/** Undefined for a booking that has none and can have none. */
export function picturesView(booking: Booking, now: number): PicturesView | undefined {
  const list = shown(booking, now);
  if (!isLive(booking) && list.length === 0) return undefined;
  const iso = (time: number): string => new Date(time).toISOString();
  return {
    on: !booking.noPictures,
    list: list
      .sort((a, b) => a.at - b.at)
      .map(({ id, at }) => ({ id, at: iso(at), until: iso(at + KEPT_MS) })),
    ...(booking.thanked ? { thanked: iso(booking.thanked) } : {}),
    ...(booking.thanked && booking.thanksUnsure ? { unsure: true } : {}),
  };
}

export interface PictureOptions {
  database: Database;
  /** Without them no pictures are taken. */
  files?: PictureFiles | undefined;
  mails: CustomerMails;
  /** Where the team lead can say how it was. */
  accountPage?: string | undefined;
  now: () => number;
}

export class BookingPictures {
  constructor(private readonly options: PictureOptions) {}

  private get files(): PictureFiles {
    if (!this.options.files) throw new Refusal(409, "no-pictures");
    return this.options.files;
  }

  private find(tx: Tx, id: unknown, email?: string): Booking {
    const booking = tx.bookings().find((b) => b.id === id);
    // Another team lead's booking is as good as none.
    if (!booking || (email !== undefined && booking.email !== email)) {
      throw new Refusal(404, "no-booking");
    }
    return booking;
  }

  /** The open session of a link, for the game server. */
  private running(tx: Tx, code: string): Booking {
    const booking = tx.bookings().find((b) => b.code === code && b.state === "booked");
    const now = this.options.now();
    if (!booking || now < opensAt(booking) || now >= endOf(booking) + LATE_MS) {
      throw new Refusal(404, "not-found");
    }
    return booking;
  }

  /** What the game server is told of a booking. */
  stateOf({ noPictures }: Booking): Pictures {
    return !this.options.files ? "none" : noPictures ? "off" : "on";
  }

  /** One more from the game server; `drop`: the one it takes the place of. */
  async take(code: string, given: Record<string, unknown>): Promise<void> {
    const { id, score, drop, jpeg } = given;
    const picture = typeof jpeg === "string" ? cleanJpeg(Buffer.from(jpeg, "base64")) : undefined;
    if (!isTicket(id) || !Number.isFinite(score) || !picture) throw new Refusal(400, "bad-request");
    if (drop !== undefined && !isTicket(drop)) throw new Refusal(400, "bad-request");
    const { files } = this;
    const { database, now } = this.options;
    const wanted = (tx: Tx): Booking => {
      const booking = this.running(tx, code);
      if (booking.noPictures) throw new Refusal(409, "pictures-off");
      return booking;
    };
    const has = ({ pictures }: Booking): boolean => !!pictures?.some((p) => p.id === id);
    const begun = await database.atomically((tx) => {
      const booking = wanted(tx);
      // Before the file is there: if this ends halfway, `sweep` finds it here.
      if (!has(booking)) tx.doom(keyOf(booking.id, id), now() + WRITING_MS);
      return booking;
    });
    if (has(begun)) return;
    const key = keyOf(begun.id, id);
    // If this fails, the file may arrive all the same: `sweep` deletes it then.
    await files.put(key, Buffer.from(picture));
    try {
      await database.atomically((tx) => {
        // Again: it may have been switched off or deleted while the picture was written.
        const found = wanted(tx);
        if (has(found)) return;
        // Off and on again: what was seen before that is not wanted any more.
        if (found.pictureSwitches !== begun.pictureSwitches) {
          throw new Refusal(409, "pictures-off");
        }
        // It has taken too long, and the file is deleted or about to be.
        if (!tx.doomed().some(([target]) => target === key)) throw new Refusal(503, "failed");
        const all = [...(found.pictures ?? []), { id, at: now(), score: score as number }];
        // A game server that was started again does not know those from before.
        const best = all.filter((p) => p.id !== drop).sort((a, b) => b.score - a.score);
        const kept = best.slice(0, PICTURES_PER_SESSION);
        tx.putBooking({ ...found, pictures: kept });
        tx.undoom(key);
        for (const p of all) if (!kept.includes(p)) tx.doom(keyOf(found.id, p.id), now());
      });
    } catch (error) {
      await this.tidy([begun.id], (tx) => tx.doom(key, now()));
      throw error;
    }
    await this.tidy([begun.id]);
  }

  /** Nobody can see them any more; if they cannot be deleted now, `sweep` tries again. */
  private async tidy(bookings: string[], first?: (tx: Tx) => void): Promise<void> {
    try {
      if (first) await this.options.database.atomically(first);
      await this.deleteDoomed(bookings);
    } catch {
      console.error("account: pictures could not be deleted at once");
    }
  }

  /** Deletes what is due, of these bookings or of all. What fails stays due. */
  private async deleteDoomed(only?: string[]): Promise<void> {
    const { database, files, now } = this.options;
    if (!files) return;
    const due = await database.atomically((tx) => {
      const listed = new Set(
        tx.bookings().flatMap((b) => (b.pictures ?? []).map((p) => keyOf(b.id, p.id))),
      );
      // Taken after all, although the answer to that was lost.
      for (const [target] of tx.doomed()) if (listed.has(target)) tx.undoom(target);
      return tx
        .doomed()
        .filter(([target, from]) => from <= now() && (!only || only.includes(bookingOf(target))));
    });
    if (due.length === 0) return;
    const deletions = await Promise.allSettled(
      due.map(async ([target]) => {
        const keys = target.endsWith("/") ? await files.list(target) : [target];
        if (keys.length > 0) await files.remove(keys);
      }),
    );
    const done = due.filter((_, i) => deletions[i]!.status === "fulfilled");
    await database.atomically((tx) => {
      const still = new Map(tx.doomed());
      // Not what has been asked for again meanwhile.
      for (const [target, from] of done) if (still.get(target) === from) tx.undoom(target);
    });
    if (done.length < due.length) throw new Error("not all pictures were deleted");
  }

  /**
   * By the game server. An "off" may come late, when the server could not reach this service
   * before: it counts for as long as there is the booking. Only "no-booking" says that there is
   * nothing left to delete.
   */
  switchSession(code: string, on: unknown): Promise<void> {
    return this.switch((tx) => {
      if (on !== false) return this.running(tx, code);
      const booking = tx.bookings().find((b) => b.code === code);
      if (!booking) throw new Refusal(404, "no-booking");
      return booking;
    }, on);
  }

  switchBooking(id: string, on: unknown, email?: string): Promise<void> {
    return this.switch((tx) => this.find(tx, id, email), on);
  }

  /** Off deletes. From the first step on nobody sees any; what fails is done by `sweep`. */
  private async switch(find: (tx: Tx) => Booking, on: unknown): Promise<void> {
    if (typeof on !== "boolean") throw new Refusal(400, "bad-request");
    if (!this.options.files) throw new Refusal(409, "no-pictures");
    const id = await this.options.database.atomically((tx) => {
      const booking = find(tx);
      const all = allOf(booking.id);
      // Those that could not be deleted must not come back with the switch, nor take new ones along.
      if (on && tx.doomed().some(([target]) => target === all)) throw new Refusal(503, "failed");
      const pictureSwitches = (booking.pictureSwitches ?? 0) + 1;
      if (!!booking.noPictures === on) {
        tx.putBooking({
          ...booking,
          noPictures: !on,
          pictureSwitches,
          ...(on ? {} : { pictures: [] }),
        });
      }
      if (!on) tx.doom(all, this.options.now());
      return booking.id;
    });
    if (!on) await this.deleteDoomed([id]);
  }

  /** Deletes what is too old, and what could not be deleted before. */
  async purge(): Promise<void> {
    const { database, files, now } = this.options;
    if (!files) return;
    await database.atomically((tx) => {
      for (const booking of tx.bookings()) {
        const seen = shown(booking, now());
        const old = (booking.pictures ?? []).filter(({ id }) => !seen.some((p) => p.id === id));
        if (old.length === 0) continue;
        tx.putBooking({ ...booking, pictures: seen });
        for (const { id } of old) tx.doom(keyOf(booking.id, id), now());
      }
    });
    await this.deleteDoomed();
  }

  private forgetPictures(booking: string, pictures: string[]): Promise<void> {
    return this.options.database.atomically((tx) => {
      const found = tx.bookings().find((b) => b.id === booking);
      if (!found?.pictures) return;
      const left = found.pictures.filter(({ id }) => !pictures.includes(id));
      tx.putBooking({ ...found, pictures: left });
    });
  }

  private async one(booking: string, picture: string, email?: string): Promise<string> {
    const found = await this.options.database.atomically((tx) => this.find(tx, booking, email));
    if (!shown(found, this.options.now()).some(({ id }) => id === picture)) {
      throw new Refusal(404, "no-picture");
    }
    return keyOf(booking, picture);
  }

  async show(booking: string, picture: string, email?: string): Promise<{ jpeg: string }> {
    const jpeg = await this.files.get(await this.one(booking, picture, email));
    if (!jpeg) throw new Refusal(404, "no-picture");
    return { jpeg: jpeg.toString("base64") };
  }

  async delete(booking: string, picture: string, email?: string): Promise<void> {
    await this.files.remove([await this.one(booking, picture, email)]);
    await this.forgetPictures(booking, [picture]);
  }

  /**
   * With the bookings of an account. If their pictures cannot be deleted, the bookings stay too.
   * `goes` deletes the bookings; what arrived meanwhile is deleted after it.
   */
  async deleteAll(email: string, goes: () => Promise<void>): Promise<void> {
    const { database, files } = this.options;
    if (!files) return goes();
    const bookings = await database.atomically((tx) =>
      tx.bookings().flatMap((b) => (b.email === email ? [b.id] : [])),
    );
    const keys = (await Promise.all(bookings.map((id) => files.list(allOf(id))))).flat();
    if (keys.length > 0) await files.remove(keys);
    await goes();
    await this.tidy(bookings);
  }

  /** In the transaction in which a booking goes: whatever is there of it goes too. */
  forget(tx: Tx, booking: string): void {
    tx.doom(allOf(booking), this.options.now());
  }

  /**
   * The thank-you mail to the team lead with the chosen pictures. `preview`: the words only. It
   * goes once, and only to the address of the booking.
   */
  async thank({
    booking: id,
    pictures,
    subject,
    body,
    preview,
  }: Record<string, unknown>): Promise<MailTemplate> {
    const { database, mails, now } = this.options;
    const { files } = this;
    const chosen = Array.isArray(pictures) ? [...new Set(pictures as unknown[])] : [];
    const draft = preview === true;
    if (!draft && !isWords(subject, body)) throw new Refusal(400, "bad-request");
    const { booking, words, replyTo } = await database.atomically((tx) => {
      const booking = this.find(tx, id);
      if (booking.thanked) throw new Refusal(409, "thanked");
      if (booking.state !== "booked") throw new Refusal(409, "changed");
      const list = shown(booking, now());
      const known = chosen.every((picture) => list.some((p) => p.id === picture));
      if (!known || chosen.length === 0) throw new Refusal(409, "no-picture");
      const replyTo = tx.settings()?.replyTo;
      // It asks for an answer, which has to arrive somewhere.
      if (!replyTo && !mails.answered) throw new Refusal(409, "no-reply-address");
      const count = chosen.length === 1 ? "1 picture" : `${chosen.length} pictures`;
      const zone = tx.account(booking.email)?.zone;
      const time = whenText(booking.start, zone);
      const oldest = Math.min(...list.map(({ at }) => at)) + KEPT_MS;
      const delete_date = new Date(oldest).toISOString().slice(0, 10);
      const values = {
        ...{ time, pictures: count, what: whatText(booking), delete_date },
        feedback_note: feedbackNote(this.options.accountPage),
      };
      const words = draft
        ? render(insisting(tx.templates(), "thanks", "feedback_note"), "thanks", values)
        : { subject: (subject as string).trim(), body: (body as string).trim() };
      // Taken before it goes, so that two clicks send one.
      if (!draft) tx.putBooking({ ...booking, thanked: now(), thanksUnsure: true });
      return { booking, words, replyTo };
    });
    if (draft) return words;
    const settle = (change: (found: Booking) => void): Promise<void> =>
      database.atomically((tx) => {
        const found = tx.bookings().find((b) => b.id === booking.id);
        if (!found) return;
        change(found);
        tx.putBooking(found);
      });
    let attachments: Attachment[] | undefined;
    try {
      const list = shown(booking, now()).filter((p) => chosen.includes(p.id));
      const data = await Promise.all(list.map((p) => files.get(keyOf(booking.id, p.id))));
      if (data.some((jpeg) => !jpeg)) throw new Error("a picture is missing");
      attachments = data.map((jpeg, i) => ({
        name: `wickwardens-${i + 1}.jpg`,
        type: "image/jpeg",
        data: jpeg!,
      }));
      const more = { ...(replyTo ? { replyTo } : {}), attachments };
      await mails.send(booking, toMail(words, more));
    } catch (error) {
      // Without an answer it may have gone out: never a second one.
      if (attachments && !(error instanceof MailRefused)) {
        console.error("account: it is not known whether a thank-you mail was sent");
        throw new Refusal(503, "mail-unknown");
      }
      console.error("account: a thank-you mail could not be sent");
      await settle((found) => {
        delete found.thanked;
        delete found.thanksUnsure;
      });
      throw new Refusal(503, "no-mail");
    }
    try {
      await settle((found) => void delete found.thanksUnsure);
    } catch {
      // It went out all the same.
      console.error("account: a thank-you mail was sent, but that could not be written down");
    }
    return words;
  }
}

const isWords = (subject: unknown, body: unknown): boolean =>
  [
    [subject, MAX_SUBJECT],
    [body, MAX_BODY],
  ].every(([text, most]) => {
    const length = typeof text === "string" ? text.trim().length : 0;
    return length > 0 && length <= (most as number);
  });
