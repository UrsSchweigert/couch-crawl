/**
 * Sign-in by a one-time code sent to an email address. On AWS, Cognito takes this place.
 *
 * Asking for a code looks at no account, so it tells nobody whether one exists. Only keyed hashes
 * of codes, and of addresses and sources that never signed in, are kept.
 */
import { noCredits } from "@couch-crawl/protocol";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Database, Tx } from "./database";
import {
  CODES_IN_ALL,
  CODES_PER_ADDRESS,
  CODES_PER_SOURCE,
  CODE_ATTEMPTS,
  CODE_MS,
  DAY,
  TOKEN_MS,
  TRIES_PER_SOURCE,
  type Rule,
} from "./limits";
import { signInMail, type MailSender } from "./mail";
import { Refusal } from "./refusal";
import type { Secrets } from "./secrets";

export interface SignIn {
  /** Sends a code. `source` says where the request came from, for the rate limit. */
  start(email: string, source: string): Promise<void>;
  /** A token for the right code. */
  finish(email: string, code: string, source: string): Promise<string>;
  /** The address a token belongs to. */
  who(token: string): Promise<string | undefined>;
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
}

export class CodeSignIn implements SignIn {
  constructor(private readonly options: CodeSignInOptions) {}

  private hash(...parts: string[]): string {
    return createHmac("sha256", this.options.key).update(parts.join("\n")).digest("hex");
  }

  /** Counts one for every key, or none and refuses if one of them is full. */
  private count(tx: Tx, limits: [string, Rule[]][]): boolean {
    const now = this.options.now();
    const counted = limits.map(([key, rules]) => {
      const times = (tx.counter(key)?.times ?? []).filter((time) => now - time < DAY);
      const full = rules.some(({ ms, max }) => times.filter((t) => now - t < ms).length >= max);
      return { key, times, full };
    });
    if (counted.some(({ full }) => full)) return false;
    for (const { key, times } of counted) {
      tx.putCounter(key, { times: [...times, now], expires: now + DAY });
    }
    return true;
  }

  async start(email: string, source: string): Promise<void> {
    const code = this.options.secrets.signInCode();
    const allowed = await this.options.database.atomically((tx) => {
      const now = this.options.now();
      tx.prune(now);
      const ok = this.count(tx, [
        [this.hash("codes", email), CODES_PER_ADDRESS],
        [this.hash("source", source), CODES_PER_SOURCE],
        ["codes in all", CODES_IN_ALL],
      ]);
      if (ok) {
        const hash = this.hash("code", email, code);
        tx.putChallenge(this.hash("address", email), { hash, tries: 0, expires: now + CODE_MS });
      }
      return ok;
    });
    if (!allowed) throw new Refusal(429, "too-many");
    try {
      await this.options.mail.send(email, signInMail(code));
    } catch {
      // Not the error: it may repeat the address.
      console.error("account: a sign-in mail could not be sent");
      throw new Refusal(503, "no-mail");
    }
  }

  async finish(email: string, code: string, source: string): Promise<string> {
    const token = this.options.secrets.token();
    const outcome = await this.options.database.atomically((tx) => {
      const now = this.options.now();
      tx.prune(now);
      if (!this.count(tx, [[this.hash("tries", source), TRIES_PER_SOURCE]])) return "too-many";
      const key = this.hash("address", email);
      const challenge = tx.challenge(key);
      // Compared even without a challenge, so that both take as long.
      const given = Buffer.from(this.hash("code", email, code), "hex");
      const kept = Buffer.from(challenge?.hash ?? this.hash("none"), "hex");
      const right = timingSafeEqual(given, kept);
      if (!challenge) return "wrong";
      if (!right) {
        const tries = challenge.tries + 1;
        if (tries >= CODE_ATTEMPTS) tx.deleteChallenge(key);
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
    return token;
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
      tx.deleteChallenge(this.hash("address", email));
      tx.deleteCounter(this.hash("codes", email));
    });
  }
}

/** A token is long and random, so a plain hash is enough. */
const tokenHash = (token: string): string => createHash("sha256").update(token).digest("hex");
