import { CREDIT_HOURS, priceOf, PRODUCTS } from "@couch-crawl/protocol";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { MemoryDatabase, type Tx } from "../src/database";
import { MailRefused, type Mail, type MailSender } from "../src/mail";
import { INBOX, MemoryMails } from "../src/mails";
import { MemoryPictures } from "../src/pictures";
import { randomSecrets } from "../src/secrets";
import { startAccountServer, type AccountServer } from "../src/server";
import { fakeStore, type Store } from "../src/store";
import type { Mode } from "../src/mode";
import { FAKE_KEYS, FakeStripe } from "../src/stripe/fake";

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
/** A Monday, 00:00 UTC. */
export const START = Date.parse("2027-01-04T00:00:00Z");
export const at = (ms: number): string => new Date(START + ms).toISOString();
export const OPERATOR = "boss@example.test";
export const REPLY_DOMAIN = "reply.example.test";
export const SERVER_KEY = "the game server's key";

/** A made-up buyer. */
export const BILLING = {
  company: "Muster Testfirma GmbH",
  street: "Beispielweg 1",
  zip: "00000",
  city: "Musterstadt",
  country: "DE",
};

/** As a page of today shows them. */
export const PRICES = () => Object.fromEntries(PRODUCTS.map((p) => [p, priceOf(p)]));

/** A request for play names a buyer, prices and conditions; tests that are not about that give none. */
export function withBilling(method: string, path: string, body: unknown): unknown {
  const asked = body as { kind?: string } | undefined;
  const play = method === "POST" && path === "/bookings" && asked?.kind === "play";
  const shown = { billing: BILLING, prices: PRICES(), freeHours: CREDIT_HOURS };
  return play ? { ...shown, ...asked } : body;
}

/** Every new booking gets the conditions of #100, as those from before 2026-12-26 still have them. */
class OldBookings extends MemoryDatabase {
  override atomically<T>(work: (tx: Tx) => T): Promise<T> {
    return super.atomically((tx) =>
      work({
        ...tx,
        putBooking: (booking) => {
          if (booking.moneyBack) booking.freeHours = 48;
          delete booking.moneyBack;
          tx.putBooking(booking);
        },
      }),
    );
  }
}

export interface Reply {
  status: number;
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

/**
 * A server for every test with a clock, mails that are kept and codes that are known. After each
 * test nothing personal may have been logged.
 */
/** `receiving`: mails from team leads arrive, as once the owner has set that up. */
/** `answering`: the service may also write as the public address. */
/** `stripe`: payments go through a stand-in for Stripe, whose events wait until they are sent. */
/** `old`: bookings on the conditions of before 2026-12-26 (#100). */
export function testService({
  shop = true,
  pictures = true,
  receiving = false,
  answering = false,
  stripe = false,
  old = false,
} = {}) {
  let server: AccountServer;
  let logged: string[] = [];
  let codes = 0;
  let arrived = 0;
  const service = {
    time: START,
    database: old ? new OldBookings() : new MemoryDatabase(),
    mails: [] as { address: string; mail: Mail }[],
    /** The mail service refuses every mail. */
    mailDown: false,
    /** It takes them, but its answer does not arrive. */
    mailSilent: false,
    /** What it answers: the Message-ID it has put on the mail. */
    messageId: undefined as string | undefined,
    pictures: new MemoryPictures(),
    received: new MemoryMails(),
    /** What the browser of `signIn` has kept. */
    known: [] as string[],
    /** The operator's token, once signed in. */
    operator: "",
    /** A test may put another store here. */
    store: fakeStore as Store,
    stripe: undefined as unknown as FakeStripe,
    /** Its secrets, as the service gets them. */
    keys: FAKE_KEYS,

    get url(): string {
      return `http://127.0.0.1:${server.port}`;
    },

    async ask(
      method: string,
      path: string,
      body?: unknown,
      token?: string,
      extra: Record<string, string> = {},
    ): Promise<Reply> {
      const response = await fetch(`${service.url}${path}`, {
        method,
        headers: { ...extra, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(withBilling(method, path, body)) }),
      });
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : undefined };
    },

    /** The code in the last sign-in mail. */
    lastCode(): string {
      return /Your code: (\d{6})/.exec(service.mails.at(-1)!.mail.text)![1]!;
    },

    /** In a browser that remembers its sign-ins. */
    async signIn(email: string): Promise<string> {
      // Past the one code a minute.
      service.time += 61_000;
      const asked = await service.ask("POST", "/signin/code", { email, known: service.known });
      const { body } = await service.ask("POST", "/signin", {
        email,
        code: service.lastCode(),
        ticket: asked.body.ticket,
      });
      service.known = [body.known as string, ...service.known].slice(0, 5);
      return body.token as string;
    },

