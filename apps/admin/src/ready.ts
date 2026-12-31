/** Whether the game server is up and knows a session. Asleep it mostly does not even refuse. */
import { gameServer } from "./config";

const ASK_MS = 5000;

/**
 * "silent": no answer, or none about the session. "later": it opens at a time still to come. The first
 * to ask has the server set it up.
 */
export async function askSession(
  code: string,
  request: typeof fetch = (input, init) => fetch(input, init),
): Promise<"there" | "later" | "gone" | "silent"> {
  try {
    const response = await request(`${gameServer().http}/sessions/${encodeURIComponent(code)}`, {
      signal: AbortSignal.timeout(ASK_MS),
    });
    if (!response.ok) return response.status === 404 ? "gone" : "silent";
    // It names the start only of one that it does not open yet.
    const { start } = (await response.json().catch(() => ({}))) as { start?: unknown };
    return start === undefined ? "there" : "later";
  } catch {
    return "silent";
  }
}
