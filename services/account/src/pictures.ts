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
import { toMail, whatText, whenText, type MailSender } from "./mail";
import { Refusal } from "./refusal";
import { render } from "./templates";
import { endOf, isLive } from "./times";

/** Where the files are; the list of them is with the booking. */
export interface PictureFiles {
  put(key: string, jpeg: Buffer): Promise<void>;
  get(key: string): Promise<Buffer | undefined>;
  /** What is not there is no failure. */
  remove(keys: string[]): Promise<void>;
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
}

const KEPT_MS = PICTURE_DAYS * DAY;
/** The last picture may still be on its way when the time is up. */
const LATE_MS = 10 * 60_000;
/** The body of the game server's call: the picture in base64 and a little about it. */
export const MAX_PICTURE_BODY = Math.ceil((MAX_PICTURE_BYTES * 4) / 3) + 1024;

const keyOf = (booking: string, picture: string): string => `${booking}/${picture}.jpg`;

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
  };
}

export interface PictureOptions {
  database: Database;
  /** Without them no pictures are taken. */
  files?: PictureFiles | undefined;
  mail: MailSender;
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

  /** The running session of a link, for the game server. */
  private running(tx: Tx, code: string): Booking {
    const booking = tx.bookings().find((b) => b.code === code && b.state === "booked");
    const now = this.options.now();
    if (!booking || now < booking.start || now >= endOf(booking) + LATE_MS) {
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
    const wanted = (tx: Tx): Booking => {
      const booking = this.running(tx, code);
      if (booking.noPictures) throw new Refusal(409, "pictures-off");
      return booking;
    };
    const { database, now } = this.options;
    const booking = await database.atomically((tx) => wanted(tx).id);
    const key = keyOf(booking, id);
    await files.put(key, Buffer.from(picture));
    let gone: BookingPicture[];
    try {
      gone = await database.atomically((tx) => {
        // Again: it may have been switched off or deleted while the picture was written.
        const found = wanted(tx);
        const all = [
          ...(found.pictures ?? []).filter((p) => p.id !== id),
          { id, at: now(), score: score as number },
        ];
        // A game server that was started again does not know those from before.
        const best = all.filter((p) => p.id !== drop).sort((a, b) => b.score - a.score);
        const kept = best.slice(0, PICTURES_PER_SESSION);
        tx.putBooking({ ...found, pictures: kept });
        return all.filter((p) => !kept.includes(p));
      });
    } catch (error) {
      await files.remove([key]);
      throw error;
    }
    if (gone.length > 0) await this.discard(gone.map((p) => keyOf(booking, p.id)));
  }

  /** Nobody can see them any more; if they cannot be deleted now, the store does it by their age. */
  private async discard(keys: string[]): Promise<void> {
    try {
      await this.options.files?.remove(keys);
    } catch {
      console.error("account: pictures could not be deleted at once");
    }
  }

  switchSession(code: string, on: unknown): Promise<void> {
    return this.switch((tx) => this.running(tx, code), on);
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
      // Those that could not be deleted must not come back with the switch.
      if (on && booking.noPictures && booking.pictures?.length) throw new Refusal(503, "failed");
      if (!!booking.noPictures === on) tx.putBooking({ ...booking, noPictures: !on });
      return booking.id;
    });
    if (!on) await this.purge(id);
  }

  /** Deletes what must not be kept: of one booking, or of all. */
  async purge(only?: string): Promise<void> {
    const { database, files, now } = this.options;
    if (!files) return;
    const doomed = await database.atomically((tx) =>
      tx.bookings().flatMap((booking) => {
        if (only !== undefined && booking.id !== only) return [];
        const seen = shown(booking, now());
        const old = (booking.pictures ?? []).filter(({ id }) => !seen.some((p) => p.id === id));
        return old.length > 0 ? [{ id: booking.id, old: old.map((p) => p.id) }] : [];
      }),
    );
    for (const { id, old } of doomed) {
      await files.remove(old.map((picture) => keyOf(id, picture)));
      await this.forgetPictures(id, old);
    }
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

  /** Before an account goes: if they cannot be deleted, it does not go either. */
  async deleteAll(email: string): Promise<void> {
    const { database, files } = this.options;
    if (!files) return;
    const keys = await database.atomically((tx) =>
      tx
        .bookings()
        .filter((b) => b.email === email)
        .flatMap((b) => (b.pictures ?? []).map(({ id }) => keyOf(b.id, id))),
    );
    if (keys.length > 0) await files.remove(keys);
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
    const { database, mail, now } = this.options;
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
      if (!replyTo) throw new Refusal(409, "no-reply-address");
      const count = chosen.length === 1 ? "1 picture" : `${chosen.length} pictures`;
      const zone = tx.account(booking.email)?.zone;
      const time = whenText(booking.start, zone);
      const oldest = Math.min(...list.map(({ at }) => at)) + KEPT_MS;
      const delete_date = new Date(oldest).toISOString().slice(0, 10);
      const values = { time, pictures: count, what: whatText(booking), delete_date };
      const words = draft
        ? render(tx.templates(), "thanks", values)
        : { subject: (subject as string).trim(), body: (body as string).trim() };
      // Taken before it goes, so that two clicks send one.
      if (!draft) tx.putBooking({ ...booking, thanked: now() });
      return { booking, words, replyTo };
    });
    if (draft) return words;
    try {
      const list = shown(booking, now()).filter((p) => chosen.includes(p.id));
      const data = await Promise.all(list.map((p) => files.get(keyOf(booking.id, p.id))));
      if (data.some((jpeg) => !jpeg)) throw new Error("a picture is missing");
      const attachments = data.map((jpeg, i) => ({
        name: `couch-crawl-${i + 1}.jpg`,
        type: "image/jpeg",
        data: jpeg!,
      }));
      await mail.send(booking.email, toMail(words, { replyTo, attachments }));
    } catch {
      console.error("account: a thank-you mail could not be sent");
      await database.atomically((tx) => {
        const found = tx.bookings().find((b) => b.id === booking.id);
        if (!found) return;
        delete found.thanked;
        tx.putBooking(found);
      });
      throw new Refusal(503, "no-mail");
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
