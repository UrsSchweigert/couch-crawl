/**
 * What is kept, behind an interface: in memory on one computer, in DynamoDB on AWS. Every record
 * with an `expires` may be dropped after that time; `prune` also drops what has not been used for
 * long. Invoices and bills are never dropped, nor is money that is owed.
 */
import type {
  Billing,
  Credits,
  Host,
  Look,
  MoneyBack,
  Played,
  Product,
  Size,
  TotalKey,
} from "@couch-crawl/protocol";
import type { Looks, Signs } from "./faults";
import {
  DAY,
  DISCOUNT_KEPT_DAYS,
  FEEDBACK_DAYS,
  MAIL_DAYS,
  MAX_KEPT_MAILS,
  MAX_KEPT_MAIL_TEXT,
  MAX_MAILS_PER_BOOKING,
  MAX_MAILS_PER_TALK,
  MAX_TALK_MAILS,
  MAX_TALKS,
  TEST_SESSION_MS,
} from "./limits";
import { asideOf, enter, hasReal, type Aside, type Mode, type TriedBy } from "./mode";
import type { Templates } from "./templates";
import { endOf, germanDayAfter, isLive } from "./times";
import { capMonths, countInto, noReports, retire, retireStays, type KeptReports } from "./totals";

export interface Account {
  email: string;
  credits: Credits;
  /**
   * EUR received for each of those credits, 0 for one the operator gave. A credit that is counted
   * but not listed here is from before 2026-12-24: nobody knows what was paid (`prices.ts`).
   */
  worth?: Partial<Record<Product, number[]>>;
  /** When the operator last gave a credit. */
  granted?: number;
  created: number;
  /** Such as "Europe/Berlin", as the account page last said: mails give times in it. */
  zone?: string;
  /** Of `credits`. Real, or missing: of the test mode (`mode.ts`), as on every record that has it. */
  mode?: "live";
  /** Credits of the test mode, from before payments were live. Nothing can be paid with them. */
  tried?: { credits: Credits; worth?: Partial<Record<Product, number[]>> };
  /** When they first sent a testimonial, and were offered the thank-you for it (`feedback.ts`). */
  offered?: number;
  /** When they chose the address that got it: once. Not which one. */
  gifted?: number;
  /**
   * What the mail that confirms it has to say, while it is not known to have gone out. It goes with
   * the discount: the address is somebody else's, perhaps.
   */
  untold?: { to: string; until: string };
}

/** What a team lead wrote after a session (`feedback.ts`). One of the two texts is there. */
export interface Feedback {
  id: string;
  email: string;
  at: number;
  /** For us alone. */
  feedback?: string;
  testimonial?: string;
  /** Who it is from, as they want it shown. */
  name?: string;
  role?: string;
  company?: string;
  /** They have allowed us to publish the testimonial. */
  publish?: true;
  /** An earlier testimonial of this account had already shown them the thank-you. */
  knew?: true;
}

export type Kind = "trial" | "play";

export interface BookingPicture {
  /** The file is `<booking>/<id>.jpg` in the picture store. */
  id: string;
  at: number;
  score: number;
}

/** One step in the history of a booking (`history.ts`). Never text that somebody typed. */
export interface Step {
  /** Missing if it was not written down when it happened. */
  at?: number;
  what:
    | "requested"
    | "moved"
    | "confirmed"
    | "paid"
    | "declined"
    | "cancelled"
    | "lapsed"
    /** Through our fault. `by` us: the operator gave it back; else it came back by itself. */
    | "failed"
    | "exchanged";
  /** Who moved or cancelled it, if that is known. */
  by?: "lead" | "us";
  /** The start of the session that this was about. */
  start?: number;
  /** Confirmed: EUR that were left to pay. */
  due?: number;
  /** Confirmed without the operator. */
  auto?: true;
  /** Lapsed before its start, because it was not paid in time. */
  unpaid?: true;
  /** Confirmed: credits paid for some or all of it. Fell through: what was paid became credit. */
  credit?: true;
  /**
   * Fell through or `exchanged` (the lead took money for the credit): percent back as money. Moved
   * by us: so much can be had until `freeUntil`.
   */
  money?: number;
  /** Moved by us: cancelling is free until then. */
  freeUntil?: number;
  /** Paid: the day in Germany the money arrived, if it was marked on another one. */
  day?: string;
  /** Cancelled by the lead less than so many hours before the start: nothing came back. */
  late?: number;
  /** The money or credit in it was of the test mode. */
  test?: true;
}

