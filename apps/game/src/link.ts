/** What an invitation link carries. No DOM, so it is tested in Node. */

/** The code in the address, as it may have been typed or cut out of a sentence. */
export const codeIn = (address: string): string | undefined =>
  new URL(address).searchParams
    .get("code")
    ?.toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
