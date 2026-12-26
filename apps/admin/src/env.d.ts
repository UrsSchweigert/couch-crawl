/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The game server, such as `https://game.example.test`. Unset: port 8787 of the page's host. */
  readonly VITE_SERVER_URL?: string;
  /** The port of the server on the page's host, where it is not 8787. */
  readonly VITE_SERVER_PORT?: string;
  /** The account service. Unset: port 8788 of the page's host, for local use only. */
  readonly VITE_ACCOUNT_URL?: string;
  /** Its port on the page's host, where it is not 8788. */
  readonly VITE_ACCOUNT_PORT?: string;
  /** Where a phone finds the admin pages in development; 5174 unless set. */
  readonly VITE_ADMIN_PORT?: string;
  /** Where the connection test finds the game in development; 5173 unless set. */
  readonly VITE_GAME_PORT?: string;
  /** The function that starts the game server. Unset: the server is taken to be running. */
  readonly VITE_START_URL?: string;
}