export interface Booking {
  id: string;
  email: string;
  kind: Kind;
  /** Play only. */
  size?: Size;
  /** The owner as host, play only. */
  host?: Host;
  start: number;
  /** The game server's session code, which the link carries. */
  code: string;
  /**
   * `requested`: the operator has not confirmed it. `awaiting-payment`: confirmed, not paid.
   * `booked`: confirmed and paid (or a trial): only this one has a link that opens.
   * `lapsed`: its start came before it was confirmed and paid. `failed`: its time is over, and it
   * failed through our fault (`faults.ts`).
   */
  state:
    "requested" | "awaiting-payment" | "booked" | "declined" | "cancelled" | "lapsed" | "failed";
  /**
   * What has been paid for it, by credit or money; given back as credits when it falls through, and
   * kept here if the lead cancelled too late for that.
   */
  held: Product[];
  /** Of what is paid for it. */
  mode?: "live";
  /**
   * From before payments were live: it was paid, or was to be paid, in the test mode, and nothing of
   * that counts. `terms`: its conditions, which count again once it has to be paid.
   */
  tried?: { by: TriedBy[]; terms?: Pick<Booking, "freeHours" | "moneyBack"> };
  /**
   * EUR for each thing asked for, as it was when it was requested: later prices do not change it.
   * For what a credit paid, what had been received for that credit; null if that is not known.
   * Missing on a trial and on requests from before 2026-12-24 (`prices.ts`).
   */
  prices?: Partial<Record<Product, number | null>>;
  /**
   * The discount its lead had when it was requested, and EUR for each thing without it; `prices` are
   * those with it. It stays as it is, whatever becomes of the entry in the list (`discounts.ts`).
   */
  discount?: { percent: number; normal: Partial<Record<Product, number>> };
  /**
   * Cancelling brings back what was paid until so many hours before the start (`conditions.ts`).
   * Missing on a trial, where a discount leaves nothing to pay, and on requests from before there was
   * such a rule: those are free until the start.
   */
  freeHours?: number;
  /** When it can come back as money. Missing on requests from before 2026-12-26: only as credit. */
  moneyBack?: MoneyBack;
  /** When we first confirmed it: the days of `moneyBack` run from then, whatever moves later. */
  confirmed?: number;
  /**
   * It was confirmed automatically and has to be paid by then (`payUntil`); at its start at the
   * latest. Missing where the operator confirmed it.
   */
  payBy?: number;
  /** That time from before the lead asked for another start: a new one is not later (`confirmIn`). */
  payLimit?: number;
  /** What of `held` a credit has paid: that never comes back as money. */
  byCredit?: Product[];
  /** We moved it: cancelling is free at least until then, or until the start if that is sooner. */
  promised?: number;
  /** Cancelled by the lead when it was too late: nothing came back, and its invoice stands. */
  late?: true;
  /** The money that came for it, and when, for the reports (`totals.ts`): not what credits paid. */
  received?: { at: number; eur: number };
  /** What went back as credits when it fell through: how many, and EUR as far as it is known. */
  returned?: { at: number; n: number; eur: number; unknown?: number };
  /** It fell through and money goes back for it (`Refund`): cents, and those that we keep. */
  refund?: { at: number; cents: number; kept: number };
  /**
   * It fell through on our side: these came back as credit, and the lead may have the money instead.
   * What is spent of those credits is taken out here at once (`closeOffers`): one that comes later
   * is another one. Empty: all of it was used. Missing: there is or was no such choice, or it is made.
   */
  choice?: Product[];
  /** The lead had a paid session before this one, which is kept no longer. */
  returning?: true;
  /** When it was requested, moved or confirmed, whichever came last. */
  since?: number;
  /** The lead and the operator have been told that it is about to lapse. */
  noticed?: boolean;
  /** Whom the invoice goes to; paid sessions only. */
  billing?: Billing;
  /** The team lead wants none; those there were are being deleted. */
  noPictures?: boolean;
  /** Of the session, at most ten (`pictures.ts`). */
  pictures?: BookingPicture[];
  /** Goes up with every switch: a picture from before one is not kept after it. */
  pictureSwitches?: number;
  /**
   * How it was played, as the game server says, in parts: a new one where that server was started
   * again without the counts so far. For all players together (`played.ts` in the protocol).
   */
  played?: Record<string, Played>;
  /** What is known of its booked time, to tell whether it failed (`faults.ts`). */
  looks?: Looks;
  signs?: Signs;
  /** When that was judged, once. `look`: the operator has yet to say whether it comes back. */
  judged?: { at: number; look?: Look };
  /**
   * A mail that has to go out, written down with what it is about: whoever wrote it sends it at once,
   * and if that was cut off or refused, the timer does. `held`: what was paid.
   */
  toTell?: {
    id: "lapsed" | "lapsed_unpaid" | "failed" | "failed_trial";
    at: number;
    held: Product[];
    tries?: number;
  };
  /** When the thank-you mail went out. */
  thanked?: number;
  /** The mail service has not said whether it took that mail. */
  thanksUnsure?: boolean;
  /** Oldest first, at most `MAX_HISTORY`. Missing on bookings from before 2026-12-24. */
  history?: Step[];
}

