/** The account service's calls that only an operator may make; the service refuses others. */
import type {
  Billing,
  Correction,
  Credits,
  Look,
  MailTemplate,
  Phase,
  Product,
  Report,
  ReportSettings,
} from "@couch-crawl/protocol";
import { AccountApi, type Booking, type TestSession } from "../account/api";
import type { UtcWindow } from "./hours";

export interface Opening {
  /** Weekly windows in UTC. */
  windows: UtcWindow[];
  /** Weekly windows in UTC in which the operator is free to host. */
  hosting: UtcWindow[];
  /** UTC dates such as `2027-01-01`. */
  closed: string[];
  /** Sessions that may run at the same time. */
  capacity: number;
  /**
   * Whether requests without a host are confirmed without the operator. `stripe`: its mode, missing
   * while payments are not Stripe's; `ready`: the invoice details are there. Only read here, and
   * missing from a service that is older than this page.
   */
  automatic?: { on: boolean; stripe?: "test" | "live"; ready?: boolean };
}

/** Something that is wrong now, as the mail about it says. */
export interface Alert {
  id: string;
  title: string;
  what: string;
  /** What to do first. */
  first: string[];
  since: string;
  /** When it was last seen. */
  last: string;
  /** The mail about it has gone out. */
  told: boolean;
  /** No mail for now: there were several about it lately. */
  held?: true;
}

/** What the requests of an address get taken off. */
export interface Discount {
  email: string;
  /** 1 to 100, whole. */
  percent: number;
  /** The last day, in Germany; missing: no end. */
  until?: string;
  /** That day is over. */
  ended?: true;
  /** A team lead gave it to the address after a testimonial. */
  thanks?: true;
}

/** A team lead whose mail about a discount they gave to the address `to` may not have gone out. */
export interface Untold {
  email: string;
  to: string;
  until: string;
}

/** What a team lead wrote after a session; one of the two texts is there. */
export interface Feedback {
  id: string;
  email: string;
  /** ISO time. */
  at: string;
  feedback?: string;
  testimonial?: string;
  /** As they want to be named. */
  name?: string;
  role?: string;
  company?: string;
  /** They have allowed us to publish the testimonial. */
  publish?: true;
  /** They knew of the thank-you by then, from an earlier testimonial. */
  knew?: true;
}

export interface OperatorBooking extends Booking {
  email: string;
  /** Opens the session as its host. For nobody but the host. */
  hostLink?: string;
  /** How many are kept. */
  mails?: { sent: number; received: number };
  /**
   * It is not clear whether it failed. `spent`: money went back for it already. `given`: when the
   * operator last gave the lead something since its start.
   */
  look?: Look & { spent?: boolean; given?: number };
  /** Where payments are Stripe's: this one is still marked as paid by hand. */
  byHand?: true;
  /**
   * Payments are live, and it was paid in the test mode only: how. Empty: not paid, but confirmed
   * then, and it waits again.
   */
  tried?: ("card" | "credit" | "hand")[];
}

/** What the test mode left behind once payments are live; none of it is money. */
export interface Aside {
  /** `gifts`: so many of `n` the operator had given. */
  credits: { email: string; product: Product; n: number; gifts: number }[];
  /** Cents. `hand`: for a session that was marked as paid by hand. */
  refunds: { email: string; cents: number; hand?: true }[];
}

/** What is asked for a booking through Stripe. Amounts are cents. */
export interface Bill {
  id: string;
  booking: string;
  /** `making`: not at Stripe yet. */
  state: "making" | "open" | "overdue" | "paid" | "uncollectible" | "void";
  number?: string;
  cents: number;
  due: string;
  issued?: string;
  paid?: string;
  method?: string;
  refunded?: number;
  /** Taken back by the payer's bank, and Stripe's word for how that stands. */
  taken?: number;
  dispute?: string;
  credited?: number;
  /** Missing while Stripe has not said it. */
  fee?: number;
  left?: number;
  pdf?: string;
  dashboard?: string;
  fetched?: string;
  problem?: string;
  came?: "paid" | "credit" | "refund";
  stillBooked?: boolean;
  otherDay?: true;
  ending?: true;
  /** Its money went back, and it is there as a credit too. */
  twice?: true;
}

