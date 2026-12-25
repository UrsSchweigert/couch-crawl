/**
 * Invitation mails, as the game server sees them. It holds no AWS credentials: on AWS a separate
 * program (`mailMain.ts`) sends, everywhere else nothing does. Names and addresses are passed on
 * and forgotten; nothing here may log or repeat them, not even in an error.
 */
import { request } from "node:http";
import { INVITE_OUTCOMES, type InviteOutcome, type Invitations } from "@couch-crawl/protocol";
import { MAIL_ANSWER_MS } from "./limits";

/** One outcome for each player, in order; `left` if today's limit does not allow so many. */
export type SendResult = { results: InviteOutcome[] } | { left: number };

export interface InvitationSender {
  /** `seats`: the token of each player's own link, in order. */
  send(code: string, invitations: Invitations, seats: string[]): Promise<SendResult>;
}

/** Sends nothing and says so. */
export const noMail: InvitationSender = {
  send: async (_code, { players }) => {
    console.log(`invitations: ${players.length} not sent, this server sends no mail`);
    return { results: players.map(() => "off") };
  },
};

/** Hands the invitations to the mail program at a Unix socket. */
export function mailProgram(socketPath: string): InvitationSender {
  const ask = (body: string): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const signal = AbortSignal.timeout(MAIL_ANSWER_MS);
      const asked = request({ socketPath, method: "POST", path: "/", signal }, (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (part: string) => (text += part));
        response.on("error", reject);
        response.on("end", () => {
          // An error comes before the first mail, never after one.
          if (response.statusCode !== 200) return resolve({ error: response.statusCode });
          try {
            resolve(JSON.parse(text));
          } catch {
            // Not the parser's error: it quotes the text.
            reject(new Error("no answer"));
          }
        });
      });
      asked.on("error", reject);
      asked.end(body);
    });
  return {
    send: async (code, invitations, seats) => {
      const count = invitations.players.length;
      try {
        const answer = (await ask(JSON.stringify({ code, seats, ...invitations }))) as {
          error?: unknown;
          left?: unknown;
          results?: unknown;
        };
        if (answer.error !== undefined) {
          console.error(`invitations: the mail program answered ${String(answer.error)}`);
          return { results: Array<InviteOutcome>(count).fill("failed") };
        }
        if (typeof answer.left === "number") return { left: answer.left };
        const { results } = answer;
        const known = (o: unknown): boolean => INVITE_OUTCOMES.includes(o as InviteOutcome);
        if (Array.isArray(results) && results.length === count && results.every(known)) {
          return { results: results as InviteOutcome[] };
        }
      } catch (error) {
        const { code: reason } = error as NodeJS.ErrnoException;
        const notThere = reason === "ENOENT" || reason === "ECONNREFUSED" || reason === "EACCES";
        if (notThere) {
          console.error("invitations: the mail program does not run");
          return { results: Array<InviteOutcome>(count).fill("failed") };
        }
      }
      console.error("invitations: no proper answer from the mail program");
      return { results: Array<InviteOutcome>(count).fill("unsure") };
    },
  };
}
