/**
 * What a page with a session code does before it connects: it waits for a booked session's time.
 * The game server says when that is. It is woken only shortly before, so while it does not answer
 * the account service is asked instead, where the build names one.
 */

/** How often a waiting page asks the game server again, at most. */
const ASK_AGAIN_MS = 30_000;

/** The session has begun and the server is still on its way up. */
const STARTING_AGAIN_MS = 10_000;

/** The account service is one small function for everybody: it is asked seldom. */
export const ASK_ACCOUNT_AGAIN_MS = 5 * 60_000;

/** Whether to join now, or when the booked session begins; undefined if there was no answer. */
export type ServerAnswer = Date | "join" | undefined;

/** When the link's session begins, or that the link is dead; undefined if there was no answer. */
export type AccountAnswer = Date | "dead" | undefined;

export interface Waiting {
  server: () => Promise<ServerAnswer>;
  /** Absent where the build names no account service. */
  account?: () => Promise<AccountAnswer>;
  show: (title: string, text: string) => void;
  sleep: (ms: number) => Promise<unknown>;
  now: () => number;
}

const begins = (start: Date): string =>
  `Your session begins on ${start.toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short" })}. ` +
  "Leave this page open: it opens by itself.";

/** Returns when it is time to connect, also if only the connection can say what is wrong. */
export async function untilOpen({ server, account, show, sleep, now }: Waiting): Promise<void> {
  /** The latest word on the link, from either of the two. */
  let known: AccountAnswer;
  let askedAccount: number | undefined;
  for (;;) {
    const answer = await server();
    if (answer === "join") return;
    if (answer) known = answer;
    else if (
      account &&
      (askedAccount === undefined || now() - askedAccount >= ASK_ACCOUNT_AGAIN_MS)
    ) {
      askedAccount = now();
      known = (await account()) ?? known;
    }
    if (!known) return;
    if (known === "dead") {
      // A link without a booking gets this too, so the server is still asked.
      show(
        "Link not working",
        "This link does not work. It may be mistyped or cancelled, waiting for a new time to be " +
          "confirmed, or its session is over.",
      );
      await sleep(ASK_AGAIN_MS);
      continue;
    }
    const left = known.getTime() - now();
    if (!answer && account && left <= 0) {
      show("Starting", "Your session is starting. Leave this page open: it opens by itself.");
      await sleep(STARTING_AGAIN_MS);
    } else {
      show("Not yet open", begins(known));
      // At least a second: this computer's clock may be ahead.
      await sleep(Math.min(Math.max(left, 1000), ASK_AGAIN_MS));
    }
  }
}
