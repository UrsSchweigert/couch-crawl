/** What an invitation link carries. No DOM, so it is tested in Node. */

/** The key in the host's own link. After the "#", so that no server on the way gets to see it. */
export const hostKeyIn = (address: string): string | undefined =>
  new URLSearchParams(new URL(address).hash.slice(1)).get("host") || undefined;

/** The link the players use: what is shown to be passed on must not make anybody the host. */
export const playersLink = (address: string): string => address.replace(/#.*$/, "");

/** The code in the address, as it may have been typed or cut out of a sentence. */
export const codeIn = (address: string): string | undefined =>
  new URL(address).searchParams
    .get("code")
    ?.toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
