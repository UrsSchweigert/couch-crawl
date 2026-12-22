/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The game server, such as `https://game.example.test`. Unset: port 8787 of the page's host. */
  readonly VITE_SERVER_URL?: string;
  /** The function that starts the game server. Unset: the server is taken to be running. */
  readonly VITE_START_URL?: string;
}
