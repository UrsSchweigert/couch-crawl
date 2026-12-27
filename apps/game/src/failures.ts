/**
 * Tells the game server that the game has failed on this page (docs/specs/reports.md, "Crash-free
 * stays"): its kind, the version and the error's words without anything personal. Only with a session
 * in the address. Whatever goes wrong here is silent: a report never disturbs the game.
 */
import { gameServer } from "@couch-crawl/admin/config";
import {
  cleanWords,
  placesIn,
  versionOf,
  type FailureMessage,
  type PageFailure,
} from "@couch-crawl/protocol";
import { codeIn } from "./link";
import { read, tab, write } from "./profile";

/** Not for a list: each kind counts once for a person, and the first of it is kept. */
type Kept = Partial<Record<PageFailure, FailureMessage>>;

/** Over the game's own connection; undefined while there is none. */
let send: ((failure: FailureMessage) => void) | undefined;

const storeOf = (code: string): string => `cc.failed.${code}`;

function kept(code: string): Kept {
  try {
    return JSON.parse(read(tab, storeOf(code)) ?? "{}") as Kept;
  } catch {
    return {};
  }
}

export function reportFailure(kind: PageFailure, error?: unknown): void {
  try {
    const code = codeIn(window.location.href);
    if (!code) return;
    const all = kept(code);
    if (all[kind]) return;
    const words = error instanceof Error ? `${error.name}: ${error.message}` : error;
    const failure: FailureMessage = {
      type: "failure",
      id: [...crypto.getRandomValues(new Uint8Array(8))]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join(""),
      kind,
      version: versionOf(import.meta.env.VITE_VERSION),
      text: typeof words === "string" ? cleanWords(words) : "",
      place: error instanceof Error ? placesIn(error.stack ?? "") : "",
    };
    // Kept in the tab, for a page that has to be loaded again before it can say so.
    write(tab, storeOf(code), JSON.stringify({ ...all, [kind]: failure }));
    if (send) send(failure);
    else if (kind === "start") post(code, failure);
  } catch {
    // Then nobody hears of it.
  }
}

/** They may never get in, so not only once they are. */
function post(code: string, failure: FailureMessage): void {
  // As text: the browser then need not ask the server first.
  void fetch(`${gameServer().http}/sessions/${encodeURIComponent(code)}/failures`, {
    method: "POST",
    body: JSON.stringify(failure),
    keepalive: true,
  }).catch(() => {});
}

/**
 * The player has been let in, for the first time or again: what is kept is said once more. The server
 * counts each only once, so nothing is lost with a connection that was dying.
 */
export function failuresGoTo(way: (failure: FailureMessage) => void): void {
  send = way;
  const code = codeIn(window.location.href);
  if (code) for (const failure of Object.values(kept(code))) way(failure);
}
