/** Numbers of accounts and booking (`docs/specs/accounts-booking.md`). Times in milliseconds. */
import { EARLY_MINUTES } from "@couch-crawl/protocol";

const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Sign-in codes: digits, how long one works and how often it may be tried. */
export const CODE_DIGITS = 6;
export const CODE_MS = 10 * MINUTE;
export const CODE_ATTEMPTS = 5;

/** At most `max` within the last `ms`. */
export interface Rule {
  ms: number;
  max: number;
}
/**
 * Every code is a mail that costs money and reputation: 200 a day, in three parts so that nobody
 * can use up those of the others: for anybody, for browsers that have signed in before, and for the
 * operators' addresses.
 */
export const CODES_IN_ALL: Rule[] = [{ ms: DAY, max: 130 }];
export const KNOWN_CODES_IN_ALL: Rule[] = [{ ms: DAY, max: 50 }];
export const OPERATOR_CODES_IN_ALL: Rule[] = [{ ms: DAY, max: 20 }];

/** From browsers that have not signed in with the address before, all of them together. */
export const CODES_PER_ADDRESS: Rule[] = [
  { ms: HOUR, max: 5 },
  { ms: DAY, max: 10 },
];
/** Of these, from one place: less, so that one place cannot use up an address. */
export const CODES_PER_ADDRESS_AND_SOURCE: Rule[] = [
  { ms: MINUTE, max: 1 },
  { ms: HOUR, max: 3 },
  { ms: DAY, max: 5 },
];
/** From one place for all addresses. */
export const CODES_PER_SOURCE: Rule[] = [
  { ms: HOUR, max: 10 },
  { ms: DAY, max: 15 },
];
/** The same once half of the day's codes are gone: what is left is for many places. */
export const CODES_PER_SOURCE_WHEN_SCARCE: Rule[] = [{ ms: DAY, max: 3 }];
export const SCARCE: Rule[] = [{ ms: DAY, max: 65 }];

/** From browsers that have signed in with the address before. */
export const KNOWN_CODES_PER_ADDRESS: Rule[] = [
  { ms: MINUTE, max: 1 },
  { ms: HOUR, max: 5 },
  { ms: DAY, max: 10 },
];
export const KNOWN_CODES_PER_SOURCE: Rule[] = [{ ms: DAY, max: 15 }];
/** How long a browser counts as known after a sign-in, and how many addresses one may name. */
export const KNOWN_MS = 180 * DAY;
export const MAX_KNOWN = 5;

/**
 * The mail that uses up an address's codes also has a long one, which works on any page: whoever
 * reads the mails is not locked out by somebody else's asking. It outlives the limit.
 */
export const LONG_CODE_LENGTH = 16;
export const LONG_CODE_MS = DAY;

export const TRIES_PER_SOURCE: Rule[] = [
  { ms: HOUR, max: 30 },
  { ms: DAY, max: 100 },
];

/** How long somebody stays signed in. */
export const TOKEN_MS = 30 * DAY;

/** A session can be joined so long before its start. Whatever is about money counts from the start. */
export const EARLY_MS = EARLY_MINUTES * MINUTE;

/** Starts are on this grid. */
export const START_STEP_MS = 15 * MINUTE;
/** How long before its start a session can be booked at the latest, and at the earliest. */
export const NOTICE_MS = 15 * MINUTE;
export const AHEAD_MS = 90 * DAY;
/** Free starts are listed for this long at most in one request. */
export const LIST_MS = 31 * DAY;

/**
 * A session that was confirmed automatically has to be paid within so long, and so long before its
 * start (the owner's word of 2026-12-27). Where that leaves less than `MIN_PAY_MS`, the start is the
 * limit. A little later than that its invoice is ended at Stripe, so that a payment that was begun in
 * the last minute still counts; it is released once Stripe says that nothing was paid.
 */
