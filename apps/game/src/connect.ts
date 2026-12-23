/** Opens the online mode: joins the session in the page address, or creates one. */
import { gameServer } from "@couch-crawl/admin/config";
import { mountControls } from "@couch-crawl/admin/panel";
import { webSocketTransport } from "@couch-crawl/protocol";
import { startDay, startFloor, startPuzzle } from "./start";
import { ClientNet } from "./netcode";

/** True with `?online` or `?code=` in the address; otherwise the app runs in local mode. */
export function wantsOnline(): boolean {
  const params = new URL(window.location.href).searchParams;
  return params.has("online") || params.has("code");
}

const adminKeyName = (code: string): string => `cc.admin.${code}`;

/** Shows the host controls if this browser created the session. */
export function mountHostPanel(code: string): void {
  let key: string | null = null;
  try {
    key = localStorage.getItem(adminKeyName(code));
  } catch {
    // Storage blocked: no panel.
  }
  if (key === null) return;
  const panel = document.querySelector<HTMLDetailsElement>("#host")!;
  panel.hidden = false;
  mountControls(panel.querySelector<HTMLElement>(".controls")!, code, key, window.location.href);
}

/** Makes sure the address names a session, creating one if needed, and returns its code. */
export async function sessionFromAddress(): Promise<string> {
  const url = new URL(window.location.href);
  const existing = url.searchParams.get("code");
  if (existing !== null) return existing;
  const floor = startFloor();
  const from = new URLSearchParams();
  if (floor > 0) {
    from.set("floor", String(floor));
    from.set("puzzle", String(startPuzzle()));
  }
  if (import.meta.env.DEV && url.searchParams.has("day")) from.set("day", startDay());
  const response = await fetch(`${gameServer().http}/sessions?${from}`, { method: "POST" });
  if (!response.ok) throw new Error(`no session: ${response.status}`);
  const { code, adminKey } = (await response.json()) as { code: string; adminKey: string };
  // Whoever creates the session in the game leads it and gets the controls beside the game.
  try {
    localStorage.setItem(adminKeyName(code), adminKey);
  } catch {
    // Storage blocked: no panel.
  }
  url.searchParams.delete("online");
  url.searchParams.delete("floor");
  url.searchParams.delete("puzzle");
  url.searchParams.delete("day");
  url.searchParams.set("code", code);
  window.history.replaceState(null, "", url);
  return code;
}

/** How often a page that is waiting for its booked time asks again, at most. */
const ASK_AGAIN_MS = 30_000;

const ASK_MS = 5000;

/** Whether to join now, or when the booked session begins; undefined if there was no answer. */
async function startsAt(code: string): Promise<Date | "join" | undefined> {
  try {
    const response = await fetch(`${gameServer().http}/sessions/${encodeURIComponent(code)}`, {
      signal: AbortSignal.timeout(ASK_MS),
    });
    // No such session: the connection that follows says so.
    if (response.status === 404) return "join";
    if (!response.ok) return undefined;
    const { start } = (await response.json()) as { start?: unknown };
    return typeof start === "string" ? new Date(start) : "join";
  } catch {
    return undefined;
  }
}

/** Returns at once unless the link is booked for later; then it waits and says until when. */
export async function waitForStart(code: string): Promise<void> {
  const panel = document.querySelector<HTMLElement>("#waiting")!;
  let start: Date | undefined;
  for (;;) {
    const answer = await startsAt(code);
    if (answer === "join") break;
    start = answer ?? start;
    // No answer and never a start: go on and let the connection say what is wrong.
    if (!start) break;
    const when = start.toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short" });
    panel.querySelector("p")!.textContent =
      `Your session begins on ${when}. Leave this page open: it opens by itself.`;
    panel.hidden = false;
    const left = start.getTime() - Date.now();
    // At least a second: this computer's clock may be ahead.
    await new Promise((r) => setTimeout(r, Math.min(Math.max(left, 1000), ASK_AGAIN_MS)));
  }
  panel.hidden = true;
}

export function connect(code: string): ClientNet {
  const socket = new WebSocket(`${gameServer().ws}/s/${encodeURIComponent(code)}?role=client`);
  return new ClientNet(webSocketTransport(socket, "client"), () => performance.now());
}