/**
 * What an address gets taken off, which need not have an account. It can have two: the operator's, and
 * the thank-you for a testimonial. The larger one counts.
 */
export interface Discount {
  /** As accounts have it: `address` in `api.ts`. */
  email: string;
  /** 1 to 100, whole. */
  percent: number;
  /** The last day on which a request gets it, in Germany: "2027-01-31". Missing: no end. */
  until?: string;
  /** Chosen by a team lead after a testimonial (`feedback.ts`), not entered by the operator. */
  thanks?: true;
}

const discountKey = (email: string, thanks?: boolean): string =>
  thanks ? `thanks:${email}` : email;

/** A session that an operator made to try something out. It is no booking (`testSessions.ts`). */
export interface TestSession {
  id: string;
  /** The game server's session code, which the link carries. */
  code: string;
  start: number;
}

/** The operator's details on invoices. Kept here only, never in the repository. */
export interface InvoiceSettings {
  name: string;
  street: string;
  zip: string;
  city: string;
  country: string;
  email: string;
  taxNumber: string;
  vatId: string;
  iban: string;
  bic: string;
  accountHolder: string;
  paymentDays: number;
  replyTo: string;
  /** §19 UStG: no VAT. */
  smallBusiness: boolean;
}

/**
 * An issued invoice, as the list shows it. The document itself, which holds all of it, is kept
 * apart under `invoice:<number>`.
 */
export interface InvoiceEntry {
  number: string;
  booking: string;
  email: string;
  company: string;
  issued: string;
  /** The day of the session, and its start as written in mails. */
  service: string;
  start: string;
  /** Cents; negative for a cancellation invoice. */
  total: number;
  /** The invoice that this one cancels. */
  cancels?: string;
  cancelledBy?: string;
  /** What it bills fell through: a cancellation invoice is owed. */
  dropped?: boolean;
  sent?: number;
}

/**
 * What is asked for a booking through Stripe, and what became of it (`stripe/payments.ts`). Never
 * dropped, as invoices are not: the totals are made from these. Amounts are cents.
 */
export interface Bill {
  /** Ours: in the metadata at Stripe and in the keys of our calls. */
  id: string;
  booking: string;
  /** Where at Stripe it is: ids of the one mode mean nothing in the other. */
  mode?: "live";
  /** These two go with the booking. */
  email?: string;
  company?: string;
  /** The day of the session in Germany, the date of the service. */
  service: string;
  products: Product[];
  cents: number;
  made: number;
  due: number;
  /** `void`: what it is for fell through, moved or was paid otherwise. */
  wanted: "open" | "void";
  /** Voided because it was not paid by `due`: once that is done the booking is released. */
  releasing?: true;
  /** As Stripe says; `making` until it has an open invoice there. */
  state: "making" | "open" | "paid" | "uncollectible" | "void";
  customer?: string | undefined;
  /** Stripe's id of the invoice. */
  invoice?: string | undefined;
  number?: string;
  /** Stripe's pages: to pay on, and the PDF. */
  page?: string;
  pdf?: string;
  issued?: number;
  paid?: number;
  method?: string;
  /** Stripe's ids of the payments. */
  intents?: string[];
  refunded?: number;
  /** Taken back by the payer's bank, and how that stands. */
  taken?: number;
  dispute?: string;
  /** On credit notes in all, and on those from before it was paid. */
  credited?: number;
  reduced?: number;
  /** Stripe's; missing while it is not known. */
  fee?: number;
  /**
   * What the money did: it paid the booking; it came too late and is a credit; or neither was
   * possible and the operator has to pay it back.
   */
  came?: "paid" | "credit" | "refund";
  /** What the reports have been corrected by for it. */
  corrected?: number;
  /** When Stripe was asked. */
  fetched?: number;
  /** Why it is not further, how often that was, when to try again, and with which keys. */
  problem?: string;
  tries?: number;
  next?: number;
  turn?: number;
}

/**
 * Money that the operator owes a team lead, one for each booking at most (`refunds.ts`). It outlives
 * the booking and the account until it is paid back.
 */
export interface Refund {
  booking: string;
  mode?: "live";
  email: string;
  company?: string;
  cents: number;
  /** Of what was paid with money. */
  percent: number;
  /** The start of the session. */
  start: number;
  since: number;
  /** When all of it had gone back. */
  done?: number;
  /** Of the test mode, and no test card paid for it: real money may be owed (`mode.ts`). */
  hand?: true;
}

