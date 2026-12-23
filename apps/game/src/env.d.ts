/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The account service's URL, in a build for a public site with booked links. */
  readonly VITE_ACCOUNT_URL?: string;
  /** "1": the build uses the compressed art (vite.config.ts). */
  readonly VITE_COMPRESSED?: string;
}
