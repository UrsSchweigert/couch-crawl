/** Whether the game server is up and knows a session. Asleep it mostly does not even refuse. */
import { gameServer } from "./config";

const ASK_MS = 5000;

/** "silent": no answer, or none about the session. The first to ask has the server set it up. */
export async function askSession(
  code: string,
  request: typeof fetch = (input, init) => fetch(input, init),
): Promise<"there" | "gone" | "silent"> {
  try {
    const { ok, status } = await request(
      `${gameServer().http}/sessions/${encodeURIComponent(code)}`,
      { signal: AbortSignal.timeout(ASK_MS) },
    );
    return ok ? "there" : status === 404 ? "gone" : "silent";
  } catch {
    return "silent";
  }
}
