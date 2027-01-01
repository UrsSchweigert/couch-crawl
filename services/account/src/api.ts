/**
 * The account service's HTTP API. Signed-in calls carry `Authorization: Bearer <token>`; there are
 * no cookies. Nothing of a request is logged.
 *
 *   POST   /signin/code {email, known?}    -> 202 {ticket}, the same whether there is an account
 *                                             or not; `known`: from earlier sign-ins in this browser
 *   POST   /signin {email, code, ticket}   -> 200 {token, email, operator, known}; with a
 *                                             long code the ticket may be any
 *   GET    /link/<code>                    -> 200 {kind, opens, start, end, open}; no sign-in. `opens`:
 *                                             from when on it can be joined. 404 with why it is dead:
 *                                             not-found, link-waiting, link-cancelled, link-over
 *   GET    /release                        -> 200 {busy, release, protocol}; no sign-in. For a deploy
 *                                             (infra/aws/release.mjs): whether a session is running or
 *                                             due soon, yes or no, and which program this is
 * Only for Stripe, header `Stripe-Signature`:
 *   POST   /stripe                         -> 200 {received}; an event. 400 "bad-signature",
 *                                             503 "stripe-off" while payments are not Stripe's
 * Only for the game server, header `X-Server-Key`:
 *   GET    /session/<code>                 -> 200 {kind, size?, opens, opensIn, start, startsIn, endsIn,
 *                                             adminKey, hostKey?, pictures}; `hostKey`: with a host only
 *   POST   /session/<code>/pictures {id, score, drop?, jpeg} -> 204
 *   PUT    /session/<code>/pictures {on}   -> 204; off deletes, also after the end. 404 "no-booking":
 *                                             there is nothing (any more) to delete
 *   POST   /session/<code>/played {id, ...} -> 204; how it was played so far (`played.ts` in the
 *                                             protocol), again with the same `id` as it goes on. 404
 *                                             "no-booking": nobody wants to know (any more)
 * Everybody signed in:
 *   POST   /signout                        -> 204
 *   GET    /account?zone=<time zone>       -> 200 {email, credits, trialAvailable, bookings, operator,
 *                                             known, feedback?}; `feedback`: `FeedbackView`
 *                                             (feedback.ts), once there is something to write about
 *   DELETE /account?credit=none            -> 204; `credit` as for a booking, needed if one of them
 *                                             is too late to be cancelled for a credit
 *   POST   /feedback {feedback?, testimonial?, name?, role?, company?, publish?} -> 204; after a
 *                                             session that was played, one of the two texts at least.
 *                                             409 "not-played", 429 "feedback-used"
 *   POST   /gift {email}                   -> 200 {until, mailed}; once, while `feedback.gift` of the account
 *                                             is there: the discount for that address. The lead
 *                                             gets a mail about it (`mailed`), the address never.
 *                                             The same answer whatever the address has. 409 "no-gift"
 *   GET    /starts?kind=&from=&to=         -> 200 {starts}; `&booking=<id>`: for moving that one;
 *                                             `&host=`: only where the host is free too
 *   POST   /bookings {kind, start, size?, host?, billing?, prices?, freeHours?} -> 201 booking, requested;
 *                                             all but the first two for play only. `prices`: EUR for
 *                                             each product as shown, a discount taken off, `freeHours`: until how many hours
 *                                             before the start something comes back, as shown; 409
 *                                             "old-page" if they are not today's
 *   GET    /check                          -> 200 `CheckState` (check.ts in the protocol): whether the
 *                                             lead can make a connection test now
 *   POST   /check                          -> 201 {ticket, left}; counts one and starts the game
 *                                             server. 409 "no-session", 429 "checks-used", 503
 *                                             "checks-off"
 *   GET    /check/<ticket>                 -> 200 {up}: whether the game server answers us. 404 for a
 *                                             ticket that is no longer good
 *   POST   /payments {booking}             -> 200 booking; only where there is a store
 *   PUT    /bookings/<id> {start}          -> 200 booking, requested again; 409 "too-late" for a paid
 *                                             one so close to its start that no money would come back
 *   DELETE /bookings/<id>?credit=          -> 200 booking. `credit`: what the page said of what was
 *                                             paid and the lead chose: "money" for all of it as money,
 *                                             "part" for the smaller part as money, "back" for a
 *                                             credit, "none". If less than that comes back: 409
 *                                             "late"; if nothing does and it is missing: "old-page"
 *   POST   /bookings/<id>/money            -> 200 booking; money instead of the credit, for one that
 *                                             fell through on our side. 409 "credit-used"
 *   PUT    /pictures/<booking> {on}        -> 204; off deletes. The lead's own, or any for an operator
 *   GET    /pictures/<booking>/<picture>   -> 200 {jpeg} in base64
 *   DELETE /pictures/<booking>/<picture>   -> 204
 * Operators only (403 for others):
 *   GET    /operator/opening               -> 200 {windows, hosting, closed, capacity, automatic};
 *                                             `automatic.stripe`: "test" or "live"
 *   PUT    /operator/opening               -> 204; without `automatic`
 *   PUT    /operator/automatic {on}        -> 204; whether requests without a host are confirmed
 *                                             without the operator
 *   GET    /operator/bookings              -> 200 {bookings, receiving, tests, refunds, alerts,
 *                                             talks, aside?};
 *                                             `alerts`: trouble that is going on (`watch.ts`), missing if
 *                                             that cannot be found out; `receiving`:
 *                                             whether mails from team leads arrive here; `talks`:
 *                                             how many at the public address wait; `refunds`:
 *                                             money that is due or went back (`refunds.ts`); `aside`: once
 *                                             payments are live, what the test mode left (`mode.ts`)
 *   GET    /operator/now                   -> 200 `NowView` (now.ts): whether the game server is awake
 *                                             and who is in each session. Asking never starts it
 *   POST   /operator/refunds {booking}     -> 204; the money due for it was sent by hand. 409 "stripe":
 *                                             only Stripe says when that one went back
 *   POST   /operator/failed {booking, back, given?} -> 200 booking; one with a `look` (`faults.ts`): `back`
 *                                             gives everything back and mails the lead, else nothing
 *                                             happens. Once: then 409 "changed". 409 "money-back":
 *                                              money has gone back for it already.
 *                                             409 "given": the operator has given the lead something
 *                                             since its start, and `given` is not the look's
 *   POST   /operator/tests                 -> 201 {id, start, end, link}: a test session, from now on;
 *                                             no booking. 409 "too-many-tests", 429 "tests-used"
 *   GET    /operator/tests/<id>            -> 200 the same with `adminKey`, for its controls
 *   DELETE /operator/tests/<id>            -> 204; ends it
 *   GET    /operator/mails/<booking>       -> 200 {mails}, the newest first
 *   GET    /operator/talks                 -> 200 {address, receiving, answering, dropped?, talks}: `TalkLine`
 *                                             (talks.ts), the conversations at the public address,
 *                                             the newest first. `answering`: this service may write
 *                                             as `address`; `dropped` {n, at}: so many went for lack
 *                                             of room
 *   GET    /operator/talks/<id>            -> 200 {id, subject, mails}: `TalkMailView`, the oldest first
 *   POST   /operator/talks {talk, mail, id, text, sure?} -> 204; answers that mail from the public
 *                                             address. Once for each `id`. 409 "answering-off",
 *                                             "no-sender", "doubtful-sender": the checks speak against
 *                                             the sender, and `sure` is not true;
 *                                             400 "own-mailbox": the operator's own address is in the
 *                                             text; 502 "answer-refused": it did not go out,
 *                                             "mail-unknown": it may have; 429 "answers-used"
 *   PUT    /operator/talks {talk}          -> 204; that one needs no answer
 *   DELETE /operator/talks/<id>            -> 204
 *   GET    /operator/guides/<id>           -> 200 {name, pdf}, the PDF as base64: a how-to guide, `lead`,
 *                                             `player`, `host` or `operator`
 *   POST   /operator/confirm {booking}     -> 200 booking: booked, or awaiting payment
 *   POST   /operator/decline {booking}     -> 200 booking
 *   POST   /operator/paid {booking, day?}  -> 200 booking. `day`: when the money arrived, in
 *                                             Germany, "2027-01-04"; without it today. 400
 *                                             "bad-day": still to come, or before the request. 409
 *                                             "stripe": only Stripe says when that one is paid
 *   PUT    /operator/bookings/<id> {start} -> 200 booking
 *   DELETE /operator/bookings/<id>         -> 200 booking
 *   POST   /operator/thanks {booking, pictures, subject, body} -> 200 {subject, body}; mails the
 *                                             team lead. With `preview` only the words
 *   GET    /operator/stripe                -> 200 {stripe?}: `StripeView` (stripe/payments.ts); without
 *                                             it payments are not Stripe's
 *   POST   /operator/stripe {booking?}     -> 200 {more}; asks Stripe again how things stand: for one
 *                                             booking, or for those asked longest ago; `more` are left
 *   POST   /operator/credits {email, product, change} -> 200 {credits}
 *   GET    /operator/discounts             -> 200 {discounts}: `DiscountView` (discounts.ts)
 *   PUT    /operator/discounts {email, percent, until?} -> 204; enters or changes the one of that
 *                                             address, for its requests from now on. `until`: the last
 *                                             day in Germany. With `remove: true` it is deleted;
 *                                             `thanks: true`: the one that a team lead gave it
 *   GET    /operator/feedback              -> 200 {feedback, untold}: `FeedbackEntry`, `Untold`
 *                                             (feedback.ts)
 *   POST   /operator/feedback {id, remove: true} -> 204; deletes that entry. With
 *                                             {told: <email>} instead: that lead knows by now
 *   POST   /operator/alerts                -> 204; mails the operators a sample of the mails about
 *                                             trouble. 502 "no-mail", 429 "samples-used"
 *   GET    /operator/reports               -> 200 `Report` (packages/protocol/src/reports.ts)
 *   PUT    /operator/reports {prepareMinutes, mail, otherTurnover} -> 204
 *   POST   /operator/corrections {id, day, cents, why} -> 204; adds a `Correction` of the money
 *                                             received, once for each `id`
 *
 * A refusal is `{"error": "<word>"}`.
 */
