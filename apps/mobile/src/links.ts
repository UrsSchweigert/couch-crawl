/**
 * The ways into the app and out of it. The app shows no prices and leads to no page with prices or a
 * checkout (D16), so whatever is not named here opens nothing.
 */

/** The site whose links open the app, once the two files of `association.ts` are on it. */
export const LINK_HOST = "wickwardens.com";
/** Only the links of sessions, as the mails have them. The account page shows prices: never that. */
export const LINK_PATH = "/play/";

/** The session's code of a link that opened the app; undefined for any other address. */
export function codeOf(link: string): string | undefined {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || url.host !== LINK_HOST) return undefined;
  if (url.pathname !== LINK_PATH && url.pathname !== `${LINK_PATH}index.html`) return undefined;
  const code = url.searchParams.get("code");
  return code && /^[A-Za-z0-9_-]{4,64}$/.test(code) ? code : undefined;
}

/** Whether a tap on a link may open it: a mail that the lead writes, or a page of the app itself. */
export function mayOpen(link: string, here: string): boolean {
  try {
    const url = new URL(link, here);
    const own = new URL(here);
    // `origin` is "null" for the scheme that iPhones have, so by its parts.
    const inside = url.protocol === own.protocol && url.host === own.host;
    return url.protocol === "mailto:" || (inside && /^\/(index\.html)?$/.test(url.pathname));
  } catch {
    return false;
  }
}
