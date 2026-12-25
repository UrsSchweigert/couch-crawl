/** What the build puts into the app's page. */

/** What the app was built to talk to. */
export interface Servers {
  account: string;
  game: string;
}

/**
 * The privacy text of the account page, so that there is one. Its links become text: the app leads to
 * no page on the web (D16).
 */
export function privacyFrom(accountPage: string): string {
  const footer = /<footer class="legal all">([\s\S]*?)<\/footer>/.exec(accountPage)?.[1];
  const text = /<details>[\s\S]*<\/details>/.exec(footer ?? "")?.[0];
  if (!text) throw new Error("account.html has no privacy text where the app looks for it");
  return text
    .replace(
      /<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g,
      (_, href: string, words: string) => `${words} (${href.replace(/^(https:\/\/|mailto:)/, "")})`,
    )
    .replace(
      /<\/summary>/,
      "</summary>\n<p>In this app, what is said about your browser holds for the app on this phone.</p>",
    );
}

/** The app reaches its two servers and nothing else. */
export function policy({ account, game }: Servers): string {
  const socket = game.replace(/^http/, "ws");
  return [
    `connect-src 'self' ${account} ${game} ${socket}`,
    "img-src 'self' blob: data:",
    "frame-src 'none'",
    "object-src 'none'",
    "form-action 'none'",
  ].join("; ");
}

/** Both, as origins over https. Local servers are for `vite build --mode test` only. */
export function serversFrom(env: Record<string, string | undefined>, local: boolean): Servers {
  const origin = (name: string, port: number): string => {
    const given = env[name];
    if (!given) {
      if (local) return `http://localhost:${port}`;
      throw new Error(`${name} is not set: the app has to know its servers when it is built`);
    }
    const url = new URL(given);
    if (url.protocol !== "https:" && !local) throw new Error(`${name} has to begin with https://`);
    return url.origin;
  };
  return { account: origin("VITE_ACCOUNT_URL", 8788), game: origin("VITE_SERVER_URL", 8787) };
}
