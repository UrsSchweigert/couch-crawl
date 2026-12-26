/**
 * Sign-in by a one-time code sent to an email address. On AWS, Cognito takes this place.
 *
 * Asking for a code looks at no account, so it tells nobody whether one exists. Only keyed hashes
 * of codes, and of addresses and sources that never signed in, are kept.
 *
 * Anybody can ask for codes for any address, so that must not stand in the way of its owner:
 * - A code belongs to the page that asked, by a ticket. Others neither replace it nor use up its
 *   tries, and nobody can try codes that somebody else has asked for.
 * - A browser that has signed in before says so with a proof, and has limits of its own.
 * - The mail that reaches the limit of an address brings a long code that works on any page.
 */
import { noCredits } from "@couch-crawl/protocol";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Challenge, Database, Tx } from "./database";
import {
  CODES_IN_ALL,
  CODES_PER_ADDRESS,
  CODES_PER_ADDRESS_AND_SOURCE,
  CODES_PER_SOURCE,
  CODES_PER_SOURCE_WHEN_SCARCE,
  CODE_ATTEMPTS,
  CODE_MS,
  KNOWN_CODES_IN_ALL,
  KNOWN_CODES_PER_ADDRESS,
  KNOWN_CODES_PER_SOURCE,
  KNOWN_MS,
  LONG_CODE_LENGTH,
  LONG_CODE_MS,
  MAX_KNOWN,
  OPERATOR_CODES_IN_ALL,
  SCARCE,
  TOKEN_MS,
  TRIES_PER_SOURCE,
  type Rule,
} from "./limits";
import { toMail, type MailSender } from "./mail";
import { countWithin, isFull } from "./rate";
import { Refusal } from "./refusal";
import type { Secrets } from "./secrets";
import { render } from "./templates";

export interface SignedIn {
  token: string;
  /** What makes this browser a known one for the address. */
  known: string;
}

export interface SignIn {
  /**
   * Sends a code and gives the ticket it belongs to. `source` says where the request came from, for
   * the rate limits, and `known` what the browser has kept from earlier sign-ins.
   */
  start(email: string, source: string, known?: unknown): Promise<string>;
  /** For the right code with its ticket, or for a long code. */
  finish(email: string, code: string, ticket: string, source: string): Promise<SignedIn>;
  /** The address a token belongs to. */
  who(token: string): Promise<string | undefined>;
  /** For a browser that is signed in with the address. */
  proof(email: string): string;
  end(token: string): Promise<void>;
  forget(email: string): Promise<void>;
}

export interface CodeSignInOptions {
  database: Database;
  mail: MailSender;
  secrets: Secrets;
  now: () => number;
  /** Key of the hashes: without it a six-digit code cannot be tried out against its hash. */
  key: string;
  /** They have a part of the day's codes of their own. */
  operators?: ReadonlySet<string>;
}

export class CodeSignIn implements SignIn {
  constructor(private readonly options: CodeSignInOptions) {}

  private hash(...parts: string[]): string {
    return createHmac("sha256", this.options.key).update(parts.join("\n")).digest("hex");
  }

  /** `<which address>.<until when>.<signature>`; the first part says nothing to anybody else. */
  proof(email: string): string {
    const until = (this.options.now() + KNOWN_MS).toString(36);
    return `${this.hash("known address", email).slice(0, 16)}.${until}.${this.hash("known", email, until)}`;
  }

  private isKnown(email: string, proofs: unknown): boolean {
    if (!Array.isArray(proofs)) return false;
    return proofs.slice(0, MAX_KNOWN).some((proof: unknown) => {
      if (typeof proof !== "string") return false;
      const [, until, signature] =
        /^[0-9a-f]{16}\.([0-9a-z]{1,12})\.([0-9a-f]{64})$/.exec(proof) ?? [];
      if (until === undefined || signature === undefined) return false;
      return (
        same(signature, this.hash("known", email, until)) &&
        Number.parseInt(until, 36) > this.options.now()
      );
    });
  }