import { PROTOCOL_VERSION, inviteAddress } from "@couch-crawl/protocol";
import { createHash, timingSafeEqual } from "node:crypto";
import { CODE_PATTERN } from "../../game/src/limits";
import { Bookings } from "./bookings";
import { ConnectionChecks } from "./checks";
import type { Database } from "./database";
import { Discounts } from "./discounts";
import { FeedbackBox } from "./feedback";
import { GUIDES, isGuideId, loadGuides, type Guides } from "./guides";
import { loadFonts } from "./invoice/fonts";
import type { Fonts } from "./invoice/pdf";
import { Invoicing } from "./invoices";
import { ALERT_SAMPLES, MAX_ANSWER_BODY, MAX_STRIPE_BODY, RELEASE_AHEAD_MS } from "./limits";
import type { MailSender } from "./mail";
import { CustomerMails, type MailFiles } from "./mails";
import { inMode } from "./mode";
import { Now } from "./now";
import { BookingPictures, MAX_PICTURE_BODY, type PictureFiles } from "./pictures";
import { countWithin } from "./rate";
import { Refusal } from "./refusal";
import { Reports } from "./reports";
import { randomSecrets, type Secrets } from "./secrets";
import { Payments, type StripeOptions } from "./stripe/payments";
import { CodeSignIn, type SignIn } from "./signIn";
import type { Store } from "./store";
import { Talks } from "./talks";
import { TestSessions } from "./testSessions";
import { MemoryWatch, Watch, type ServerHealth, type WatchStore } from "./watch";
import { Texts, type PublishInvitation } from "./texts";
import { decodeOpening } from "./times";

