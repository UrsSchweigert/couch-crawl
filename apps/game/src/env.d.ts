/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The account service's URL, in a build for a public site with booked links. */
  readonly VITE_ACCOUNT_URL?: string;
  /** "1": `?compressed` works in this build too (compressed.ts). */
  readonly VITE_COMPRESSED?: string;
}