  /**
   * Which part of the day's codes one is taken from: the first that has any left. There is always
   * one for the operators' own addresses, whoever has used up the rest.
   */
  private pool(tx: Tx, now: number, email: string, known: boolean): [string, Rule[]] {
    const all: [string, Rule[]] = ["codes in all", CODES_IN_ALL];
    const forKnown: [string, Rule[]] = ["known codes in all", KNOWN_CODES_IN_ALL];
    const forOperators: [string, Rule[]] = ["operator codes in all", OPERATOR_CODES_IN_ALL];
    const operator = this.options.operators?.has(email) ?? false;
    const pools = known
      ? [...(operator ? [forOperators] : []), forKnown, all]
      : [all, ...(operator ? [forOperators] : [])];
    return pools.find(([key, rules]) => !isFull(tx, now, key, rules)) ?? all;
  }

  /** What else is counted for a code. */
  private limits(
    tx: Tx,
    now: number,
    email: string,
    source: string,
    known: boolean,
  ): [string, Rule[]][] {
    if (known) {
      return [
        [this.hash("known codes", email), KNOWN_CODES_PER_ADDRESS],
        [this.hash("known source", source), KNOWN_CODES_PER_SOURCE],
      ];
    }
    const scarce = isFull(tx, now, "codes in all", SCARCE);
    return [
      [this.hash("codes", email), CODES_PER_ADDRESS],
      [this.hash("codes from", email, source), CODES_PER_ADDRESS_AND_SOURCE],
      [
        this.hash("source", source),
        scarce ? [...CODES_PER_SOURCE, ...CODES_PER_SOURCE_WHEN_SCARCE] : CODES_PER_SOURCE,
      ],
    ];
  }

  async start(email: string, from: string, proofs?: unknown): Promise<string> {
    const source = placeOf(from);
    const { secrets } = this.options;
    const [code, long, ticket] = [secrets.signInCode(), secrets.longCode(), secrets.token()];
    const known = this.isKnown(email, proofs);
    const outcome = await this.options.database.atomically((tx) => {
      const now = this.options.now();
      tx.prune(now);
      const usedUp = (): boolean =>
        !known && isFull(tx, now, this.hash("codes", email), CODES_PER_ADDRESS);
      const limits = [
        ...this.limits(tx, now, email, source, known),
        this.pool(tx, now, email, known),
      ];
      if (!countWithin(tx, now, limits)) return usedUp() ? "codes-used" : "too-many";
      // The next one would be refused: this mail has to do until then.
      const last = usedUp();
      tx.putChallenge(tokenHash(ticket), {
        address: this.hash("address", email),
        hash: this.hash("code", email, code),
        tries: 0,
        codeExpires: now + CODE_MS,
        ...(last ? { long: this.hash("long code", email, long) } : {}),
        expires: now + (last ? LONG_CODE_MS : CODE_MS),
      });
      return { templates: tx.templates(), last };
    });
    if (typeof outcome === "string") throw new Refusal(429, outcome);
    const { templates, last } = outcome;
    try {
      const words = last
        ? render(templates, "signin_last", { code, long_code: long.match(/.{4}/g)!.join("-") })
        : render(templates, "signin", { code });
      await this.options.mail.send(email, toMail(words));
    } catch {
      // Not the error: it may repeat the address.
      console.error("account: a sign-in mail could not be sent");
      await this.takeBack(email, ticket, known);
      throw new Refusal(503, "no-mail");
    }
    return ticket;
  }

  /**
   * No mail, so no code: the next request may be the one that brings the long code. It still counts
   * for the place and the day, so that nobody can try without end.
   */
  private takeBack(email: string, ticket: string, known: boolean): Promise<void> {
    return this.options.database.atomically((tx) => {
      tx.deleteChallenge(tokenHash(ticket));
      const key = this.hash(known ? "known codes" : "codes", email);
      const counter = tx.counter(key);
      if (counter) tx.putCounter(key, { ...counter, times: counter.times.slice(0, -1) });
    });
  }

