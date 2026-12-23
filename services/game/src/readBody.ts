import type { IncomingMessage } from "node:http";

/** The body as text; undefined if it is longer than `max` bytes. */
export async function readBody(request: IncomingMessage, max: number): Promise<string | undefined> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request as AsyncIterable<Buffer>) {
    size += part.length;
    // Read on without keeping it, so that the answer still arrives.
    if (size <= max) parts.push(part);
    else if (size > 100 * max) return undefined;
  }
  return size <= max ? Buffer.concat(parts).toString("utf8") : undefined;
}

/**
 * The body as it is, from somebody who is not to be trusted. Undefined if it is longer than `max`
 * bytes or takes longer than `ms`: then nothing more of it is read.
 */
export function readBytes(
  request: IncomingMessage,
  max: number,
  ms: number,
): Promise<Uint8Array | undefined> {
  return new Promise((resolve) => {
    const parts: Buffer[] = [];
    let size = 0;
    const done = (bytes?: Uint8Array): void => {
      clearTimeout(timer);
      request.off("data", take);
      if (!bytes) request.pause();
      resolve(bytes);
    };
    const take = (part: Buffer): void => {
      size += part.length;
      if (size > max) done();
      else parts.push(part);
    };
    const timer = setTimeout(done, ms);
    // Not even begun, if it says itself that it is too long.
    if (Number(request.headers["content-length"] ?? 0) > max) return done();
    request.on("data", take);
    request.once("end", () => done(Buffer.concat(parts)));
    request.once("error", () => done());
    request.once("close", () => done());
  });
}
