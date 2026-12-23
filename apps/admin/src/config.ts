/** Where the game server and the start function are: set when the web apps are built. */
const SERVER_PORT = 8787;

/** The server's HTTP and WebSocket origins; `configured` may be given as either. */
export function serverAddresses(
  configured: string | undefined,
  hostname: string,
  /** For a second set of servers beside the usual one, as in the voice test. */
  port: string | number = SERVER_PORT,
): { http: string; ws: string } {
  const http = (configured || `http://${hostname}:${port}`)
    .replace(/^ws/, "http")
    .replace(/\/+$/, "");
  return { http, ws: http.replace(/^http/, "ws") };
}

export const gameServer = (): { http: string; ws: string } =>
  serverAddresses(
    import.meta.env.VITE_SERVER_URL,
    window.location.hostname,
    import.meta.env.VITE_SERVER_PORT || undefined,
  );

/** The account service's origin: beside the page on port 8788 unless the build names another. */
export const accountServer = (): string =>
  serverAddresses(
    import.meta.env.VITE_ACCOUNT_URL,
    window.location.hostname,
    import.meta.env.VITE_ACCOUNT_PORT || 8788,
  ).http;

export const startUrl = (): string | undefined => import.meta.env.VITE_START_URL || undefined;

/** True when built for a public server, where creating a team session takes the key. */
export const isHosted = (): boolean =>
  Boolean(import.meta.env.VITE_SERVER_URL || import.meta.env.VITE_START_URL);