export interface ApiOptions {
  database: Database;
  mail: MailSender;
  /** Without one, nothing is paid here: the operator marks bookings as paid. */
  store?: Store;
  /**
   * All payments and new invoices go through Stripe. Without it everything is as before #90: our own
   * invoices, and the operator marks bookings as paid. Not together with a store.
   */
  stripe?: StripeOptions | undefined;
  /** Key for the hashes of sign-in codes. */
  key: string;
  /** Addresses that may use the operator calls. */
  operators: string[];
  /** Whether requests without a host are confirmed automatically until the operator says otherwise. */
  autoConfirm?: boolean;
  /** The game's address, for the links. */
  site: string;
  /** The address of the team lead's account page, for the mails. */
  accountPage?: string;
  /** What the game server shows to learn what a link opens. Without it, it learns nothing. */
  serverKey?: string;
  secrets?: Secrets;
  /** Instead of the one-time codes sent by `mail`. */
  signIn?: SignIn;
  now?: () => number;
  /** The invoice's fonts; by default those of the installed package. */
  fonts?: Fonts;
  /** The how-to guides; by default those of the repository. */
  guides?: Guides;
  publishInvitation?: PublishInvitation;
  /** Where pictures of the sessions are kept; without it none are taken. */
  pictures?: PictureFiles | undefined;
  /** Where mails from team leads arrive; without it none do. */
  received?: MailFiles | undefined;
  /** Answers to mails go to an address there, instead of to the operator's own. */
  replyDomain?: string | undefined;
  /**
   * The public address, once this service may write as it. Without it the operator panel shows what
   * arrives there and says that answering is not set up.
   */
  answerFrom?: string | undefined;
  /** What is known of trouble; without it that lasts as long as the program. */
  watch?: WatchStore;
  /** Starts the game server for a test session; without it the server is taken to be running. */
  wake?: () => Promise<void>;
  /** Asks the game server once, shortly, whether it is there; without it it is taken to be. */
  answers?: () => Promise<boolean>;
  /**
   * One short question to the game server how it is, for the operator's overview; null if it does not
   * answer. It must never start it. Without it the overview says that this is not known.
   */
  glance?: (told?: string) => Promise<ServerHealth | null>;
}

