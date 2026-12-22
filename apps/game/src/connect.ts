/** Opens the online mode: joins the session in the page address, or creates one. */
import { webSocketTransport } from "@couch-crawl/protocol";
import { ClientNet } from "./netcode";

const SERVER_PORT = 8787;

/** True with `?online` or `?code=` in the address; otherwise the app runs in local mode. */
export function wantsOnline(): boolean {
  const params = new URL(window.location.href).searchParams;
  return params.has("online") || params.has("code");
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
  const { code } = (await response.json()) as { code: string };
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
