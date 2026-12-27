/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The account service's URL, in a build for a public site with booked links. */
  readonly VITE_ACCOUNT_URL?: string;
  /** "1": the build uses the compressed art (vite.config.ts). */
  readonly VITE_COMPRESSED?: string;
  /** The release, such as "v0.1.32" (infra/aws/publish.sh), for reports of failures. */
  readonly VITE_VERSION?: string;
}