export interface ApiRequest {
  method: string;
  /** With the query. */
  url: string;
  authorization?: string | undefined;
  serverKey?: string | undefined;
  stripeSignature?: string | undefined;
  /** Where it comes from, for the rate limits. */
  source: string;
  /** Undefined if it was larger than `max` bytes; `MAX_BODY_BYTES` if nothing is said. */
  body: (max?: number) => Promise<string | undefined>;
}

export type Answer = [status: number, body?: unknown];

export interface Api {
  answer(request: ApiRequest): Promise<Answer>;
  bookings: Bookings;
  checks: ConnectionChecks;
  mails: CustomerMails;
  reports: Reports;
  payments?: Payments | undefined;
  watch: Watch;
}

/** One form of an address, or the request is refused. */
function address(value: unknown): string {
  const email = inviteAddress(typeof value === "string" ? value.trim() : value);
  if (!email) throw new Refusal(400, "bad-email");
  return email.toLowerCase();
}

async function body(request: ApiRequest, max?: number): Promise<Record<string, unknown>> {
  const text = await request.body(max);
  let value: unknown;
  try {
    value = JSON.parse(text ?? "");
  } catch {
    throw new Refusal(400, "bad-request");
  }
  if (typeof value !== "object" || value === null) throw new Refusal(400, "bad-request");
  return value as Record<string, unknown>;
}

