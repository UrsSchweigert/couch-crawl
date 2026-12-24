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

/**
 * The newer address of the public site, whose game server has a name of its own there. The pages at
 * the older address keep the name of the build, so both work, whichever the owner has switched to.
 */
export const NEW_SITE = "wickwardens.com";

/** The game server's address for a page at `hostname`; `built` is the one the build names. */
export const serverFor = (built: string | undefined, hostname: string): string | undefined =>
  built && hostname === NEW_SITE ? `https://game.${NEW_SITE}` : built;

export const gameServer = (): { http: string; ws: string } =>
  serverAddresses(
    serverFor(import.meta.env.VITE_SERVER_URL, window.location.hostname),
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
