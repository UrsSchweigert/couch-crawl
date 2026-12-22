/** Where the game server and the start function are: set when the web apps are built. */
const SERVER_PORT = 8787;

/** The server's HTTP and WebSocket origins; `configured` may be given as either. */
export function serverAddresses(
  configured: string | undefined,
  hostname: string,
): { http: string; ws: string } {
  const http = (configured || `http://${hostname}:${SERVER_PORT}`)
    .replace(/^ws/, "http")
    .replace(/\/+$/, "");
  return { http, ws: http.replace(/^http/, "ws") };
}

export const gameServer = (): { http: string; ws: string } =>
  serverAddresses(import.meta.env.VITE_SERVER_URL, window.location.hostname);

export const startUrl = (): string | undefined => import.meta.env.VITE_START_URL || undefined;

/** True when built for a public server, where creating a team session takes the key. */
export const isHosted = (): boolean =>
  Boolean(import.meta.env.VITE_SERVER_URL || import.meta.env.VITE_START_URL);
