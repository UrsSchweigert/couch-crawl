/** Opens the online mode: joins the session in the page address, or creates one. */
import { accountServer, gameServer, isHosted } from "@couch-crawl/admin/config";
import { mountControls } from "@couch-crawl/admin/panel";
import { webSocketTransport } from "@couch-crawl/protocol";
import { startDay, startFloor, startPuzzle } from "./start";
import { ClientNet } from "./netcode";
import { untilOpen, type AccountAnswer, type ServerAnswer } from "./waiting";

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

/**
 * Says that the game opens with a link, and where a team lead gets one. For good: another address
 * has to be opened.
 */
function askForLink(): Promise<never> {
  const panel = document.querySelector<HTMLElement>("#no-link")!;
  // Only a public site has the account page beside the game.
  panel.querySelector<HTMLElement>(".lead")!.hidden = !(
    isHosted() && import.meta.env.VITE_ACCOUNT_URL
  );
  panel.hidden = false;
  return new Promise(() => {});
}

/**
 * Makes sure the address names a session and returns its code. Without one it makes a session,
 * which a public server does only for the owner: there it asks for a link instead.
 */
export async function sessionFromAddress(): Promise<string> {
  const url = new URL(window.location.href);
  const existing = url.searchParams.get("code");
  if (existing !== null) return existing;
  // Not even asked: the server is mostly asleep.
  if (isHosted()) return askForLink();
  const floor = startFloor();
  const from = new URLSearchParams();
  if (floor > 0) {
    from.set("floor", String(floor));
    from.set("puzzle", String(startPuzzle()));
  }
  if (import.meta.env.DEV && url.searchParams.has("day")) from.set("day", startDay());
  const response = await fetch(`${gameServer().http}/sessions?${from}`, { method: "POST" });
  if (response.status === 403) return askForLink();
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

const ASK_MS = 5000;

async function askServer(code: string): Promise<ServerAnswer> {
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

async function askAccount(code: string): Promise<AccountAnswer> {
  try {
    const response = await fetch(`${accountServer()}/link/${encodeURIComponent(code)}`, {
      signal: AbortSignal.timeout(ASK_MS),
    });
    if (response.status === 404) return "dead";
    if (!response.ok) return undefined;
    const { start } = (await response.json()) as { start?: unknown };
    return typeof start === "string" ? new Date(start) : undefined;
  } catch {
    return undefined;
  }
}

/** Returns at once unless the link is booked for later; then it waits and says until when. */
export async function waitForStart(code: string): Promise<void> {
  const panel = document.querySelector<HTMLElement>("#waiting")!;
  await untilOpen({
    server: () => askServer(code),
    account: import.meta.env.VITE_ACCOUNT_URL ? () => askAccount(code) : undefined,
    show: (title, text) => {
      panel.querySelector("h1")!.textContent = title;
      panel.querySelector("p")!.textContent = text;
      panel.hidden = false;
    },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: () => Date.now(),
  });
  panel.hidden = true;
}

export function connect(code: string): ClientNet {
  const socket = new WebSocket(`${gameServer().ws}/s/${encodeURIComponent(code)}?role=client`);
  return new ClientNet(webSocketTransport(socket, "client"), () => performance.now());
}