/** A mail to or from a team lead, for the operator panel. It goes with its booking. */
export interface KeptMail {
  id: string;
  booking: string;
  at: number;
  subject: string;
  /** Of a sent one. That of a received one is in the mail store (`mails.ts`). */
  text?: string;
  /** Names of attached files; the files are not kept. */
  files?: string[];
  /** A sent one that did not go out, or of which that is not known. */
  outcome?: "failed" | "unknown";
  received?: {
    from: string;
    /** It was not an answer to one of ours: the booking is the likeliest of that address. */
    guessed?: boolean;
    /** The checks of the mail service speak against the sender's address. */
    doubtful?: boolean;
    /** The operator's own inbox has a copy. */
    forwarded?: boolean;
    /** It was written to the public address: the conversation it is in too, under the same id. */
    talk?: string;
  };
}

/** A conversation at the public address, whose texts are in the mail store (`talks.ts`). */
export interface Talk {
  id: string;
  /** Of its first mail. */
  subject: string;
  /** Oldest first, never empty. */
  mails: TalkMail[];
  /** Something in it is not answered, and nobody has said that it needs no answer. */
  waits?: true;
}

/** Conversations that went before their time, for lack of room: how many, and about when last. */
export interface TalksDropped {
  n: number;
  at: number;
}

export interface TalkMail {
  id: string;
  at: number;
  /** Who wrote it, or whom our answer went to. Empty: it came without a usable address. */
  with: string;
  ours?: true;
  /** A fingerprint of its Message-ID, by which answers to it are found. */
  ref?: string;
  /** Of ours: the mail service has not said whether it took it. */
  unsure?: true;
  /** Of ours: a mail server has sent it back. */
  returned?: true;
  /** A program answered, such as out of office: nobody waits for an answer to it. */
  auto?: true;
  /** The checks speak against the sender's address, or nothing speaks for it. */
  doubt?: "fails" | "unproven";
  /** The operator's own inbox has a copy. */
  forwarded?: true;
}

/** A weekly window in UTC: `day` 0 is Sunday, `from` and `to` are minutes after midnight. */
export interface Window {
  day: number;
  from: number;
  to: number;
}

export interface Opening {
  windows: Window[];
  /** Weekly windows in UTC in which the owner is free to host. */
  hosting: Window[];
  /** UTC dates such as `2027-01-01`. */
  closed: string[];
  /** Sessions that may run at the same time. */
  capacity: number;
}

/** A sign-in code that was sent, kept under the ticket of the page that asked. All as hashes. */
export interface Challenge {
  /** Whose it is. */
  address: string;
  hash: string;
  tries: number;
  /** When the short code ends; the record goes at `expires`, with the long code if there is one. */
  codeExpires: number;
  long?: string;
  expires: number;
}

/** When something rate limited was done. */
export interface Counter {
  times: number[];
  expires: number;
}

export interface Token {
  email: string;
  expires: number;
}

