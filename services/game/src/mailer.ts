/**
 * The mail program: takes invitations from the game server at a Unix socket and sends them. It
 * writes the words, the link and the sender itself and keeps the daily limit, so that a game
 * server that was broken into can send no other mail and not many of these.
 */
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import {
  SEAT_TOKEN,
  decodeInvitations,
  personalLink,
  type InviteOutcome,
  type MailTemplate,
} from "@couch-crawl/protocol";
import type { SendResult } from "./invitations";
import { CODE_PATTERN, MAILS_PER_DAY, MAX_INVITATION_BYTES, SENDING_MS } from "./limits";
import { invitationMail } from "./mailText";
import { readBody } from "./readBody";
import type { SendMail } from "./ses";

/** Counts the mails of a day (UTC) in a file, which outlives restarts. It holds only the count. */
export class DailyLimit {
  constructor(
    private readonly file: string,
    private readonly today: () => string = () => new Date().toISOString().slice(0, 10),
  ) {}

  /** Throws if the file is there but cannot be read. */
  left(): number {
    if (!existsSync(this.file)) return MAILS_PER_DAY;
    const { day, count } = JSON.parse(readFileSync(this.file, "utf8")) as Record<string, unknown>;
    return day === this.today() ? MAILS_PER_DAY - Number(count) : MAILS_PER_DAY;
  }

  /** Throws if it cannot be written: then nothing may be sent. */
  take(count: number): boolean {
    const left = this.left();
    if (count > left) return false;
    this.write(MAILS_PER_DAY - left + count);
    return true;
  }

  /** For mails that were not sent after all. */
  giveBack(count: number): void {
    this.write(Math.max(0, MAILS_PER_DAY - this.left() - count));
  }

  private write(count: number): void {
    writeFileSync(`${this.file}.new`, JSON.stringify({ day: this.today(), count }));
    renameSync(`${this.file}.new`, this.file);
  }
}

export interface MailerOptions {
  /** The game's address; the session's code and the player's seat are added. */
  site: string;
  limit: DailyLimit;
  send: SendMail;
  /** The operator's words, if they are not the program's own. */
  text?: MailTemplate | undefined;
  now?: () => number;
}

/** Undefined if the request is not a proper one. */
export async function sendInvitations(
  options: MailerOptions,
  body: string,
): Promise<SendResult | undefined> {
  let asked: unknown;
  try {
    asked = JSON.parse(body);
  } catch {
    return undefined;
  }
  const invitations = decodeInvitations(asked);
  const { code, seats } = (asked ?? {}) as { code?: unknown; seats?: unknown };
  if (!invitations || typeof code !== "string" || !CODE_PATTERN.test(code)) return undefined;
  const { from, players } = invitations;
  // One for each, and nothing else gets into a link.
  if (!Array.isArray(seats) || seats.length !== players.length) return undefined;
  if (!seats.every((seat) => typeof seat === "string" && SEAT_TOKEN.test(seat))) return undefined;
  if (!options.limit.take(players.length)) return { left: options.limit.left() };
  const results: InviteOutcome[] = [];
  const now = options.now ?? (() => performance.now());
  const until = now() + SENDING_MS;
  let down = false;
  // One after the other: SES allows only so many a second.
  for (const [i, player] of players.entries()) {
    const link = personalLink(options.site, code, seats[i] as string, player.name);
    const outcome: InviteOutcome =
      down || now() > until
        ? "failed"
        : await options.send(player.address, invitationMail(from, player, link, options.text));
    // The next ones would only wait as long.
    down ||= outcome === "failed" || outcome === "unsure";
    results.push(outcome);
  }
  const unsent = results.filter((outcome) => outcome === "failed").length;
  try {
    if (unsent > 0) options.limit.giveBack(unsent);
  } catch {
    // The mails are out: that must not look like a failure. The day just has fewer left.
    console.error("mail: could not write the count");
  }
  return { results };
}

export function startMailer(options: MailerOptions, socketPath: string): Promise<Server> {
  const server = createServer((request, response) => {
    void (async () => {
      let status = 400;
      let answer: SendResult | undefined;
      try {
        const body = await readBody(request, MAX_INVITATION_BYTES);
        answer = body === undefined ? undefined : await sendInvitations(options, body);
        if (answer) status = 200;
      } catch {
        // Without the error: nothing is to be repeated from a request.
        console.error("mail: a request failed");
        status = 500;
      }
      response.writeHead(status, { Connection: "close" }).end(JSON.stringify(answer ?? {}));
    })();
  });
  rmSync(socketPath, { force: true });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(socketPath, () => resolve(server));
  });
}
