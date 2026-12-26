/**
 * Keeps a release away from running sessions, and says whether what is live fits together (#130).
 * For the "Deploy to AWS" workflow; it needs no AWS login.
 *
 *   node infra/aws/release.mjs wait              waits until nobody plays and no session is due soon
 *   node infra/aws/release.mjs now               the same without waiting: refuses if there is one
 *   node infra/aws/release.mjs fits <commit>     after the deploy: pages, account service and server
 *
 * It asks the account service (ACCOUNT_URL, `GET /release`) whether a booked or test session is
 * running or due, and the game server (`GET /health`) whether somebody is there. Both say yes or no,
 * and so does this: the logs of the workflow are public. Without an answer nothing is deployed.
 */
/* global AbortSignal, fetch */
import console from "node:console";
import process from "node:process";
import { setTimeout } from "node:timers";
import { pathToFileURL } from "node:url";

const SITE = "https://couchcrawl.derschweigert.de";
const GAME = "https://game.couchcrawl.derschweigert.de";
const MINUTE = 60_000;
/** A session and the two hours before it are over by then, and a job of GitHub's ends after 6 hours. */
const WAIT_MS = 285 * MINUTE;
const ASK_AGAIN_MS = 2 * MINUTE;
/** So long there may be no answer, or no fitting one. The server needs up to 3 minutes to start again. */
const PATIENCE_MS = 6 * MINUTE;
const LOOK_AGAIN_MS = 20_000;

/**
 * @typedef {{ status: number, body: Record<string, unknown> }} Answer
 * @typedef {{ account?: string | undefined, ask: (url: string) => Promise<Answer | undefined>,
 *   sleep: (ms: number) => Promise<unknown>, now: () => number, say: (line: string) => void }} Options
 *   `ask` gives undefined if nobody answers.
 */

/** @param {string} account */
const accountCall = (account) => `${account.replace(/\/+$/, "")}/release`;

/**
 * Whether a release would disturb somebody now. "old": nobody plays, but the account service is
 * from before it could be asked what is due, or there is none.
 * @param {Pick<Options, "account" | "ask">} options
 * @returns {Promise<"free" | "old" | "busy" | "unknown">}
 */
export async function look({ account, ask }) {
  const [service, server] = await Promise.all([
    account ? ask(accountCall(account)) : undefined,
    ask(`${GAME}/health`),
  ]);
  // A server that does not answer is off, or broken: nobody plays on it.
  const { players, empty } = (server?.status === 200 && server.body) || {};
  if ((typeof players === "number" && players > 0) || empty === false) return "busy";
  if (!account) return "old";
  if (service?.status === 200 && typeof service.body.busy === "boolean") {
    return service.body.busy ? "busy" : "free";
  }
  // What it says to any call that it does not know.
  if (service?.status === 401 || service?.status === 404) return "old";
  return "unknown";
}

/**
 * Resolves once nobody would be disturbed, and rejects with the reason otherwise.
 * @param {Options & { patient: boolean }} options
 */
export async function waitUntilFree({ patient, sleep, now, say, ...asking }) {
  const begun = now();
  /** @type {number | undefined} */
  let unknownSince;
  let told = false;
  for (;;) {
    const found = await look(asking);
    if (found === "free") return say("Nobody plays, and no session is due within two hours.");
    if (found === "old") {
      return say(
        "::warning::Nobody plays now. Whether a session is due was not asked: there is no ACCOUNT_URL, or the account service that is live does not know the question yet.",
      );
    }
    if (found === "unknown") {
      unknownSince ??= now();
      if (now() - unknownSince >= PATIENCE_MS) {
        throw new Error("The account service does not say whether a session is running or due.");
      }
      await sleep(LOOK_AGAIN_MS);
      continue;
    }
    unknownSince = undefined;
    if (!patient || now() - begun >= WAIT_MS) {
      throw new Error("A session is running or due within two hours.");
    }
    if (!told) say("A session is running or due within two hours. Waiting until it is over.");
    told = true;
    await sleep(ASK_AGAIN_MS);
  }
}

/**
 * Resolves once pages, account service and game server fit together, and rejects with what does not.
 * @param {string} commit the release that has just been deployed
 * @param {Options} options
 */
export async function waitUntilFits(commit, { account, ask, sleep, now, say }) {
  const begun = now();
  let silent = 0;
  for (;;) {
    const [pages, service, server] = await Promise.all([
      ask(`${SITE}/release.json`),
      account ? ask(accountCall(account)) : undefined,
      ask(`${GAME}/health`),
    ]);
    const wrong = [];
    if (pages?.body.release !== commit) wrong.push("The pages are not those of this release.");
    if (account && service?.body.release !== commit) {
      wrong.push("The account service is not that of this release.");
    }
    const late = now() - begun >= PATIENCE_MS;
    const { release, protocol } = (server?.status === 200 && server.body) || {};
    silent = server?.status === 200 ? 0 : silent + 1;
    /** What there is to say of the server; undefined: it may still change. */
    let word;
    // Not after one look: it may just be starting again.
    if (silent >= 2) word = "The game server is off and takes the program at its next start.";
    else if (release === commit) word = "The game server runs this release.";
    else if (silent === 0 && protocol === undefined) {
      word =
        "::warning::The game server runs a program from before it could be asked. It takes this one at its next start; until then a page may be refused as outdated.";
    } else if (late && silent === 0 && protocol === pages?.body.protocol) {
      word =
        "::warning::The game server still runs another release, which speaks the same protocol. It takes this one once nobody is there.";
    } else if (late && silent === 0) {
      wrong.push(
        "The game server still runs a release that these pages cannot talk to. It takes this one once nobody is there; until then whoever reloads is refused.",
      );
    }
    if (wrong.length === 0 && word) {
      say("Pages and account service are those of this release.");
      return say(word);
    }
    if (late && wrong.length > 0) throw new Error(wrong.join(" "));
    await sleep(LOOK_AGAIN_MS);
  }
}

/** @param {string} url @returns {Promise<Answer | undefined>} */
export async function askOver(url, fetcher = fetch, pause = 3000) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, pause));
    try {
      const response = await fetcher(url, {
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      const text = await response.text();
      // A proxy in front of a server that is starting again, or a fault that may pass.
      if (response.status >= 500) continue;
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        body = undefined;
      }
      return { status: response.status, body: typeof body === "object" && body ? body : {} };
    } catch {
      // The next try, or none.
    }
  }
  return undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [what = "", commit = ""] = process.argv.slice(2);
  const options = {
    account: process.env.ACCOUNT_URL || undefined,
    ask: askOver,
    sleep: (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
    say: console.log,
  };
  const fail = (/** @type {string} */ text) => {
    console.error(`::error::${text}`);
    process.exit(1);
  };
  if (what === "wait" || what === "now") {
    await waitUntilFree({ ...options, patient: what === "wait" }).catch((error) =>
      fail(
        `${error.message} Nothing is deployed. Run the workflow again later with this tag; a test session can be ended in the operator panel. Only in an emergency: tick "during_session".`,
      ),
    );
  } else if (what === "fits" && /^[0-9a-f]{40}$/.test(commit)) {
    await waitUntilFits(commit, options).catch((error) =>
      fail(`The release is live, but not all of it fits together. ${error.message}`),
    );
  } else {
    console.error("usage: release.mjs wait | now | fits <full commit id>");
    process.exit(2);
  }
}
