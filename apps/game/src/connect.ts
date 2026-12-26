/** Opens the online mode: joins the session in the page address, or creates one. */
import { accountServer, gameServer, isHosted } from "@couch-crawl/admin/config";
import { SERVER_STARTS } from "@couch-crawl/admin/loading";
import { mountControls } from "@couch-crawl/admin/panel";
import {
  throughLimit,
  webSocketTransport,
  type AdminCommand,
  type Transport,
} from "@couch-crawl/protocol";
import { loading } from "./loadingScreen";
import { LOOKING } from "./loadingWords";
import { startDay, startFloor, startPuzzle } from "./start";
import { codeIn, playersLink } from "./link";
import { DEAD_LINKS, type DeadLink } from "./trouble";
import { untilOpen, type AccountAnswer, type ServerAnswer } from "./waiting";

/** True with `?online` or `?code=` in the address; otherwise the app runs in local mode. */
export function wantsOnline(): boolean {
  const params = new URL(window.location.href).searchParams;
  return params.has("online") || params.has("code");
}

const adminKeyName = (code: string): string => `cc.admin.${code}`;

/** Sends a command of the team lead; undefined where this browser does not lead the session. */
export let command: ((command: AdminCommand) => void) | undefined;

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
  const controls = panel.querySelector<HTMLElement>(".controls")!;
  command = mountControls(controls, code, key, playersLink(window.location.href));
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
  loading.hide();
  panel.hidden = false;
  return new Promise(() => {});
}

/**
 * Makes sure the address names a session and returns its code. Without one it makes a session,
 * which a public server does only for the owner: there it asks for a link instead.
 */
export async function sessionFromAddress(): Promise<string> {
  const url = new URL(window.location.href);
  const existing = codeIn(url.href);
  if (existing !== undefined) return existing;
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

/** Whether pictures are taken in the session, as the server last said to `askServer`. */
export let takesPictures = false;
/** Whether the shared link is switched off, from the same answer. */
export let personalOnly = false;

export async function askServer(code: string): Promise<ServerAnswer> {
  try {
    const response = await fetch(`${gameServer().http}/sessions/${encodeURIComponent(code)}`, {
      signal: AbortSignal.timeout(ASK_MS),
    });
    if (response.status === 404) return "none";
    if (!response.ok) return undefined;
    const { start, ended, pictures, personal } = (await response.json()) as Record<string, unknown>;
    if (ended === true) return "ended";
    takesPictures = pictures === true;
    personalOnly = personal === true;
    return typeof start === "string" ? new Date(start) : "join";
  } catch {
    return undefined;
  }
}

/** Undefined where the build names no account service. */
export function accountAsker(code: string): (() => Promise<AccountAnswer>) | undefined {
  if (!import.meta.env.VITE_ACCOUNT_URL && !import.meta.env.VITE_ACCOUNT_PORT) return undefined;
  return async () => {
    try {
      // A whole team opens its links at the same time.
      const response = await throughLimit(() =>
        fetch(`${accountServer()}/link/${encodeURIComponent(code)}`, {
          signal: AbortSignal.timeout(ASK_MS),
        }),
      );
      if (response.status === 404) {
        const { error } = (await response.json().catch(() => ({}))) as { error?: unknown };
        return DEAD_LINKS.find((why) => why === error) ?? ("not-found" satisfies DeadLink);
      }
      if (!response.ok) return undefined;
      const { start } = (await response.json()) as { start?: unknown };
      return typeof start === "string" ? new Date(start) : undefined;
    } catch {
      return undefined;
    }
  };
}

/**
 * Returns at once unless the link is booked for later or dead; then it waits and says what is the
 * matter. "ended": the session is over, and joining only shows how it went.
 */
export async function waitForStart(code: string): Promise<"join" | "ended"> {
  const panel = document.querySelector<HTMLElement>("#waiting")!;
  loading.say(LOOKING);
  const open = await untilOpen({
    server: () => askServer(code),
    account: accountAsker(code),
    show: (title, text) => {
      panel.querySelector("h1")!.textContent = title;
      panel.querySelector("p")!.textContent = text;
      loading.hide();
      panel.hidden = false;
    },
    starting: () => {
      panel.hidden = true;
      loading.say(SERVER_STARTS);
    },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: () => Date.now(),
  });
  panel.hidden = true;
  return open;
}

export function connection(code: string): Transport {
  const socket = new WebSocket(`${gameServer().ws}/s/${encodeURIComponent(code)}?role=client`);
  return webSocketTransport(socket, "client");
}