export const PAY_WITHIN_MS = 5 * DAY;
export const PAY_BEFORE_START_MS = DAY;
export const MIN_PAY_MS = HOUR;
export const PAY_GRACE_MS = 10 * MINUTE;

/**
 * What may be confirmed automatically within a day; the rest waits for the operator. Every trial starts
 * the paid game server with nobody deciding, and every invoice stays on record for good.
 */
export const AUTOMATIC_TRIALS_IN_ALL: Rule[] = [{ ms: DAY, max: 3 }];
export const AUTOMATIC_TRIALS_PER_ACCOUNT: Rule[] = [{ ms: DAY, max: 1 }];
export const AUTOMATIC_INVOICES_PER_ACCOUNT: Rule[] = [{ ms: DAY, max: 3 }];

/**
 * Upcoming sessions that a discount of 100% pays for, of one account: from so many confirmed ones on
 * the next waits for the operator. No invoice limits them, and they could fill the calendar.
 */
export const AUTOMATIC_FREE_AHEAD = 2;

/**
 * From so many sessions of one account on that were confirmed automatically and ended unpaid within
 * this time, withdrawn or lapsed, its next one waits for the operator: each held its time for nothing.
 */
export const MAX_UNPAID = 2;
export const UNPAID_MS = 30 * DAY;

/** Requests that are not yet confirmed and paid, of one account at a time. */
export const MAX_OPEN_REQUESTS = 3;
/** Requests and new times: each mails the operator. */
export const REQUESTS_PER_ACCOUNT: Rule[] = [{ ms: DAY, max: 10 }];
export const REQUESTS_IN_ALL: Rule[] = [{ ms: DAY, max: 100 }];

/**
 * Mails with team leads (`mails.ts`). They are kept this long after they were sent or received, and
 * fewer if there are many: the store has room for a few hundred KB, and bookings come first.
 */
export const MAIL_DAYS = 90;
export const MAX_KEPT_MAILS = 600;
export const MAX_KEPT_MAIL_TEXT = 400_000;
export const MAX_MAILS_PER_BOOKING = 40;
/** Of a received mail: what is read of it, and how much of its text is kept. */
export const MAX_RAW_MAIL = 6 * 1024 * 1024;
export const MAX_MAIL_TEXT = 20_000;
/**
 * Received in a day: from one account; from all accounts that have no confirmed booking, together;
 * from anybody else, and from them at the public address. Beyond that a mail is held back. One
 * cannot use up what another has.
 */
export const MAILS_PER_ACCOUNT: Rule[] = [{ ms: DAY, max: 30 }];
export const MAILS_UNCONFIRMED: Rule[] = [{ ms: DAY, max: 60 }];
export const MAILS_FROM_STRANGERS: Rule[] = [{ ms: DAY, max: 20 }];
export const MAILS_TO_PUBLIC: Rule[] = [{ ms: DAY, max: 40 }];
/** How often the operator is told that mails are held back. */
export const HELD_NOTICES: Rule[] = [{ ms: DAY, max: 1 }];

/**
 * Conversations at the public address (`talks.ts`). A conversation goes `MAIL_DAYS` after its last
 * mail, and sooner if strangers write more than there is room for. All their mails together are fewer
 * than the mail store lists at once.
 */
export const MAX_TALKS = 300;
export const MAX_TALK_MAILS = 900;
export const MAX_MAILS_PER_TALK = 40;
/** A text that is this old and still needed is written anew: the mail store deletes after `MAIL_DAYS`. */
export const TALK_RENEW_DAYS = 60;
/** A mail server gives up within days; a report about an older answer is about something else. */
export const RETURNED_MS = 7 * DAY;
/** An answer from there, and how much of what it answers is quoted below it, in characters. */
export const MAX_ANSWER_TEXT = 10_000;
export const MAX_QUOTE = 5000;
export const MAX_ANSWER_BODY = 64 * 1024;
export const ANSWERS_IN_ALL: Rule[] = [{ ms: DAY, max: 100 }];

