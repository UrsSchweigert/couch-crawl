/**
 * Keeps a release away from running sessions, and says whether what is live fits together (#130).
 * For the "Deploy to AWS" workflow; it needs no AWS login.
 *
 *   node infra/aws/release.mjs wait              waits until nobody plays and no session is due soon
 *   node infra/aws/release.mjs again             the same shortly before the upload: waits 12 minutes
 *   node infra/aws/release.mjs fits <commit>     after the deploy: pages, account service and server
 *
 * It asks the account service (ACCOUNT_URL, `GET /release`) whether a booked or test session is
 * running or due, and the game server (`GET /health`) whether somebody is there. Both say yes or no,
 * and so does this: the logs of the workflow are public. Without an answer nothing is deployed.
 * Why it stopped is also the step's output `why`, for the issue that stopped.mjs opens.
 */
/* global AbortSignal, fetch */
import console from "node:console";
import { appendFileSync } from "node:fs";
import process from "node:process";
import { setTimeout } from "node:timers";
import { pathToFileURL } from "node:url";

const SITE = "https://couchcrawl.derschweigert.de";
const GAME = "https://game.couchcrawl.derschweigert.de";
const MINUTE = 60_000;
/**
 * As long as a job of GitHub's allows, which ends after 6 hours, of which CI may take one. Not always
 * enough: a paid session of 4 hours holds a release for 6. Then it has to be started again.
 */
export const WAIT_MS = 285 * MINUTE;
/** Enough for a connection test that somebody has just begun. */
export const WAIT_AGAIN_MS = 12 * MINUTE;
const ASK_AGAIN_MS = 2 * MINUTE;
/** So long there may be no answer, or no fitting one. The server needs up to 3 minutes to start again. */
const PATIENCE_MS = 6 * MINUTE;
const LOOK_AGAIN_MS = 20_000;
/** The server switches itself off after 1800 seconds without players: one so near to that may be off. */
const SLEEPY_S = 1700;

/** As in README.md, "Going back". */
export const GO_BACK =
  'To go back, run this workflow with the tag of the release before; that older program must be able to read the data as it is stored now. It waits for sessions like any deploy: if a session is running or due and cannot be played, or the account service does not answer, tick "during_session".';
/** What to do about a release that was held. */
const ONCE_IT_IS_OVER =
  'Nothing is deployed. Run the workflow again with this tag once the session is over: it may take longer than this can wait. Or end a test session, or decline an open request, in the operator panel. Only in an emergency, such as a session that cannot be played: tick "during_session".';
const ONCE_IT_ANSWERS =
  'Nothing is deployed, because a team could be playing. See whether you can sign in to the operator panel, and run the workflow again with this tag once you can. If the account service stays silent, tick "during_session": to go back to an earlier release if that repairs it, or for this release if you know that no session is running or due.';

/**
 * @typedef {{ status: number, body: Record<string, unknown> }} Answer
 * @typedef {{ account?: string | undefined, ask: (url: string) => Promise<Answer | undefined>,
 *   sleep: (ms: number) => Promise<unknown>, now: () => number, say: (line: string) => void }} Options
 *   `ask` gives undefined if nobody answers, and a status from 500 on if only a proxy does.
 */

/** @param {string} account */
const accountCall = (account) => `${account.replace(/\/+$/, "")}/release`;

/**
 * Whether a release would disturb somebody now. "old": nobody plays, but the account service is
 * from before it could be asked what is due, or there is none.
 * @param {Pick<Options, "account" | "ask" | "sleep">} options
 * @returns {Promise<"free" | "old" | "busy" | "unknown">}
 */
export async function look({ account, ask, sleep }) {
  const askServer = () => ask(`${GAME}/health`);
  let [service, server] = await Promise.all([
    account ? ask(accountCall(account)) : undefined,
    askServer(),
  ]);
  if (service?.status === 200 && service.body.busy === true) return "busy";
  // It may only be starting again. If it is silent for longer, it is off or broken: nobody plays on it.
  if (server?.status !== 200) {
    await sleep(LOOK_AGAIN_MS);
    server = await askServer();
  }
  const { players, empty } = (server?.status === 200 && server.body) || {};
  if ((typeof players === "number" && players > 0) || empty === false) return "busy";
  if (!account) return "old";
  if (service?.status === 200 && service.body.busy === false) return "free";
  // What it says to any call that it does not know.
  if (service?.status === 401 || service?.status === 404) return "old";
  return "unknown";
}