export interface Tx {
  /**
   * Says whether real money counts here or that of the test mode, once and before all else
   * (`mode.ts`). From then on only credits, bills and refunds of that mode are seen, and what is
   * written is of it.
   */
  enter(mode: Mode | undefined, now: number): void;
  /** What the test mode has left behind; undefined while it counts. */
  aside(): Aside | undefined;
  /** Whether there is real money in the store. */
  hasReal(): boolean;
  account(email: string): Account | undefined;
  accounts(): Account[];
  putAccount(account: Account): void;
  deleteAccount(email: string): void;
  bookings(): Booking[];
  putBooking(booking: Booking): void;
  /** With its mails. The totals of the reports keep that there was one. */
  deleteBooking(id: string, now: number): void;
  tests(): TestSession[];
  putTest(test: TestSession): void;
  deleteTest(id: string): void;
  /** Totals, settings and state of the reports. */
  reports(): KeptReports;
  putReports(reports: KeptReports): void;
  /** Adds to the total of a month for good; bookings are counted by themselves. */
  count(at: number, key: TotalKey, by: number): void;
  discounts(): Discount[];
  putDiscount(discount: Discount): void;
  /** `thanks`: only the thank-you, or only the operator's; without it both. */
  deleteDiscount(email: string, thanks?: boolean): void;
  feedback(): Feedback[];
  putFeedback(entry: Feedback): void;
  deleteFeedback(id: string): void;
  opening(): Opening;
  putOpening(opening: Opening): void;
  /** Whether requests without a host are confirmed without the operator; undefined until they have said. */
  autoConfirm(): boolean | undefined;
  putAutoConfirm(on: boolean): void;
  challenge(key: string): Challenge | undefined;
  putChallenge(key: string, challenge: Challenge): void;
  deleteChallenge(key: string): void;
  /** Those sent to one address, by key. */
  challengesOf(address: string): [string, Challenge][];
  counter(key: string): Counter | undefined;
  putCounter(key: string, counter: Counter): void;
  deleteCounter(key: string): void;
  token(hash: string): Token | undefined;
  putToken(hash: string, token: Token): void;
  deleteToken(hash: string): void;
  deleteTokensOf(email: string): void;
  /**
   * What has to go from the picture store, and from when on: files, or all of a booking
   * (`<booking>/`). It stays here until the store has confirmed it.
   */
  doomed(): [target: string, from: number][];
  doom(target: string, from: number): void;
  undoom(target: string): void;
  prune(now: number): void;
  settings(): InvoiceSettings | undefined;
  putSettings(settings: InvoiceSettings): void;
  templates(): Templates;
  putTemplates(templates: Templates): void;
  mails(): KeptMail[];
  /** The oldest ones go if there are too many. */
  putMail(mail: KeptMail): void;
  talks(): Talk[];
  /** Others go if there are too many: `talksByWorth` says which. */
  putTalk(talk: Talk): void;
  /** With what its mails have left with a booking. */
  deleteTalk(id: string): void;
  talksDropped(): TalksDropped | undefined;
  invoices(): InvoiceEntry[];
  putInvoice(entry: InvoiceEntry): void;
  bills(): Bill[];
  putBill(bill: Bill): void;
  /** Only one that never became an invoice. */
  deleteBill(id: string): void;
  refunds(): Refund[];
  putRefund(refund: Refund): void;
  deleteRefund(booking: string): void;
  /** 1, 2, 3 and on: a number is taken once, with what is written in the same go. */
  nextInvoiceNumber(): number;
  /** A document that is written once and never changed. */
  putDocument(key: string, data: Buffer): void;
}

export interface Database {
  /**
   * Runs `work` alone, so that what it read still holds when it writes: capacity, credits and
   * attempts depend on it. If it throws, nothing is written.
   */
  atomically<T>(work: (tx: Tx) => T): Promise<T>;
  document(key: string): Promise<Buffer | undefined>;
  /** How large the state was when it was last read or written, where there is a limit to that. */
  readonly bytes?: number | undefined;
}

export interface Data {
  accounts: Map<string, Account>;
  bookings: Map<string, Booking>;
  tests: Map<string, TestSession>;
  discounts: Map<string, Discount>;
  feedback: Map<string, Feedback>;
  opening: Opening;
  autoConfirm?: boolean;
  challenges: Map<string, Challenge>;
  counters: Map<string, Counter>;
  tokens: Map<string, Token>;
  doomed: Map<string, number>;
  settings?: InvoiceSettings;
  templates: Templates;
  mails: Map<string, KeptMail>;
  talks: Map<string, Talk>;
  talksDropped?: TalksDropped;
  invoices: Map<string, InvoiceEntry>;
  bills: Map<string, Bill>;
  refunds: Map<string, Refund>;
  invoiceSeq: number;
  reports: KeptReports;
  /** Payments are, or were last, live. */
  world?: "live";
}

export const emptyData = (): Data => ({
  accounts: new Map(),
  bookings: new Map(),
  tests: new Map(),
  discounts: new Map(),
  feedback: new Map(),
  // Closed until the operator sets opening times.
  opening: { windows: [], hosting: [], closed: [], capacity: 1 },
  challenges: new Map(),
  counters: new Map(),
  tokens: new Map(),
  doomed: new Map(),
  templates: {},
  mails: new Map(),
  talks: new Map(),
  invoices: new Map(),
  bills: new Map(),
  refunds: new Map(),
  invoiceSeq: 0,
  reports: noReports(),
});

const MAPS = [
  ...["accounts", "bookings", "challenges", "counters", "tokens", "invoices", "doomed", "mails"],
  ...["tests", "bills", "refunds", "discounts", "feedback", "talks"],
] as const;

export const encodeData = (data: Data): string =>
  JSON.stringify(data, (_key, value: unknown) => (value instanceof Map ? [...value] : value));

export function decodeData(text: string): Data {
  const kept = JSON.parse(text) as Record<string, unknown>;
  const data: Data = { ...emptyData(), ...(kept as Partial<Data>) };
  const maps = data as unknown as Record<string, Map<string, unknown>>;
  for (const name of MAPS) maps[name] = new Map(kept[name] as [string, unknown][] | undefined);
  // Fingerprints of spent trials, from when there was one trial a person: the next write drops them.
  delete (data as { spentTrials?: unknown }).spentTrials;
  return data;
}