/** Steps kept in the history of a booking: the request and the newest others. */
export const MAX_HISTORY = 30;

/**
 * Test sessions (`testSessions.ts`): each as long as a booked one, at most so many at once and in a
 * day. The timer starts the game server for one only this long after it was made.
 */
export const TEST_SESSION_MS = 4 * HOUR;
export const MAX_TEST_SESSIONS = 3;
export const TEST_SESSIONS_IN_ALL: Rule[] = [{ ms: DAY, max: 20 }];
export const TEST_WAKE_MS = 15 * MINUTE;

/**
 * Connection tests (`checks.ts`), of one account and of all together. Each may start the game server,
 * which then is up for less than half an hour (the owner's word of 2026-12-26, `ops/SPEND.md`).
 */
export const CHECKS_PER_ACCOUNT: Rule[] = [{ ms: DAY, max: 3 }];
export const CHECKS_IN_ALL: Rule[] = [{ ms: DAY, max: 6 }];
/** For so long after a test the timer tells the game server that it is up for nothing else. */
export const CHECK_WATCH_MS = 40 * MINUTE;
/** Unless a booked session starts within this time: its server is woken `WAKE_MS` before. */
export const CHECK_CLEAR_MS = 45 * MINUTE + EARLY_MS;

/** Samples of the mails about trouble that the operator can ask for. */
export const ALERT_SAMPLES: Rule[] = [{ ms: DAY, max: 10 }];

/** Months of totals for the reports: ten years, about 1 KB each before packing. */
export const MAX_REPORT_MONTHS = 120;

/**
 * Corrections of the money received. They are never dropped for want of room: one more is refused.
 */
export const MAX_CORRECTIONS = 500;

/** Runs of the game server that are kept of one session, and how long after its end one is taken. */
export const MAX_PLAYED_PARTS = 4;
export const PLAYED_LATE_MS = DAY;
/** Sessions that the operator's report lists one by one. */
export const MAX_LISTED_SESSIONS = 200;

/** Failures of the game that are kept one by one, and how long totals by version are. */
export const MAX_KEPT_FAILURES = 100;
export const VERSION_DAYS = 365;

export const MAX_CREDITS = 100;
/** Addresses with a discount, and how long one is kept after its last day. */
export const MAX_DISCOUNTS = 500;
export const DISCOUNT_KEPT_DAYS = 30;

/**
 * What team leads write after a session (`feedback.ts`), in characters all together: the store has
 * room for a few hundred KB. Each text goes after so many days, or with the account.
 */
export const MAX_FEEDBACK_TEXT = 200_000;
export const MAX_FEEDBACK_PER_ACCOUNT = 5;
export const FEEDBACK_DAYS = 730;
export const FEEDBACK_IN_ALL: Rule[] = [{ ms: DAY, max: 50 }];
/** The thank-you for a testimonial, once for each account (the owner's word of 2026-12-28). */
export const GIFT_PERCENT = 20;
export const GIFT_MONTHS = 6;

export const MAX_CAPACITY = 20;
export const MAX_WINDOWS = 50;
export const MAX_CLOSED_DATES = 366;
export const MAX_BODY_BYTES = 16 * 1024;
/** A webhook of Stripe's carries a whole invoice. */
export const MAX_STRIPE_BODY = 256 * 1024;

/**
 * A release waits if a session starts within so long (infra/aws/release.mjs): enough to put it live,
 * to notice that something is wrong with it and to go back.
 */
export const RELEASE_AHEAD_MS = 2 * HOUR;

/**
 * Before the start of a session. The timer comes every 5 minutes: the game server has at least 10 to
 * start before the first can join.
 */
export const WAKE_MS = EARLY_MS + 15 * MINUTE;
/** From then on it has to answer; it was woken at the look before this one. */
export const ANSWER_MS = EARLY_MS + 10 * MINUTE;
