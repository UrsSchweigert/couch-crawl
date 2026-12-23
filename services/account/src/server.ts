/**
 * The account service's HTTP API. Signed-in calls carry `Authorization: Bearer <token>`; there are
 * no cookies. Nothing of a request is logged.
 *
 *   POST   /signin/code {email}            -> 202, the same whether there is an account or not
 *   POST   /signin {email, code}           -> 200 {token, email, operator}
 *   GET    /link/<code>                    -> 200 {kind, start, end, open}; no sign-in
 *   GET    /session/<code>                 -> 200 {kind, size?, start, startsIn, endsIn, adminKey};
 *                                             only for the game server, header `X-Server-Key`
 *   POST   /signout                        -> 204
 *   GET    /account                        -> 200 {email, credits, trialAvailable, bookings, operator}
 *   DELETE /account                        -> 204
 *   GET    /starts?kind=&from=&to=         -> 200 {starts}; `&booking=<id>`: for moving that one;
 *                                             `&host=`: only where the host is free too
 *   POST   /bookings {kind, start, size?, host?} -> 201 booking, requested; `size` for play only
 *   POST   /payments {booking}             -> 200 booking; only where there is a store
 *   PUT    /bookings/<id> {start}          -> 200 booking, requested again
 *   DELETE /bookings/<id>                  -> 200 booking
 * Operators only (403 for others):
 *   GET    /operator/opening               -> 200 {windows, hosting, closed, capacity}
 *   PUT    /operator/opening               -> 204
 *   GET    /operator/bookings              -> 200 {bookings}
 *   POST   /operator/confirm {booking}     -> 200 booking: booked, or awaiting payment
 *   POST   /operator/decline {booking}     -> 200 booking
 *   POST   /operator/paid {booking}        -> 200 booking
 *   PUT    /operator/bookings/<id> {start} -> 200 booking
 *   DELETE /operator/bookings/<id>         -> 200 booking
 *   POST   /operator/credits {email, product, change} -> 200 {credits}
 *
 * A refusal is `{"error": "<word>"}`.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import { inviteAddress } from "@couch-crawl/protocol";
import { CODE_PATTERN } from "../../game/src/limits";
import { readBody } from "../../game/src/readBody";
import { Bookings } from "./bookings";
import type { Database } from "./database";
import { MAX_BODY_BYTES } from "./limits";
import type { MailSender } from "./mail";
import { Refusal } from "./refusal";
import { randomSecrets, type Secrets } from "./secrets";
import { CodeSignIn, type SignIn } from "./signIn";
import type { Store } from "./store";
import { decodeOpening } from "./times";

export interface AccountServerOptions {
  port?: number;
  database: Database;
  mail: MailSender;
  /** Without one, nothing is paid here: the operator marks bookings as paid. */
  store?: Store;
  /** Key for the hashes of sign-in codes. */
  key: string;
  /** Addresses that may use the operator calls. */
  operators: string[];
  /** The game's address, for the links. */
  site: string;
  /** The address of the team lead's account page, for the mails. */
  accountPage?: string;
  /** What the game server shows to learn what a link opens. Without it, it learns nothing. */
  serverKey?: string;
  secrets?: Secrets;
  /** Instead of the one-time codes sent by `mail`. */
  signIn?: SignIn;
  now?: () => number;
}

export interface AccountServer {
  port: number;
  close(): Promise<void>;
}

/** One form of an address, or the request is refused. */
function address(value: unknown): string {
  const email = inviteAddress(typeof value === "string" ? value.trim() : value);
  if (!email) throw new Refusal(400, "bad-email");
  return email.toLowerCase();
}

async function body(request: IncomingMessage): Promise<Record<string, unknown>> {
  const text = await readBody(request, MAX_BODY_BYTES);
  let value: unknown;
  try {
    value = JSON.parse(text ?? "");
  } catch {
    throw new Refusal(400, "bad-request");
  }
  if (typeof value !== "object" || value === null) throw new Refusal(400, "bad-request");
  return value as Record<string, unknown>;
}

type Answer = [status: number, body?: unknown];

