/** The account service as a server on this computer. The calls are listed in `api.ts`. */
import { createServer, type IncomingMessage } from "node:http";
import { readBody } from "../../game/src/readBody";
import { createApi, type ApiOptions } from "./api";
import { MAX_BODY_BYTES } from "./limits";

export interface AccountServerOptions extends ApiOptions {
  port?: number;
  /** For tests: the place a request comes from, instead of its address. */
  source?: (request: IncomingMessage) => string | undefined;
}

export interface AccountServer {
  port: number;
  /** What the timer does on AWS; nothing calls it here but tests. */
  sweep(): Promise<unknown>;
  /** What it does with the game server's answer; undefined: it had no reason to ask. */
  watchServer(up: boolean | undefined): Promise<void>;
  close(): Promise<void>;
}

export async function startAccountServer(options: AccountServerOptions): Promise<AccountServer> {
  const api = createApi(options);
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
    void api
      .answer({
        method: request.method ?? "",
        url: request.url ?? "",
        authorization: request.headers.authorization,
        serverKey: request.headers["x-server-key"] as string | undefined,
        stripeSignature: request.headers["stripe-signature"] as string | undefined,
        source: options.source?.(request) ?? request.socket.remoteAddress ?? "",
        body: (max = MAX_BODY_BYTES) => readBody(request, max),
      })
      .then(([status, value]) => {
        response.writeHead(status, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        response.end(value === undefined ? undefined : JSON.stringify(value));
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
    async sweep() {
      const swept = await api.bookings.sweep();
      await api.mails.take();
      await api.reports.mailDue();
      await api.payments?.tick();
      await api.watch.look({ bytes: options.database.bytes });
      return swept;
    },
    watchServer: (up) => api.bookings.watchServer(up),
    close: () =>
      new Promise<void>((resolve) => {
        http.close(() => resolve());
        http.closeAllConnections();
      }),
  };
}
