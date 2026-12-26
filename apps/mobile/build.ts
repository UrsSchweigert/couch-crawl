/** What the build puts into the app's page. */

/** What the app was built to talk to. */
export interface Servers {
  account: string;
  game: string;
}

/**
 * What the privacy text says about Stripe, without the way to pay there: the app offers none and
 * points to none (D16). It names the same data as the account page's paragraph.
 */
const STRIPE_IN_APP = `<p>If our website or our mail says that your invoice comes through Stripe (otherwise
Stripe gets nothing): Stripe Payments Europe, Limited, Dublin, writes the invoice and receives the
money for us. For that we give it your email address, whom the invoice goes to (company, address,
VAT ID, purchase order number), what was booked, the day and the amount (Art. 6(1)(b)). We get back
whether, when and how it was settled, Stripe's fee, and refunds. Stripe is also responsible itself
for some of this, such as preventing fraud, may handle data in the USA, and keeps invoices and
payments for as long as the law asks, also when you delete your account; see
<a href="https://stripe.com/privacy">Stripe's privacy policy</a>.</p>`;

/**
 * The privacy text of the account page, so that there is one. Its links become text: the app leads to
 * no page on the web (D16).
 */
export function privacyFrom(accountPage: string): string {
  const footer = /<footer class="legal panel">([\s\S]*?)<\/footer>/.exec(accountPage)?.[1];
  const text = /<details>[\s\S]*<\/details>/.exec(footer ?? "")?.[0];
  if (!text) throw new Error("account.html has no privacy text where the app looks for it");
  const stripe = /<p id="privacy-stripe">[\s\S]*?<\/p>/;
  if (!stripe.test(text)) throw new Error("account.html's privacy text has no Stripe paragraph");
  return text
    .replace(stripe, () => STRIPE_IN_APP)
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