export async function startAccountServer(options: AccountServerOptions): Promise<AccountServer> {
  const { database, mail, store, key, site } = options;
  const now = options.now ?? Date.now;
  const secrets = options.secrets ?? randomSecrets;
  const signIn = options.signIn ?? new CodeSignIn({ database, mail, secrets, now, key });
  const { accountPage } = options;
  const digest = (text: string): Buffer => createHash("sha256").update(text).digest();
  const isGameServer = (given: unknown): boolean =>
    !!options.serverKey && timingSafeEqual(digest(String(given)), digest(options.serverKey));
  const operators = new Set(options.operators.map((email) => email.trim().toLowerCase()));
  operators.delete("");
  const bookings = new Bookings({
    ...{ database, key, mail, store, secrets, now, site, accountPage },
    operators: [...operators],
  });

  async function answer(request: IncomingMessage): Promise<Answer> {
    const [path = "", query] = (request.url ?? "").split("?", 2);
    const [, first, second, third, ...rest] = path.split("/");
    if (rest.length > 0) throw new Refusal(404, "not-found");
    const route = `${request.method} /${first}${second === undefined ? "" : `/${second}`}`;
    const source = request.socket.remoteAddress ?? "";

    if (third === undefined) {
      if (route === "POST /signin/code") {
        await signIn.start(address((await body(request)).email), source);
        return [202, {}];
      }
      if (route === "POST /signin") {
        const { email: given, code } = await body(request);
        const email = address(given);
        const token = await signIn.finish(email, String(code), source);
        return [200, { token, email, operator: operators.has(email) }];
      }
      if (request.method === "GET" && first === "link" && second !== undefined) {
        const found = CODE_PATTERN.test(second) ? await bookings.linked(second) : undefined;
        if (!found) throw new Refusal(404, "not-found");
        return [200, found];
      }
      if (request.method === "GET" && first === "session" && second !== undefined) {
        // As if there were no such call, to everybody but the game server.
        if (!isGameServer(request.headers["x-server-key"])) throw new Refusal(404, "not-found");
        const found = CODE_PATTERN.test(second) ? await bookings.session(second) : undefined;
        if (!found) throw new Refusal(404, "not-found");
        return [200, found];
      }
    }

    // Everything else is for somebody signed in, also what does not exist.
    const token = /^Bearer ([0-9a-f]{1,128})$/.exec(request.headers.authorization ?? "")?.[1];
    const email = token === undefined ? undefined : await signIn.who(token);
    if (token === undefined || email === undefined) throw new Refusal(401, "signed-out");

    if (first === "operator") {
      if (!operators.has(email)) throw new Refusal(403, "not-operator");
      if (third !== undefined && second === "bookings") {
        if (request.method === "PUT") {
          return [200, await bookings.move(third, (await body(request)).start)];
        }
        if (request.method === "DELETE") return [200, await bookings.cancel(third)];
      } else if (third === undefined) {
        if (route === "GET /operator/opening") return [200, await bookings.opening()];
        if (route === "PUT /operator/opening") {
          const opening = decodeOpening(await body(request));
          if (!opening) throw new Refusal(400, "bad-request");
          await bookings.setOpening(opening);
          return [204];
        }
        if (route === "GET /operator/bookings") {
          return [200, { bookings: await bookings.operatorBookings() }];
        }
        if (route === "POST /operator/confirm") {
          return [200, await bookings.confirm((await body(request)).booking)];
        }
        if (route === "POST /operator/decline") {
          return [200, await bookings.decline((await body(request)).booking)];
        }
        if (route === "POST /operator/paid") {
          return [200, await bookings.markPaid((await body(request)).booking)];
        }
        if (route === "POST /operator/credits") {
          const { email: whose, product, change } = await body(request);
          return [200, { credits: await bookings.grant(address(whose), product, change) }];
        }
      }
    } else if (third === undefined) {
      if (route === "POST /signout") {
        await signIn.end(token);
        return [204];
      }
      if (route === "GET /account") {
        return [200, { ...(await bookings.account(email)), operator: operators.has(email) }];
      }
      if (route === "DELETE /account") {
        await bookings.delete(email);
        await signIn.forget(email);
        return [204];
      }
      if (route === "POST /payments") {
        return [200, await bookings.pay(email, (await body(request)).booking)];
      }
      if (route === "GET /starts") {
        const asked = new URLSearchParams(query);
        const starts = await bookings.starts(
          asked.get("kind"),
          asked.get("from"),
          asked.get("to"),
          asked.get("booking"),
          email,
          asked.get("host"),
        );
        return [200, { starts }];
      }
      if (route === "POST /bookings") {
        const { kind, start, size, host } = await body(request);
        return [201, await bookings.book(email, kind, start, size, host)];
      }
      if (first === "bookings" && second !== undefined) {
        if (request.method === "PUT") {
          return [200, await bookings.move(second, (await body(request)).start, email)];
        }
        if (request.method === "DELETE") return [200, await bookings.cancel(second, email)];
      }
    }
    throw new Refusal(404, "not-found");
  }

  const http = createServer((request, response) => {
    // The pages are served from another origin. Nothing here uses cookies.
    response.setHeader("Access-Control-Allow-Origin", "*");
    if (request.method === "OPTIONS") {
      response
        .writeHead(204, {
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE",
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
          "Access-Control-Max-Age": "600",
        })
        .end();
      return;
    }
    const send = ([status, value]: Answer): void => {
      response.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      response.end(value === undefined ? undefined : JSON.stringify(value));
    };
    answer(request).then(send, (error: unknown) => {
      if (error instanceof Refusal) return send([error.status, { error: error.reason }]);
      // Without the error: it may hold an address.
      console.error("account: a request failed");
      send([500, { error: "failed" }]);
    });
  });
  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    // This computer only: codes go to the console and the store is fake.
    http.listen(options.port ?? 8788, "127.0.0.1", resolve);
  });
  const listening = http.address();
  return {
    port: typeof listening === "object" && listening ? listening.port : 0,
    close: () =>
      new Promise<void>((resolve) => {
        http.close(() => resolve());
        http.closeAllConnections();
      }),
  };
}