/** Sign-ins of one address that stay; the oldest go first. */
const TOKENS_PER_ACCOUNT = 5;
/** Sessions that are over or fell through are kept this long, and no more than this of each account. */
const KEPT_MS = 90 * 24 * 60 * 60 * 1000;
const KEPT_PER_ACCOUNT = 20;

/**
 * Old sessions go, and accounts with nothing in them. One with pictures stays until those are gone, which is long before `KEPT_MS`:
 * the picture store deletes by itself after 30 days.
 */
function forgetOld(data: Data, now: number): void {
  const closed = [...data.bookings.values()]
    .filter((b) => (isLive(b) ? b.state === "booked" && endOf(b) <= now : true))
    .sort((a, b) => b.start - a.start);
  const counts = new Map<string, number>();
  const old: string[] = [];
  for (const booking of closed) {
    const count = (counts.get(booking.email) ?? 0) + 1;
    counts.set(booking.email, count);
    const surplus = count > KEPT_PER_ACCOUNT && !booking.pictures?.length;
    if (surplus || booking.start < now - KEPT_MS) old.push(booking.id);
  }
  // The first of them first, so that the later ones know that they had one before.
  for (const id of old.reverse()) retire(data.bookings, data.reports, id, now);
  const holding = [data.bookings, data.tokens, data.feedback].flatMap((map) => [...map.values()]);
  const used = new Set(holding.map((x) => x.email));
  for (const { email, credits, created } of data.accounts.values()) {
    const empty = Object.values(credits).every((count) => !count);
    if (empty && !used.has(email) && created < now - KEPT_MS) data.accounts.delete(email);
  }
}

/** The thank-you of that address is gone: nobody has to be told of it, and nothing keeps the address. */
function forgetUntold(data: Data, to: string): void {
  for (const account of data.accounts.values()) {
    if (account.untold?.to === to) delete account.untold;
  }
}

/** Money that has gone back, once nothing is left that it was for. */
function forgetRefunds(data: Data): void {
  for (const { booking, done } of data.refunds.values()) {
    if (done && !data.bookings.has(booking)) data.refunds.delete(booking);
  }
}

/** Mails that are too old, or whose booking is gone. */
function forgetMails(data: Data, now: number): void {
  for (const { id, booking, at } of data.mails.values()) {
    if (at < now - MAIL_DAYS * DAY || !data.bookings.has(booking)) data.mails.delete(id);
  }
}

export const lastOf = ({ mails }: Talk): number => mails.at(-1)?.at ?? 0;

/** Conversations whose last mail is too old. */
function forgetTalks(data: Data, now: number): void {
  for (const talk of data.talks.values()) {
    if (lastOf(talk) < now - MAIL_DAYS * DAY) data.talks.delete(talk.id);
  }
  if (data.talksDropped && data.talksDropped.at < now - MAIL_DAYS * DAY) delete data.talksDropped;
}

/** Answered by us, else by the best that the checks say about one of its mails. */
function worthOf({ mails }: Talk): number {
  if (mails.some(({ ours }) => ours)) return 3;
  if (mails.some(({ doubt }) => !doubt)) return 2;
  return mails.some(({ doubt }) => doubt === "unproven") ? 1 : 0;
}
/** What is kept longest first; of the same worth the newest. */
const talksByWorth = (data: Data): Talk[] =>
  [...data.talks.values()].sort((a, b) => worthOf(b) - worthOf(a) || lastOf(b) - lastOf(a));

/** For lack of room, which the panel says. */
function dropTalks(data: Data, talks: Talk[]): void {
  if (talks.length === 0) return;
  // The newest mail is as good as a clock here.
  const at = Math.max(...[...data.talks.values()].map(lastOf));
  data.talksDropped = { n: (data.talksDropped?.n ?? 0) + talks.length, at };
  for (const { id } of talks) data.talks.delete(id);
}

/** `newest` stays in any case: it is being written. */
function capTalks(data: Data, newest: string): void {
  const mine = data.talks.get(newest)!;
  mine.mails = mine.mails.slice(-MAX_MAILS_PER_TALK);
  let all = 1;
  let mails = mine.mails.length;
  const over = talksByWorth(data).filter(({ id, mails: own }) => {
    if (id === newest) return false;
    if (all >= MAX_TALKS || mails + own.length > MAX_TALK_MAILS) return true;
    all++;
    mails += own.length;
    return false;
  });
  dropTalks(data, over);
}

/** Half of what strangers wrote goes before anything about a booking does. False: there is none. */
export function shedTalks(data: Data): boolean {
  const talks = talksByWorth(data);
  dropTalks(data, talks.slice(Math.floor(talks.length / 2)));
  return talks.length > 0;
}