/** Money that is due to a team lead, or went back. Amounts are cents. */
export interface Refund {
  booking: string;
  email: string;
  company?: string;
  /** Of the session. */
  start: string;
  cents: number;
  /** Of what was paid with money. */
  percent: number;
  /** When it was cancelled. */
  since: string;
  /** The last day for it, in Germany. */
  by: string;
  /** What has gone back so far, as Stripe says. */
  sent?: number;
  /** All of it went back then. */
  done?: string;
  /** Of the invoice at Stripe. */
  number?: string;
  dashboard?: string;
  disputed?: true;
  /** It was not paid through Stripe: it is marked as sent here. */
  byHand?: true;
}

export interface StripeMonth {
  month: string;
  issued: { n: number; cents: number };
  open: { n: number; cents: number };
  paid: { n: number; cents: number };
  back: number;
  fee: number;
  left: number;
  unknown: number;
}

export interface StripeView {
  mode: "test" | "live";
  bills: Bill[];
  /** The newest first. */
  months: StripeMonth[];
  fetched?: string;
}

/** Who is connected to a session right now. */
export interface NowSession {
  /** Of the booking or the test session. */
  id: string;
  phase: Phase;
  players: number;
  host: boolean;
}

/** The game server as the account service finds it (`services/account/src/now.ts`). */
export type ServerNow =
  | {
      state: "awake";
      since?: string;
      /** Missing from a game server that does not name them yet. */
      sessions?: NowSession[];
      /** Open there, and none of ours that is on. */
      others?: { n: number; players: number };
      players: number;
    }
  | { state: "asleep" | "starting" | "unsure" | "silent" };

/** A mail to or from the team lead of a booking. */
export interface KeptMail {
  id: string;
  received: boolean;
  at: string;
  subject: string;
  text?: string;
  /** Names only. */
  files: string[];
  /** A sent one that did not go out, or of which that is not known. */
  outcome?: "failed" | "unknown";
  from?: string;
  /** Found by the sender's address, not by an answered mail. */
  guessed?: boolean;
  /** The mail service's checks speak against the sender. */
  doubtful?: boolean;
  /** The operator's own inbox has a copy. */
  forwarded?: boolean;
  /** It was written to the public address, and is answered there. */
  talk?: string;
}

/** What the service can do with mails to its public address. */
export interface TalksState {
  address: string;
  receiving: boolean;
  answering: boolean;
  /** So many conversations went before their time, for lack of room; the last at about `at`. */
  dropped?: { n: number; at: string };
}

/** A conversation at the public address, as the list shows it. */
export interface TalkLine {
  id: string;
  subject: string;
  /** Who wrote last. */
  with: string;
  at: string;
  mails: number;
  /** Not answered yet. */
  waits: boolean;
  /** Our last answer came back. */
  returned?: boolean;
}

export interface TalkMail {
  id: string;
  at: string;
  /** Who wrote it, or whom our answer went to; empty: it came without a usable address. */
  with: string;
  ours: boolean;
  /** Missing if it is not there any more. */
  text?: string;
  /** Of ours: what went out below it. */
  quoted?: string;
  /** Names only. */
  files: string[];
  /** Of ours: it is not known whether it went out. */
  unsure?: boolean;
  /** Of ours: a mail server sent it back, and what that said. */
  returned?: boolean;
  why?: string;
  /** A program's answer. */
  auto?: boolean;
  /** The mail service's checks speak against the sender, or nothing speaks for them. */
  doubt?: "fails" | "unproven";
  /** The operator's own inbox has a copy. */
  forwarded?: boolean;
}

export interface Settings {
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
  smallBusiness: boolean;
}

export interface Invoice {
  number: string;
  booking: string;
  email: string;
  company: string;
  issued: string;
  /** The day of the session. */
  service?: string;
  /** Cents. */
  total: number;
  cancels?: string;
  cancelledBy?: string;
  sent?: number;
  needsCancellation: boolean;
}

export interface Draft {
  number: string;
  /** Base64. */
  pdf: string;
  subject: string;
  body: string;
  missing: string[];
}

export interface Template extends MailTemplate {
  id: string;
  title: string;
  hasSubject: boolean;
  custom: boolean;
  placeholders: { name: string; required: boolean }[];
}

