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