const newestMails = (data: Data): KeptMail[] =>
  [...data.mails.values()].reverse().sort((a, b) => b.at - a.at);

function capMails(data: Data): void {
  const counts = new Map<string, number>();
  let all = 0;
  let characters = 0;
  for (const { id, booking, text = "" } of newestMails(data)) {
    const count = (counts.get(booking) ?? 0) + 1;
    counts.set(booking, count);
    const fits =
      count <= MAX_MAILS_PER_BOOKING &&
      all < MAX_KEPT_MAILS &&
      characters + text.length <= MAX_KEPT_MAIL_TEXT;
    if (!fits) data.mails.delete(id);
    else {
      all++;
      characters += text.length;
    }
  }
}

/** Makes room for what matters more: the older half of the mails goes. False: there are none. */
export function shedMails(data: Data): boolean {
  const mails = newestMails(data);
  for (const { id } of mails.slice(Math.floor(mails.length / 2))) data.mails.delete(id);
  return mails.length > 0;
}

/**
 * The same with the histories of bookings: the half that is first to be forgotten loses them, those
 * that are over before those to come. The bookings stay as they are.
 */
export function shedHistory(data: Data): boolean {
  const kept = [...data.bookings.values()]
    .filter((b) => b.history)
    .sort((a, b) => Number(isLive(a)) - Number(isLive(b)) || a.start - b.start);
  for (const booking of kept.slice(0, Math.ceil(kept.length / 2))) delete booking.history;
  return kept.length > 0;
}

/** How sessions were played, all of it: the least needed of what is written about bookings. */
export function shedPlayed(data: Data): boolean {
  const kept = [...data.bookings.values()].filter((b) => b.played);
  for (const booking of kept) delete booking.played;
  const tests = Object.values(data.reports.tests ?? {});
  const parts = tests.some((test) => Object.keys(test.parts).length > 0);
  for (const test of tests) test.parts = {};
  delete data.reports.failures;
  return kept.length > 0 || parts;
}

/** The older half of the months of the reports, if there is nothing else left to give up. */
export const shedReports = ({ reports }: Data): boolean =>
  capMonths(reports, Math.floor(Object.keys(reports.months).length / 2));