export class OperatorApi extends AccountApi {
  opening(): Promise<Opening> {
    return this.call("GET", "/operator/opening");
  }

  async setAutomatic(on: boolean): Promise<void> {
    await this.call("PUT", "/operator/automatic", { on });
  }

  async setOpening(opening: Opening): Promise<void> {
    await this.call("PUT", "/operator/opening", opening);
  }

  /**
   * `receiving`: whether mails from team leads arrive at the service. `tests`: missing where the
   * service knows of no test sessions yet, as `refunds` and `alerts` are where it knows of none, and
   * `talks`, how many mails to the public address wait. `aside`: only while payments are, or were
   * last, live.
   */
  bookings(): Promise<{
    bookings: OperatorBooking[];
    receiving?: boolean;
    tests?: TestSession[];
    refunds?: Refund[];
    alerts?: Alert[];
    talks?: { waiting: number };
    aside?: Aside;
  }> {
    return this.call("GET", "/operator/bookings");
  }

  talks(): Promise<TalksState & { talks: TalkLine[] }> {
    return this.call("GET", "/operator/talks");
  }

  talk(id: string): Promise<{ id: string; subject: string; mails: TalkMail[] }> {
    return this.call("GET", `/operator/talks/${encodeURIComponent(id)}`);
  }

  /**
   * The answer waits for the mail service. The same `id` again sends nothing more. `sure`: also where
   * the checks speak against the sender.
   */
  async answerTalk(answer: {
    talk: string;
    mail: string;
    id: string;
    text: string;
    sure?: true;
  }): Promise<void> {
    await this.call("POST", "/operator/talks", answer, 25_000);
  }

  async settleTalk(talk: string): Promise<void> {
    await this.call("PUT", "/operator/talks", { talk });
  }

  async deleteTalk(id: string): Promise<void> {
    await this.call("DELETE", `/operator/talks/${encodeURIComponent(id)}`);
  }

  /** `server` is missing where the service cannot ask it. Asking never starts it. */
  now(): Promise<{ at: string; server?: ServerNow }> {
    return this.call("GET", "/operator/now");
  }

  /** Mails the operators what a mail about trouble looks like. */
  async alertSample(): Promise<void> {
    await this.call("POST", "/operator/alerts");
  }

  /** On the live game server, from now on; the answer waits for the start function. */
  makeTest(): Promise<TestSession> {
    return this.call("POST", "/operator/tests", undefined, 25_000);
  }

  async endTest(id: string): Promise<void> {
    await this.call("DELETE", `/operator/tests/${encodeURIComponent(id)}`);
  }

  /** Those of one booking, the newest first. */
  async mails(booking: string): Promise<KeptMail[]> {
    const path = `/operator/mails/${encodeURIComponent(booking)}`;
    return (await this.call<{ mails: KeptMail[] }>("GET", path)).mails;
  }

  /** A request is confirmed: it is booked, or awaits payment. */
  confirm(booking: string): Promise<Booking> {
    return this.call("POST", "/operator/confirm", { booking });
  }

  decline(booking: string): Promise<Booking> {
    return this.call("POST", "/operator/decline", { booking });
  }

  /** `day`: when the money arrived, in Germany. */
  markPaid(booking: string, day: string): Promise<Booking> {
    return this.call("POST", "/operator/paid", { booking, day });
  }

  /** One with a `look`: everything comes back, or nothing. `given` as the look says it. */
  settleLook(booking: string, back: boolean, given?: number): Promise<Booking> {
    return this.call("POST", "/operator/failed", { booking, back, given });
  }

  /** The money that is due for it was sent by hand. */
  markSent(booking: string): Promise<void> {
    return this.call("POST", "/operator/refunds", { booking });
  }

  moveAny(id: string, start: string): Promise<Booking> {
    return this.call("PUT", `/operator/bookings/${encodeURIComponent(id)}`, { start });
  }

  cancelAny(id: string): Promise<Booking> {
    return this.call("DELETE", `/operator/bookings/${encodeURIComponent(id)}`);
  }

  async templates(): Promise<Template[]> {
    return (await this.call<{ templates: Template[] }>("GET", "/operator/templates")).templates;
  }

