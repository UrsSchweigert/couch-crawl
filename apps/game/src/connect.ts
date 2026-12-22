/** Opens the online mode: joins the session in the page address, or creates one. */
import { mountControls } from "@couch-crawl/admin/panel";
import { webSocketTransport } from "@couch-crawl/protocol";
import { ClientNet } from "./netcode";

const SERVER_PORT = 8787;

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
  const response = await fetch(`http://${url.hostname}:${SERVER_PORT}/sessions`, {
    method: "POST",
  });
  if (!response.ok) throw new Error(`no session: ${response.status}`);
  const { code, adminKey } = (await response.json()) as { code: string; adminKey: string };
  // Whoever creates the session in the game leads it and gets the controls beside the game.
  try {
    localStorage.setItem(adminKeyName(code), adminKey);
  } catch {
    // Storage blocked: no panel.
  }
  url.searchParams.delete("online");
  url.searchParams.set("code", code);
  window.history.replaceState(null, "", url);
  return code;
}

export function connect(code: string): ClientNet {
  const host = `${window.location.hostname}:${SERVER_PORT}`;
  const socket = new WebSocket(`ws://${host}/s/${encodeURIComponent(code)}?role=client`);
  return new ClientNet(webSocketTransport(socket, "client"), () => performance.now());
}