/** The transaction over `data`; what it writes as documents is put into `documents`. */
export function over(data: Data, documents: Map<string, Buffer>): Tx {
  const copy = <T>(value: T): T => structuredClone(value);
  let mode: Mode = data.world ?? "test";
  const counts = (record: { mode?: "live" }): boolean => (record.mode ?? "test") === mode;
  /** A copy that says of which mode it is. */
  const marked = <T extends { mode?: "live" }>(record: T): T => {
    const made = copy(record);
    if (mode === "live") made.mode = mode;
    else delete made.mode;
    return made;
  };
  return {
    enter: (wanted, now) => void (mode = enter(data, wanted, now)),
    aside: () => copy(asideOf(data)),
    hasReal: () => hasReal(data),
    account: (email) => copy(data.accounts.get(email)),
    accounts: () => copy([...data.accounts.values()]),
    putAccount: (account) => void data.accounts.set(account.email, marked(account)),
    deleteAccount: (email) => void data.accounts.delete(email),
    bookings: () => copy([...data.bookings.values()]),
    putBooking: (booking) => void data.bookings.set(booking.id, marked(booking)),
    deleteBooking: (id, now) => {
      retire(data.bookings, data.reports, id, now);
      for (const mail of data.mails.values()) if (mail.booking === id) data.mails.delete(mail.id);
    },
    tests: () => copy([...data.tests.values()]),
    putTest: (test) => {
      data.tests.set(test.id, copy(test));
      (data.reports.tests ??= {})[test.code] ??= { start: test.start, parts: {} };
    },
    deleteTest: (id) => void data.tests.delete(id),
    discounts: () => copy([...data.discounts.values()]),
    putDiscount: (discount) =>
      void data.discounts.set(discountKey(discount.email, discount.thanks), copy(discount)),
    deleteDiscount: (email, thanks) => {
      for (const which of thanks === undefined ? [false, true] : [thanks]) {
        data.discounts.delete(discountKey(email, which));
      }
      if (thanks !== false) forgetUntold(data, email);
    },
    feedback: () => copy([...data.feedback.values()]),
    putFeedback: (entry) => void data.feedback.set(entry.id, copy(entry)),
    deleteFeedback: (id) => void data.feedback.delete(id),
    reports: () => copy(data.reports),
    putReports: (reports) => void (data.reports = copy(reports)),
    count: (at, key, by) => countInto(data.reports.months)(at, key, by),
    opening: () => copy(data.opening),
    putOpening: (opening) => void (data.opening = copy(opening)),
    autoConfirm: () => data.autoConfirm,
    putAutoConfirm: (on) => void (data.autoConfirm = on),
    challenge: (key) => copy(data.challenges.get(key)),
    putChallenge: (key, challenge) => void data.challenges.set(key, copy(challenge)),
    deleteChallenge: (key) => void data.challenges.delete(key),
    challengesOf: (address) =>
      copy([...data.challenges].filter(([, challenge]) => challenge.address === address)),
    counter: (key) => copy(data.counters.get(key)),
    putCounter: (key, counter) => void data.counters.set(key, copy(counter)),
    deleteCounter: (key) => void data.counters.delete(key),
    token: (hash) => copy(data.tokens.get(hash)),
    putToken: (hash, token) => {
      data.tokens.set(hash, copy(token));
      const own = [...data.tokens]
        .filter(([, kept]) => kept.email === token.email)
        .sort(([, a], [, b]) => b.expires - a.expires);
      for (const [old] of own.slice(TOKENS_PER_ACCOUNT)) data.tokens.delete(old);
    },
    deleteToken: (hash) => void data.tokens.delete(hash),
    deleteTokensOf: (email) => {
      for (const [hash, token] of data.tokens) if (token.email === email) data.tokens.delete(hash);
    },
    doomed: () => [...data.doomed],
    doom: (target, from) => void data.doomed.set(target, from),
    undoom: (target) => void data.doomed.delete(target),
    prune: (now) => {
      for (const map of [data.challenges, data.counters, data.tokens]) {
        for (const [key, { expires }] of map) if (expires <= now) map.delete(key);
      }
      for (const { id, start } of data.tests.values()) {
        if (start + TEST_SESSION_MS <= now) data.tests.delete(id);
      }
      const ended = germanDayAfter(now, -DISCOUNT_KEPT_DAYS);
      for (const [key, { email, until, thanks }] of data.discounts) {
        if (!until || until >= ended) continue;
        data.discounts.delete(key);
        if (thanks) forgetUntold(data, email);
      }
      for (const { id, at } of data.feedback.values()) {
        if (at < now - FEEDBACK_DAYS * DAY) data.feedback.delete(id);
      }
      retireStays(data.reports, now);
      data.reports.since ??= now;
      forgetOld(data, now);
      forgetRefunds(data);
      forgetMails(data, now);
      forgetTalks(data, now);
    },
    settings: () => copy(data.settings),
    putSettings: (settings) => void (data.settings = copy(settings)),
    templates: () => copy(data.templates),
    putTemplates: (templates) => void (data.templates = copy(templates)),
    mails: () => copy([...data.mails.values()]),
    putMail: (mail) => {
      data.mails.set(mail.id, copy(mail));
      capMails(data);
    },
    talks: () => copy([...data.talks.values()]),
    putTalk: (talk) => {
      data.talks.set(talk.id, copy(talk));
      capTalks(data, talk.id);
    },
    deleteTalk: (id) => {
      for (const mail of data.talks.get(id)?.mails ?? []) data.mails.delete(mail.id);
      data.talks.delete(id);
    },
    talksDropped: () => copy(data.talksDropped),
    invoices: () => copy([...data.invoices.values()]),
    putInvoice: (entry) => void data.invoices.set(entry.number, copy(entry)),
    bills: () => copy([...data.bills.values()].filter(counts)),
    putBill: (bill) => void data.bills.set(bill.id, marked(bill)),
    deleteBill: (id) => void data.bills.delete(id),
    refunds: () => copy([...data.refunds.values()].filter(counts)),
    putRefund: (refund) => void data.refunds.set(refund.booking, marked(refund)),
    deleteRefund: (booking) => void data.refunds.delete(booking),
    nextInvoiceNumber: () => ++data.invoiceSeq,
    putDocument: (key, bytes) => void documents.set(key, Buffer.from(bytes)),
  };
}

/** Everything is gone when the program ends. */
export class MemoryDatabase implements Database {
  private data = emptyData();
  private readonly documents = new Map<string, Buffer>();

  atomically<T>(work: (tx: Tx) => T): Promise<T> {
    return new Promise((resolve) => {
      const draft = structuredClone(this.data);
      const written = new Map<string, Buffer>();
      const result = work(over(draft, written));
      for (const key of written.keys()) {
        if (this.documents.has(key)) throw new Error("a document is written once");
      }
      for (const [key, data] of written) this.documents.set(key, data);
      this.data = draft;
      resolve(result);
    });
  }

  document(key: string): Promise<Buffer | undefined> {
    return Promise.resolve(this.documents.get(key));
  }

  /** For tests: everything, as text. */
  dump(): string {
    return encodeData(this.data);
  }
}
