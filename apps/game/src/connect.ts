/** Opens the online mode: joins the session in the page address, or creates one. */
import { webSocketTransport } from "@couch-crawl/protocol";
import { ClientNet } from "./netcode";

const SERVER_PORT = 8787;

/** True with `?online` or `?code=` in the address; otherwise the app runs in local mode. */
export function wantsOnline(): boolean {
  const params = new URL(window.location.href).searchParams;
  return params.has("online") || params.has("code");
}

export async function connectFromAddress(): Promise<ClientNet> {
  const url = new URL(window.location.href);
  let code = url.searchParams.get("code");

  const host = `${url.hostname}:${SERVER_PORT}`;
  if (code === null) {
    const response = await fetch(`http://${host}/sessions`, { method: "POST" });
    if (!response.ok) throw new Error(`no session: ${response.status}`);
    code = ((await response.json()) as { code: string }).code;
    url.searchParams.delete("online");
    url.searchParams.set("code", code);
    window.history.replaceState(null, "", url);
  }
  const socket = new WebSocket(`ws://${host}/s/${encodeURIComponent(code)}?role=client`);
  return new ClientNet(webSocketTransport(socket, "client"), () => performance.now());
}
