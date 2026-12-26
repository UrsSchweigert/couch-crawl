/** What an invitation link carries. No DOM, so it is tested in Node. */
import { cleanName } from "@couch-crawl/protocol";

const afterHash = (address: string): URLSearchParams =>
  new URLSearchParams(new URL(address).hash.slice(1));

/** The key in the host's own link. After the "#", so that no server on the way gets to see it. */
export const hostKeyIn = (address: string): string | undefined =>
  afterHash(address).get("host") || undefined;

/** The seat of a personal link and the name it was sent to. The host's link has none. */
export function seatIn(address: string): { seat: string; name: string } | undefined {
  const seat = afterHash(address).get("seat");
  if (!seat || hostKeyIn(address) !== undefined) return undefined;
  return { seat, name: cleanName(afterHash(address).get("name") ?? "") };
}

/**
 * The link the players use: what is shown to be passed on must not make anybody the host or
 * somebody else, nor show them the frame times that somebody has asked for (`&figures`).
 */
export function playersLink(address: string): string {
  const url = new URL(address);
  url.hash = "";
  if (url.searchParams.has("figures")) url.searchParams.delete("figures");
  return url.href;
}

/** The code in the address, as it may have been typed or cut out of a sentence. */
export const codeIn = (address: string): string | undefined =>
  new URL(address).searchParams
    .get("code")
    ?.toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
