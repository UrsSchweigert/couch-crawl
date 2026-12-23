/**
 * Sign-in by a one-time code sent to an email address. On AWS, Cognito takes this place.
 *
 * Asking for a code looks at no account, so it tells nobody whether one exists. Only keyed hashes
 * of codes, and of addresses and sources that never signed in, are kept.
 */
import { noCredits } from "@couch-crawl/protocol";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Database } from "./database";
import {
  CODES_IN_ALL,
  CODES_PER_ADDRESS,
  CODES_PER_SOURCE,
  CODE_ATTEMPTS,
  CODE_MS,
  TOKEN_MS,
  TRIES_PER_SOURCE,
} from "./limits";
import { toMail, type MailSender } from "./mail";
import { countWithin } from "./rate";
import { Refusal } from "./refusal";
import type { Secrets } from "./secrets";
import { render } from "./templates";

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

  async start(email: string, from: string): Promise<void> {
    const source = placeOf(from);
    const code = this.options.secrets.signInCode();
    const allowed = await this.options.database.atomically((tx) => {
      const now = this.options.now();
      tx.prune(now);
      const ok = countWithin(tx, now, [
        [this.hash("codes", email), CODES_PER_ADDRESS],
        [this.hash("source", source), CODES_PER_SOURCE],
        ["codes in all", CODES_IN_ALL],
      ]);
      if (ok) {
        const hash = this.hash("code", email, code);
        tx.putChallenge(this.hash("address", email), { hash, tries: 0, expires: now + CODE_MS });
      }
      return ok && { templates: tx.templates() };
    });
    if (!allowed) throw new Refusal(429, "too-many");
    try {
      const words = render(allowed.templates, "signin", { code });
      await this.options.mail.send(email, toMail(words));
    } catch {
      // Not the error: it may repeat the address.
      console.error("account: a sign-in mail could not be sent");
      throw new Refusal(503, "no-mail");
    }
  }

  async finish(email: string, code: string, from: string): Promise<string> {
    const source = placeOf(from);
    const token = this.options.secrets.token();
    const outcome = await this.options.database.atomically((tx) => {
      const now = this.options.now();
      tx.prune(now);
      const key = this.hash("address", email);
      const challenge = tx.challenge(key);
      // Compared even without a challenge, so that both take as long.
      const given = Buffer.from(this.hash("code", email, code), "hex");
      const kept = Buffer.from(challenge?.hash ?? this.hash("none"), "hex");
      const right = timingSafeEqual(given, kept);
      // Nothing is written where there is nothing to guess: nobody can fill the store with that.
      // Codes are bounded in a day, and so are these counters.
      if (!challenge) return "wrong";
      if (!countWithin(tx, now, [[this.hash("tries", source), TRIES_PER_SOURCE]]))
        return "too-many";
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

/**
 * What counts as one place: an address, and for IPv6 its /64, which one user has all of.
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
  return `${groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":")}::/64`;
}

/** A token is long and random, so a plain hash is enough. */
const tokenHash = (token: string): string => createHash("sha256").update(token).digest("hex");
