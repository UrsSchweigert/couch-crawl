/**
 * What a page with a session code does before it connects: it waits for a booked session's time, or
 * says why the link opens nothing. The game server knows both. It is woken only shortly before a
 * session, so while it does not answer the account service is asked instead, where the build names
 * one; that one also knows why a link is dead.
 */
import { deadLink, type DeadLink } from "./trouble";

/** How often a waiting page asks the game server again, at most. */
const ASK_AGAIN_MS = 30_000;

/** The session is open and the server is still on its way up. */
const STARTING_AGAIN_MS = 4000;

/** The account service is one small function for everybody: it is asked seldom. */
export const ASK_ACCOUNT_AGAIN_MS = 5 * 60_000;

/** A booked session that is not open yet: when it can be joined, and when it begins. */
export interface Later {
  opens: Date;
  start: Date;
}

/** From an answer; undefined if it names no start. One that does not say when it opens does so then. */
export const laterOf = ({ start, opens = start }: Record<string, unknown>): Later | undefined =>
  typeof start === "string" && typeof opens === "string"
    ? { opens: new Date(opens), start: new Date(start) }
    : undefined;

/**
 * Join now, or only to see how it ended; or when the booked session can be joined. "none": there is
 * no such session. Undefined if there was no answer.
 */
export type ServerAnswer = Later | "join" | "ended" | "none" | undefined;

/** When the link's session opens, or why the link is dead; undefined if there was no answer. */
export type AccountAnswer = Later | DeadLink | undefined;

export interface Waiting {
  server: () => Promise<ServerAnswer>;
  /** Absent where the build names no account service. */
  account?: (() => Promise<AccountAnswer>) | undefined;
  show: (title: string, text: string) => void;
  /** The server is on its way up. */
  starting: () => void;
  sleep: (ms: number) => Promise<unknown>;
  now: () => number;
}

function begins({ opens, start }: Later): string {
  const minutes = Math.round((start.getTime() - opens.getTime()) / 60_000);
  return (
    `Your session begins on ${start.toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short" })}. ` +
    (minutes > 0 ? `You can join ${minutes} minutes before. ` : "") +
    "Leave this page open: it opens by itself."
  );
}

/**
 * Returns when it is time to connect, also if only the connection can say what is wrong. "ended":
 * there is only the end to be seen.
 */
export async function untilOpen({
  server,
  account,
  show,
  starting,
  sleep,
  now,
}: Waiting): Promise<"join" | "ended"> {
  /** The latest word on the link, from either of the two. */
  let known: AccountAnswer;
  let askedAccount: number | undefined;
  for (;;) {
    const answer = await server();
    if (answer === "join" || answer === "ended") return answer;
    if (typeof answer === "object") known = answer;
    else if (
      account &&
      (askedAccount === undefined || now() - askedAccount >= ASK_ACCOUNT_AGAIN_MS)
    ) {
      askedAccount = now();
      known = (await account()) ?? known;
    }
    if (answer === "none") known ??= "not-found";
    if (!known) return "join";
    if (typeof known === "string") {
      const { title, text } = deadLink(known);
      show(title, text);
      // It may be confirmed or opened yet, so the server is still asked.
      await sleep(ASK_AGAIN_MS);
      continue;
    }
    const left = known.opens.getTime() - now();
    if (typeof answer !== "object" && account && left <= 0) {
      starting();
      await sleep(STARTING_AGAIN_MS);
    } else {
      show("Not yet open", begins(known));
      // At least a second: this computer's clock may be ahead.
      await sleep(Math.min(Math.max(left, 1000), ASK_AGAIN_MS));
    }
  }
}