  async finish(email: string, given: string, ticket: string, from: string): Promise<SignedIn> {
    const source = placeOf(from);
    const token = this.options.secrets.token();
    const code = given.replace(/[\s-]/g, "").toUpperCase();
    const isLong = code.length === LONG_CODE_LENGTH;
    const outcome = await this.options.database.atomically((tx) => {
      const now = this.options.now();
      tx.prune(now);
      const sent = tx.challengesOf(this.hash("address", email));
      const [key, challenge] = this.asked(sent, email, code, isLong, ticket, now) ?? [];
      // Compared even without a challenge, so that both take as long.
      const right = same(
        this.hash(isLong ? "long code" : "code", email, code),
        (isLong ? challenge?.long : challenge?.hash) ?? this.hash("none"),
      );
      // Nothing is written where there is nothing to guess: nobody can fill the store with that.
      // Codes are bounded in a day, and so are these counters.
      if (key === undefined || !challenge) return "wrong";
      if (!countWithin(tx, now, [[this.hash("tries", source), TRIES_PER_SOURCE]]))
        return "too-many";
      if (!right) {
        const tries = challenge.tries + 1;
        // Its long code stays: it is not what was being guessed.
        if (tries >= CODE_ATTEMPTS && !challenge.long) tx.deleteChallenge(key);
        else tx.putChallenge(key, { ...challenge, tries });
        return "wrong";
      }
      tx.deleteChallenge(key);
      if (!tx.account(email)) tx.putAccount({ email, credits: noCredits(), created: now });
      tx.putToken(tokenHash(token), { email, expires: now + TOKEN_MS });
      return "right";
    });
    if (outcome === "too-many") throw new Refusal(429, "too-many");
    if (outcome === "wrong") throw new Refusal(401, "wrong-code");
    return { token, known: this.proof(email) };
  }

  /**
   * Which of the codes sent to the address is meant: the one that has this long code, or the one of
   * the page's ticket while its short code still works.
   */
  private asked(
    sent: [string, Challenge][],
    email: string,
    code: string,
    isLong: boolean,
    ticket: string,
    now: number,
  ): [string, Challenge] | undefined {
    if (isLong) {
      const hash = this.hash("long code", email, code);
      return sent.find(([, { long }]) => long !== undefined && same(long, hash));
    }
    const key = tokenHash(ticket);
    return sent.find(
      ([own, { tries, codeExpires }]) => own === key && tries < CODE_ATTEMPTS && codeExpires > now,
    );
  }

  who(token: string): Promise<string | undefined> {
    return this.options.database.atomically((tx) => {
      const kept = tx.token(tokenHash(token));
      return kept && kept.expires > this.options.now() ? kept.email : undefined;
    });
  }

  end(token: string): Promise<void> {
    return this.options.database.atomically((tx) => tx.deleteToken(tokenHash(token)));
  }

  forget(email: string): Promise<void> {
    return this.options.database.atomically((tx) => {
      tx.deleteTokensOf(email);
      for (const [key] of tx.challengesOf(this.hash("address", email))) tx.deleteChallenge(key);
      tx.deleteCounter(this.hash("codes", email));
      tx.deleteCounter(this.hash("known codes", email));
    });
  }
}

/** Two hashes of the same length. */
const same = (a: string, b: string): boolean =>
  timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));

/**
 * What counts as one place: an address, and for IPv6 its /56, which is what one line has at
 * most providers.
 */
export function placeOf(address: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return mapped;
  if (!address.includes(":")) return address;
  const [head = "", tail] = address.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : Math.max(8 - left.length - right.length, 0);
  const groups = [...left, ...Array<string>(zeros).fill("0"), ...right];
  const [a, b, c, d] = groups.map((group) => Number.parseInt(group, 16));
  return `${[a, b, c, d! & 0xff00].map((group) => group!.toString(16)).join(":")}::/56`;
}

/** A token is long and random, so a plain hash is enough. */
const tokenHash = (token: string): string => createHash("sha256").update(token).digest("hex");