/**
 * Resolves once nobody would be disturbed, and rejects with the reason otherwise.
 * @param {Options & { most: number }} options
 */
export async function waitUntilFree({ most, sleep, now, say, ...asking }) {
  const begun = now();
  /** @type {number | undefined} */
  let unknownSince;
  let told = false;
  for (;;) {
    const found = await look({ ...asking, sleep });
    if (found === "free") return say("Nobody plays, and no session is due within two hours.");
    if (found === "old") {
      return say(
        "::warning::Nobody plays now. Whether a session is due was not asked: there is no ACCOUNT_URL, or the account service that is live does not know the question yet.",
      );
    }
    if (found === "unknown") {
      unknownSince ??= now();
      if (now() - unknownSince >= PATIENCE_MS) {
        throw new Error(
          `The account service does not say whether a session is running or due. ${ONCE_IT_ANSWERS}`,
        );
      }
      await sleep(LOOK_AGAIN_MS);
      continue;
    }
    unknownSince = undefined;
    if (now() - begun >= most) {
      throw new Error(`A session is running or due within two hours. ${ONCE_IT_IS_OVER}`);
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
  /** How many seconds nobody had played when the server last answered; undefined: it never did. */
  let idle;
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
    /** What there is to say of the server; undefined: it may still change. */
    let word;
    if (server?.status === 200) {
      silent = 0;
      const { release, protocol, idleSeconds } = server.body;
      idle = Number(idleSeconds) || 0;
      if (release === commit) word = "The game server runs this release.";
      else if (protocol === undefined) {
        word =
          "::warning::The game server runs a program from before it could be asked. It takes this one at its next start; until then a page may be refused as outdated.";
      } else if (late && protocol === pages?.body.protocol) {
        word =
          "::warning::The game server still runs another release, which speaks the same protocol. It takes this one once nobody is there.";
      } else if (late) {
        wrong.push(
          "The game server still runs a release that these pages cannot talk to. It takes this one once nobody is there; until then whoever reloads is refused.",
        );
      }
    } else {
      // Something answers in its place, or it answered before: the machine is up, the game is not.
      if (server) idle ??= 0;
      silent = server ? 0 : silent + 1;
      if (silent >= 2 && (idle === undefined || idle >= SLEEPY_S)) {
        word =
          "The game server is off. The program of this release has not been started yet: that happens at its next start.";
      } else if (late && silent !== 1) {
        wrong.push(
          `The game server does not answer any more: its new program may be broken. If it stays so, go back. ${GO_BACK}`,
        );
      }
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
  /** @type {Answer | undefined} */
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, pause));
    try {
      const response = await fetcher(url, {
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      const text = await response.text();
      // A proxy in front of a server that is starting again, or a fault that may pass.
      if (response.status >= 500) {
        last = { status: response.status, body: {} };
        continue;
      }
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        body = undefined;
      }
      return { status: response.status, body: typeof body === "object" && body ? body : {} };
    } catch {
      last = undefined;
    }
  }
  return last;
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
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `why=${text}\n`);
    process.exit(1);
  };
  if (what === "wait" || what === "again") {
    const most = what === "wait" ? WAIT_MS : WAIT_AGAIN_MS;
    await waitUntilFree({ ...options, most }).catch((error) => fail(error.message));
  } else if (what === "fits" && /^[0-9a-f]{40}$/.test(commit)) {
    await waitUntilFits(commit, options).catch((error) =>
      fail(`The release is live, but not all of it fits together. ${error.message}`),
    );
  } else {
    console.error("usage: release.mjs wait | again | fits <full commit id>");
    process.exit(2);
  }
}