    async asOperator(method: string, path: string, body?: unknown): Promise<Reply> {
      service.operator ||= await service.signIn(OPERATOR);
      return service.ask(method, path, body, service.operator);
    },

    /**
     * The same store with Stripe in another mode, or without it, as after `setup_stripe.py`. The
     * stand-in is a new one, which knows nothing of the other.
     */
    async switchTo(mode: Mode | undefined): Promise<void> {
      await server.close();
      await service.stripe.close();
      service.stripe = await new FakeStripe({ now: () => service.time, ...(mode ? { mode } : {}) }).start(); // prettier-ignore
      service.keys = service.stripe.keys;
      await serve(mode);
    },

    /** What was logged so far. */
    logged: (): string => logged.join("\n"),

    sweep: (): Promise<unknown> => server.sweep(),
    /** The timer has asked the game server. */
    watch: (up: boolean | undefined): Promise<void> => server.watchServer(up),

    /** A mail as the mail service puts it down, and the timer that picks it up. */
    async arrives(mail: string | Buffer, name = `m${++arrived}`, inbox = INBOX): Promise<void> {
      await service.received.put(`${inbox}${name}`, Buffer.from(mail));
      await server.sweep();
    },

    async grant(email: string, product: string, change = 1): Promise<Reply> {
      return service.asOperator("POST", "/operator/credits", { email, product, change });
    },

    /** Requested by `token` and confirmed by the operator. */
    async confirmed(token: string, asked: object): Promise<Reply> {
      const made = await service.ask("POST", "/bookings", asked, token);
      if (made.status !== 201) return made;
      return service.asOperator("POST", "/operator/confirm", { booking: made.body.id });
    },

    /** Opens every day around the clock. */
    async open(capacity = 1): Promise<string> {
      const operator = await service.signIn(OPERATOR);
      service.operator = operator;
      const windows = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
      await service.ask(
        "PUT",
        "/operator/opening",
        { windows, hosting: windows, closed: [], capacity },
        operator,
      );
      return operator;
    },
  };
  const mail: MailSender = {
    send: async (address, sent) => {
      if (service.mailDown) throw new MailRefused(`cannot send to ${address}`);
      service.mails.push({ address, mail: sent });
      if (service.mailSilent) throw new Error(`no answer about ${address}`);
      return service.messageId;
    },
  };

  const serve = async (mode: Mode | undefined): Promise<void> => {
    server = await startAccountServer({
      port: 0,
      database: service.database,
      mail,
      ...(mode
        ? { stripe: { mode, url: service.stripe.url, keys: async () => service.keys } }
        : {}),
      ...(shop && !stripe ? { store: { pay: (...args) => service.store.pay(...args) } } : {}),
      ...(pictures ? { pictures: service.pictures } : {}),
      ...(receiving ? { received: service.received, replyDomain: REPLY_DOMAIN } : {}),
      ...(answering ? { answerFrom: "info@game.example.test" } : {}),
      key: "test key",
      operators: [OPERATOR],
      // All of a test comes from one computer.
      source: (request) => request.headers["x-test-source"] as string | undefined,
      site: "https://game.example.test/",
      accountPage: "https://admin.example.test/account.html",
      serverKey: SERVER_KEY,
      now: () => service.time,
      // Codes that are never the right one by chance in a test.
      secrets: { ...randomSecrets, signInCode: () => String(100_000 + ++codes) },
    });
  };

  beforeEach(async () => {
    logged = [];
    for (const kind of ["log", "error", "warn", "info"] as const) {
      vi.spyOn(console, kind).mockImplementation((...args) => void logged.push(args.join(" ")));
    }
    service.time = START;
    service.database = old ? new OldBookings() : new MemoryDatabase();
    service.mails = [];
    service.mailDown = false;
    service.mailSilent = false;
    service.messageId = undefined;
    service.pictures = new MemoryPictures();
    service.received = new MemoryMails(() => service.time);
    service.store = fakeStore;
    service.operator = "";
    service.known = [];
    if (stripe) {
      service.stripe = await new FakeStripe({ now: () => service.time }).start();
      service.keys = FAKE_KEYS;
    }
    await serve(stripe ? "test" : undefined);
  });
  afterEach(async () => {
    await server.close();
    if (stripe) await service.stripe.close();
    vi.restoreAllMocks();
    expect(logged.join("\n")).not.toMatch(/@|example|\d{6}/);
  });
  return service;
}
