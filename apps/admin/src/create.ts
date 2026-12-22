/** Creating a session: start the server if it is stopped, wait for it, then ask for a session. */

export interface Owned {
  code: string;
  adminKey: string;
}

export class CreateError extends Error {
  constructor(readonly reason: "wrong-key" | "unreachable") {
    super(reason);
  }
}

export interface CreateOptions {
  /** The server's HTTP origin. */
  server: string;
  /** Without it the server is taken to be running. */
  startUrl?: string | undefined;
  key?: string | undefined;
  /** Called while waiting for the server. */
  onStarting?: () => void;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** A start takes 1 to 2 minutes; the first one, which installs the server, longer. */
export const START_TIMEOUT_MS = 8 * 60_000;
const POLL_MS = 5000;
const REQUEST_MS = 8000;

export async function createSession(options: CreateOptions): Promise<Owned> {
  const {
    server,
    startUrl,
    key,
    onStarting = () => {},
    fetch: request = (input, init) => fetch(input, init),
    sleep = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    now = Date.now,
  } = options;
  const headers: Record<string, string> = key ? { "X-Create-Key": key } : {};

  /** Undefined if there was no answer. */
  const send = async (url: string, init: RequestInit): Promise<Response | undefined> => {
    try {
      return await request(url, { ...init, signal: AbortSignal.timeout(REQUEST_MS) });
    } catch {
      return undefined;
    }
  };

  if (startUrl) {
    const deadline = now() + START_TIMEOUT_MS;
    for (;;) {
      // Asked every time round: a server that was just stopping can only be started later.
      const started = await send(startUrl, { method: "POST", headers });
      if (started?.status === 403) throw new CreateError("wrong-key");
      if ((await send(`${server}/health`, { method: "GET" }))?.ok) break;
      if (now() >= deadline) throw new CreateError("unreachable");
      onStarting();
      await sleep(POLL_MS);
    }
  }

  const response = await send(`${server}/sessions`, { method: "POST", headers });
  if (response?.status === 403) throw new CreateError("wrong-key");
  if (!response?.ok) throw new CreateError("unreachable");
  return (await response.json()) as Owned;
}