  /** `undefined`: back to the default. */
  async saveTemplate(id: string, template: MailTemplate | undefined): Promise<void> {
    await this.call("PUT", "/operator/templates", { id, ...(template ?? { reset: true }) });
  }

  previewTemplate(id: string, template: MailTemplate): Promise<MailTemplate> {
    return this.call("POST", "/operator/preview", { id, ...template });
  }

  /** The mail to the team lead with the chosen pictures; `preview`: only its words. */
  thank(
    mail: { booking: string; pictures: string[] } & (MailTemplate | { preview: true }),
  ): Promise<MailTemplate> {
    // Several megabytes go to the mail service meanwhile.
    return this.call("POST", "/operator/thanks", mail, 35_000);
  }

  settings(): Promise<Settings> {
    return this.call("GET", "/operator/settings");
  }

  async saveSettings(settings: Settings): Promise<void> {
    await this.call("PUT", "/operator/settings", settings);
  }

  async invoices(): Promise<Invoice[]> {
    return (await this.call<{ invoices: Invoice[] }>("GET", "/operator/invoices")).invoices;
  }

  /** `preview`: nothing is issued or sent. */
  invoice(booking: string, billing: Billing, preview: boolean): Promise<Draft> {
    return this.call("POST", "/operator/invoices", { booking, billing, preview });
  }

  /** The cancellation invoice of `invoice`. */
  storno(invoice: string, preview: boolean): Promise<Draft> {
    return this.call("POST", "/operator/storno", { invoice, preview });
  }

  async resend(invoice: string): Promise<void> {
    await this.call("POST", "/operator/resend", { invoice });
  }

  async invoicePdf(number: string): Promise<string> {
    const path = `/operator/invoices/${encodeURIComponent(number)}`;
    return (await this.call<{ pdf: string }>("GET", path)).pdf;
  }

  /** A how-to guide: its file name, and the PDF as base64. */
  guide(id: string): Promise<{ name: string; pdf: string }> {
    return this.call("GET", `/operator/guides/${encodeURIComponent(id)}`);
  }

  /** `stripe` is missing while payments are not Stripe's. */
  stripe(): Promise<{ stripe?: StripeView }> {
    return this.call("GET", "/operator/stripe");
  }

  /** Asks Stripe how things stand, for one booking or for all; `more` are left for another go. */
  fetchStripe(booking?: string): Promise<{ more: number }> {
    return this.call("POST", "/operator/stripe", booking ? { booking } : {}, 35_000);
  }

  reports(): Promise<Report> {
    return this.call("GET", "/operator/reports");
  }

  async saveReportSettings(settings: ReportSettings): Promise<void> {
    await this.call("PUT", "/operator/reports", settings);
  }

  /** Adds one to those there are. */
  async correct(correction: Omit<Correction, "entered">): Promise<void> {
    await this.call("POST", "/operator/corrections", correction);
  }

  async discounts(): Promise<Discount[]> {
    return (await this.call<{ discounts: Discount[] }>("GET", "/operator/discounts")).discounts;
  }

  /** Enters one, or changes that of the address. */
  async putDiscount(discount: Pick<Discount, "email" | "percent" | "until">): Promise<void> {
    await this.call("PUT", "/operator/discounts", discount);
  }

  /** `thanks`: the one that a team lead gave it, not ours. */
  async removeDiscount(email: string, thanks = false): Promise<void> {
    await this.call("PUT", "/operator/discounts", { email, remove: true, thanks });
  }

  /** The newest first. */
  feedback(): Promise<{ feedback: Feedback[]; untold: Untold[] }> {
    return this.call("GET", "/operator/feedback");
  }

  /** The operator has told that team lead of the discount. */
  async markTold(email: string): Promise<void> {
    await this.call("POST", "/operator/feedback", { told: email });
  }

  async removeFeedback(id: string): Promise<void> {
    await this.call("POST", "/operator/feedback", { id, remove: true });
  }

  /** Gives (positive) or takes back (negative) credits; answers with what the account has then. */
  grant(email: string, product: Product, change: number): Promise<{ credits: Credits }> {
    return this.call("POST", "/operator/credits", { email, product, change });
  }
}