/** The HTTP API without the HTTP: for the local server and for the function on AWS. */
export function createApi(options: ApiOptions): Api {
  const { store, key, site } = options;
  const now = options.now ?? Date.now;
  // Nothing below sees a record of the other mode, whatever it asks for.
  const database = inMode(options.database, options.stripe?.mode, now);
  const secrets = options.secrets ?? randomSecrets;
  const { accountPage } = options;
  const digest = (text: string): Buffer => createHash("sha256").update(text).digest();
  const isGameServer = (given: unknown): boolean =>
    !!options.serverKey && timingSafeEqual(digest(String(given)), digest(options.serverKey));
  const operators = new Set(options.operators.map((email) => email.trim().toLowerCase()));
  operators.delete("");
  const panel = accountPage?.replace(/account\.html$/, "operator.html") ?? "";
  const watch = new Watch({
    ...{ store: options.watch ?? new MemoryWatch(), mail: options.mail, now, panel },
    operators: [...operators],
  });
  const mail = watch.watched(options.mail);
  const signIn = options.signIn ?? new CodeSignIn({ database, mail, secrets, now, key, operators });
  const { replyDomain } = options;
  const ownDomains = [new URL(site).hostname, ...(replyDomain ? [replyDomain] : [])];
  const received = { files: options.received, operators: [...operators] };
  const talks = new Talks({
    ...{ database, mail, now, ownDomains, ...received },
    address: options.answerFrom ?? `info@${new URL(site).hostname}`,
    answering: !!options.answerFrom,
  });
  const mails = new CustomerMails({
    ...{ database, mail, key, now, replyDomain, ownDomains, talks, panel, ...received },
  });
  const files = options.pictures;
  const pictures = new BookingPictures({ database, files, mails, now, accountPage });
  const payments = options.stripe && new Payments(database, options.stripe, now);
  const guides = options.guides ?? loadGuides();
  const bookings = new Bookings({
    ...{ database, key, mail, mails, guides, store, payments, secrets, now, site, accountPage },
    operators: [...operators],
    autoConfirm: options.autoConfirm,
    wake: options.wake,
    ...(files ? { pictures } : {}),
  });
  const tests = new TestSessions({ database, key, secrets, now, site, wake: options.wake });
  const discounts = new Discounts(database, now);
  const feedback = new FeedbackBox({
    ...{ database, mail, secrets, now, accountPage, replyDomain },
  });
  const { serverKey, wake, answers } = options;
  const checks = new ConnectionChecks({ database, key, serverKey, now, wake, answers });
  const overview = new Now({
    ...{ database, serverKey, now, glance: options.glance },
    missed: async () => (await watch.view()).some(({ id }) => id === "server-silent"),
  });
  const fonts = options.fonts ?? loadFonts();
  const invoicing = new Invoicing({
    ...{ database, mails, fonts, now, ownDomains },
    closed: !!payments,
  });
  const reports = new Reports({ database, mail, now, panel, operators: [...operators] });
  const texts = new Texts(database, options.publishInvitation, !!payments);

  async function route(request: ApiRequest): Promise<Answer> {
    const [path = "", query] = (request.url ?? "").split("?", 2);
    const [, first, second, third, ...rest] = path.split("/");
    if (rest.length > 0) throw new Refusal(404, "not-found");
    const what = `${request.method} /${first}${second === undefined ? "" : `/${second}`}`;
    const { source } = request;

    if (third === undefined) {
      if (what === "POST /signin/code") {
        const { email: given, known } = await body(request);
        return [202, { ticket: await signIn.start(address(given), source, known) }];
      }
      if (what === "POST /signin") {
        const { email: given, code, ticket } = await body(request);
        // From a page that was opened before there were tickets: the code is not what is wrong.
        if (ticket === undefined) throw new Refusal(400, "old-page");
        if (typeof code !== "string" || typeof ticket !== "string") {
          throw new Refusal(400, "bad-request");
        }
        const email = address(given);
        const signedIn = await signIn.finish(email, code, ticket, source);
        return [200, { ...signedIn, email, operator: operators.has(email) }];
      }
      if (what === "POST /stripe") {
        // Said to anybody: the owner's script asks whether this program knows of Stripe.
        if (!payments) throw new Refusal(503, "stripe-off");
        const event = await request.body(MAX_STRIPE_BODY);
        try {
          await payments.hear(event, request.stripeSignature);
        } catch (error) {
          if (await payments.isMissed(event, error)) await watch.note("stripe-unheard");
          throw error;
        }
        return [200, { received: true }];
      }
      if (what === "GET /release") {
        const busy = await bookings.isNear(RELEASE_AHEAD_MS);
        // Set by infra/aws/build_account.sh.
        const release = process.env.RELEASE ?? "";
        // For infra/aws/setup_replies.py. `publicMail`: it empties the folder of info@; `answers`: it
        // can answer what comes there.
        const mail = { publicMail: true, answers: true };
        return [200, { busy, release, protocol: PROTOCOL_VERSION, ...mail }];
      }
      if (request.method === "GET" && first === "link" && second !== undefined) {
        if (!CODE_PATTERN.test(second)) throw new Refusal(404, "not-found");
        const found = await bookings.linked(second);
        if (!("dead" in found)) return [200, found];
        const test = found.dead === "not-found" ? await tests.linked(second) : undefined;
        if (!test) throw new Refusal(404, found.dead);
        return [200, test];
      }
      if (request.method === "GET" && first === "session" && second !== undefined) {
        // As if there were no such call, to everybody but the game server.
        if (!isGameServer(request.serverKey)) throw new Refusal(404, "not-found");
        const known = CODE_PATTERN.test(second);
        const found = known
          ? ((await bookings.session(second)) ?? (await tests.session(second)))
          : undefined;
        if (!found) throw new Refusal(404, "not-found");
        return [200, found];
      }
    }

    if (first === "session" && second !== undefined && third === "pictures") {
      // Before anything is read: only the game server may send this much.
      if (!isGameServer(request.serverKey) || !CODE_PATTERN.test(second)) {
        throw new Refusal(404, "not-found");
      }
      await bookings.heard(second);
      if (request.method === "POST") {
        await pictures.take(second, await body(request, MAX_PICTURE_BODY));
        return [204];
      }
      if (request.method === "PUT") {
        await pictures.switchSession(second, (await body(request)).on);
        return [204];
      }
    }

    if (first === "session" && second !== undefined && third === "played") {
      if (!isGameServer(request.serverKey) || !CODE_PATTERN.test(second)) {
        throw new Refusal(404, "not-found");
      }
      if (request.method === "POST") {
        await reports.played(second, await body(request));
        return [204];
      }
    }

    // Everything else is for somebody signed in, also what does not exist.
    const token = /^Bearer ([0-9a-f]{1,128})$/.exec(request.authorization ?? "")?.[1];
    const email = token === undefined ? undefined : await signIn.who(token);
    if (token === undefined || email === undefined) throw new Refusal(401, "signed-out");

    if (first === "pictures" && second !== undefined) {
      const whose = operators.has(email) ? undefined : email;
      if (request.method === "PUT" && third === undefined) {
        await pictures.switchBooking(second, (await body(request)).on, whose);
        return [204];
      }
      if (request.method === "GET" && third !== undefined) {
        return [200, await pictures.show(second, third, whose)];
      }
      if (request.method === "DELETE" && third !== undefined) {
        await pictures.delete(second, third, whose);
        return [204];
      }
      throw new Refusal(404, "not-found");
    }
    if (first === "operator") {
      if (!operators.has(email)) throw new Refusal(403, "not-operator");
      if (third !== undefined && second === "invoices") {
        if (request.method === "GET") return [200, await invoicing.pdf(third)];
      } else if (third !== undefined && second === "guides") {
        const data = isGuideId(third) ? guides[third] : undefined;
        if (request.method === "GET" && isGuideId(third) && data) {
          return [200, { name: GUIDES[third], pdf: data.toString("base64") }];
        }
      } else if (third !== undefined && second === "mails") {
        if (request.method === "GET") return [200, { mails: await mails.list(third) }];
      } else if (third !== undefined && second === "talks") {
        if (request.method === "GET") return [200, await talks.read(third)];
        if (request.method === "DELETE") {
          await talks.delete(third);
          return [204];
        }
      } else if (third !== undefined && second === "bookings") {
        if (request.method === "PUT") {
          return [200, await bookings.move(third, (await body(request)).start)];
        }
        if (request.method === "DELETE") return [200, await bookings.cancel(third)];
      } else if (third !== undefined && second === "tests") {
        if (request.method === "GET") return [200, await tests.show(third)];
        if (request.method === "DELETE") {
          await tests.end(third);
          return [204];
        }
      } else if (third === undefined) {
        if (what === "GET /operator/opening") {
          const on = await bookings.automatic();
          // What the panel says beside the switch.
          const paying = payments ? { stripe: payments.mode, ready: await payments.isReady() } : {};
          return [200, { ...(await bookings.opening()), automatic: { on, ...paying } }];
        }
        if (what === "PUT /operator/automatic") {
          await bookings.setAutomatic((await body(request)).on);
          return [204];
        }
        if (what === "PUT /operator/opening") {
          const opening = decodeOpening(await body(request));
          if (!opening) throw new Refusal(400, "bad-request");
          await bookings.setOpening(opening);
          return [204];
        }
        if (what === "GET /operator/bookings") {
          const found = await bookings.operatorBookings();
          const refunds = await bookings.refunds();
          const { receives: receiving } = mails;
          // Whatever is wrong with it, the bookings are shown.
          const alerts = await watch.view().catch(() => undefined);
          const aside = await database.atomically((tx) => tx.aside());
          const waiting = await database.atomically((tx) => talks.waiting(tx));
          const more = {
            ...{ tests: await tests.list(), refunds, alerts, talks: { waiting } },
            ...(aside ? { aside } : {}),
          };
          return [200, { bookings: found, receiving, ...more }];
        }
        if (what === "GET /operator/talks") {
          const dropped = await talks.dropped();
          const more = dropped && {
            dropped: { n: dropped.n, at: new Date(dropped.at).toISOString() },
          };
          return [200, { ...talks.state, ...more, talks: await talks.list() }];
        }
        if (what === "POST /operator/talks") {
          await talks.answer(await body(request, MAX_ANSWER_BODY));
          return [204];
        }
        if (what === "PUT /operator/talks") {
          await talks.settle((await body(request)).talk);
          return [204];
        }
        if (what === "GET /operator/now") return [200, await overview.view()];
        if (what === "POST /operator/alerts") {
          const free = await database.atomically((tx) =>
            countWithin(tx, now(), [["alert samples", ALERT_SAMPLES]]),
          );
          if (!free) throw new Refusal(429, "samples-used");
          if (!(await watch.sample())) throw new Refusal(502, "no-mail");
          return [204];
        }
        if (what === "POST /operator/refunds") {
          await bookings.markSent((await body(request)).booking);
          return [204];
        }
        if (what === "POST /operator/failed") {
          const { booking, back, given } = await body(request);
          return [200, await bookings.settleLook(booking, back, given)];
        }
        if (what === "GET /operator/stripe") {
          return [200, payments ? { stripe: await payments.view() } : {}];
        }
        if (what === "POST /operator/stripe") {
          if (!payments) throw new Refusal(409, "stripe-off");
          return [200, await payments.refresh((await body(request)).booking)];
        }
        if (what === "POST /operator/tests") return [201, await tests.make()];
        if (what === "POST /operator/confirm") {
          return [200, await bookings.confirm((await body(request)).booking)];
        }
        if (what === "POST /operator/decline") {
          return [200, await bookings.decline((await body(request)).booking)];
        }
        if (what === "POST /operator/paid") {
          const { booking, day } = await body(request);
          return [200, await bookings.markPaid(booking, day)];
        }
        if (what === "GET /operator/templates") {
          return [200, { templates: await texts.list() }];
        }
        if (what === "PUT /operator/templates") {
          const { id, subject, body: text, reset } = await body(request);
          await texts.save(id, subject, text, reset);
          return [204];
        }
        if (what === "POST /operator/preview") {
          const { id, subject, body: text } = await body(request);
          return [200, texts.preview(id, subject, text)];
        }
        if (what === "GET /operator/settings") return [200, await invoicing.settings()];
        if (what === "PUT /operator/settings") {
          await invoicing.putSettings(await body(request));
          return [204];
        }
        if (what === "GET /operator/invoices") {
          return [200, { invoices: await invoicing.list() }];
        }
        if (what === "POST /operator/invoices") {
          const { booking, billing, preview } = await body(request);
          return [200, await invoicing.issue(booking, billing, preview === true)];
        }
        if (what === "POST /operator/storno") {
          const { invoice, preview } = await body(request);
          const made = await invoicing.cancel(invoice, preview === true);
          // What it asked for may now be for Stripe to ask. The document is out, whatever becomes of that.
          if (payments && preview !== true) await bookings.settle().catch(() => undefined);
          return [200, made];
        }
        if (what === "POST /operator/resend") {
          return [200, await invoicing.resend((await body(request)).invoice)];
        }
        if (what === "GET /operator/reports") return [200, await reports.read()];
        if (what === "PUT /operator/reports") {
          await reports.putSettings(await body(request));
          return [204];
        }
        if (what === "POST /operator/corrections") {
          await reports.correct(await body(request));
          return [204];
        }
        if (what === "POST /operator/thanks") {
          return [200, await pictures.thank(await body(request))];
        }
        if (what === "GET /operator/discounts") {
          return [200, { discounts: await discounts.list() }];
        }
        if (what === "PUT /operator/discounts") {
          const { email: whose, percent, until, remove, thanks } = await body(request);
          if (remove === true) await discounts.remove(address(whose), thanks === true);
          else await discounts.put(address(whose), percent, until);
          return [204];
        }
        if (what === "GET /operator/feedback") {
          return [200, { feedback: await feedback.list(), untold: await feedback.untold() }];
        }
        if (what === "POST /operator/feedback") {
          const { id, remove, told } = await body(request);
          if (told !== undefined) await feedback.markTold(address(told));
          else if (remove === true) await feedback.remove(id);
          else throw new Refusal(400, "bad-request");
          return [204];
        }
        if (what === "POST /operator/credits") {
          const { email: whose, product, change } = await body(request);
          return [200, { credits: await bookings.grant(address(whose), product, change) }];
        }
      }
    } else if (first === "bookings" && second !== undefined && third === "money") {
      if (request.method === "POST") return [200, await bookings.exchange(email, second)];
    } else if (third === undefined) {
      const told = new URLSearchParams(query).get("credit");
      if (what === "POST /signout") {
        await signIn.end(token);
        return [204];
      }
      if (what === "GET /account") {
        const zone = new URLSearchParams(query).get("zone");
        // `known` also for who signed in before there was such a thing.
        const known = signIn.proof(email);
        const found = await bookings.account(email, zone);
        const said = await feedback.view(email);
        const more = said ? { feedback: said } : {};
        return [200, { ...found, ...more, operator: operators.has(email), known }];
      }
      if (what === "DELETE /account") {
        await bookings.checkDelete(email, told);
        await pictures.deleteAll(email, () => bookings.delete(email));
        await talks.forget(email);
        await signIn.forget(email);
        return [204];
      }
      if (what === "POST /feedback") {
        await feedback.send(email, await body(request));
        return [204];
      }
      if (what === "POST /gift") {
        return [200, await feedback.give(email, address((await body(request)).email))];
      }
      if (what === "GET /check") return [200, await checks.state(email)];
      if (what === "POST /check") return [201, await checks.start(email)];
      if (request.method === "GET" && first === "check" && second !== undefined) {
        return [200, await checks.up(second)];
      }
      if (what === "POST /payments") {
        return [200, await bookings.pay(email, (await body(request)).booking)];
      }
      if (what === "GET /starts") {
        const asked = new URLSearchParams(query);
        const starts = await bookings.starts(
          asked.get("kind"),
          asked.get("from"),
          asked.get("to"),
          asked.get("booking"),
          email,
          asked.get("host"),
        );
        return [200, { starts }];
      }
      if (what === "POST /bookings") {
        const { kind, start, size, host, billing, prices, freeHours } = await body(request);
        const made = bookings.book(email, kind, start, size, host, billing, prices, freeHours);
        return [201, await made];
      }
      if (first === "bookings" && second !== undefined) {
        if (request.method === "PUT") {
          return [200, await bookings.move(second, (await body(request)).start, email)];
        }
        if (request.method === "DELETE") return [200, await bookings.cancel(second, email, told)];
      }
    }
    throw new Refusal(404, "not-found");
  }

  /** Written down for the timer, which tells the operators. */
  async function noteFailure(error: unknown): Promise<void> {
    const reason = error instanceof Refusal ? error.reason : undefined;
    if (reason === undefined || reason === "busy") await watch.note("service-failing");
    if (reason === "store-full") await watch.note("store-full");
  }

  return {
    bookings,
    checks,
    mails,
    reports,
    payments,
    watch,
    answer: (request) =>
      route(request).catch(async (error: unknown): Promise<Answer> => {
        await noteFailure(error);
        if (error instanceof Refusal) return [error.status, { error: error.reason }];
        // Without the error: it may hold an address. Its kind alone says what broke.
        console.error(`account: a request failed (${error instanceof Error ? error.name : "?"})`);
        return [500, { error: "failed" }];
      }),
  };
}
