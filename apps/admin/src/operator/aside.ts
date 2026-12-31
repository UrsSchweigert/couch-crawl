/**
 * What was paid, credited and owed while Stripe was in its test mode, once payments are live: none
 * of it is money (docs/specs/stripe.md, "Test data once it is live"). Above the table, because the
 * operator decides what happens to sessions that nobody has paid for. The words are functions
 * without DOM, for the tests.
 */
import { EARLY_MINUTES } from "@couch-crawl/protocol";
import { byId, element } from "../account/ui";
import { PRODUCT_NAMES, centsText, timeRange } from "../account/words";
import type { Aside, OperatorBooking } from "./api";

export const TRIED: Record<NonNullable<OperatorBooking["tried"]>[number], string> = {
  card: "test card",
  credit: "credit from the test time",
  hand: "marked as paid by hand",
};
export const triedText = (tried: NonNullable<OperatorBooking["tried"]>): string =>
  tried.map((by) => TRIED[by]).join(" and ");

/** Sessions still to come, or running, that count as paid or confirmed by the test mode alone. */
export const triedOf = (bookings: readonly OperatorBooking[]): OperatorBooking[] =>
  bookings
    .filter((b) => b.tried && ["requested", "awaiting-payment", "booked"].includes(b.state))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

/** What it is, and what the operator can do. */
export function sessionLines({ state, tried = [] }: OperatorBooking): string[] {
  const how = triedText(tried);
  const hand = tried.includes("hand") ? ["If real money did come for it, leave it as it is."] : [];
  if (state === "booked") {
    return [
      `Not really paid: ${how}.`,
      `It stays confirmed, and its link opens ${EARLY_MINUTES} minutes before the start. Cancel it in the table if it is not ` +
        "to take place: nothing comes back, and the team lead gets a mail.",
      ...hand,
    ];
  }
  const was = tried.length > 0 ? `What was paid for it does not count: ${how}.` : "";
  const now =
    state === "requested"
      ? "It waits for you. Once you confirm it, a real invoice goes out."
      : "A real invoice is out for it, and it is not paid yet.";
  return [was, now].filter(Boolean);
}

export const creditLine = ({ email, product, n, gifts }: Aside["credits"][number]): string =>
  `${email}: ${n} × ${PRODUCT_NAMES[product]}${gifts > 0 ? `, ${gifts === n ? "given by you" : `${gifts} of them given by you`}` : ""}.`;

export const refundLine = ({ email, cents, hand }: Aside["refunds"][number]): string =>
  `${email}: ${centsText(cents)}. ` +
  (hand
    ? "It was marked as paid by hand. Only if real money came for it, send that back yourself."
    : "Nothing is to be sent: it was paid by test card.");

const many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
/** The line that is always seen; nothing if there is nothing. */
export const asideTitle = (sessions: number, credits: number, refunds: number): string => {
  const parts = [
    sessions > 0 ? many(sessions, "session") : "",
    credits > 0 ? many(credits, "credit") : "",
    refunds > 0 ? many(refunds, "refund") : "",
  ].filter(Boolean);
  return parts.length > 0 ? `From the test time, not real money: ${parts.join(", ")}` : "";
};

export function asidePanel() {
  const part = byId<HTMLDetailsElement>("aside");
  const summary = part.querySelector("summary")!;
  const list = part.querySelector("div")!;
  let shown = "";

  function group(title: string, about: string, items: HTMLLIElement[]): Node[] {
    if (items.length === 0) return [];
    const all = element("ul", "", "plain cards");
    all.append(...items);
    return [element("h3", title), ...(about ? [element("p", about)] : []), all];
  }

  return {
    show(bookings: readonly OperatorBooking[], aside: Aside | undefined): void {
      const { credits = [], refunds = [] } = aside ?? {};
      const sessions = triedOf(bookings);
      const now = JSON.stringify([sessions, credits, refunds]);
      if (now === shown) return;
      // Open at first if there is something to decide; then as the operator leaves it.
      if (!shown) part.open = sessions.length > 0;
      shown = now;
      const title = asideTitle(
        sessions.length,
        credits.reduce((sum, { n }) => sum + n, 0),
        refunds.length,
      );
      part.hidden = !title;
      summary.textContent = title;
      list.replaceChildren(
        ...group(
          "Sessions",
          "",
          sessions.map((booking) => {
            const item = element("li");
            item.append(
              element("h4", `${timeRange(booking)}, ${booking.email}`),
              ...sessionLines(booking).map((text) => element("p", text)),
            );
            return item;
          }),
        ),
        ...group(
          "Credits",
          'Nothing can be paid with these any more. Give those you want to honour again, under "Credits" in the settings.',
          credits.map((credit) => element("li", creditLine(credit))),
        ),
        ...group(
          "Refunds that were due",
          "",
          refunds.map((refund) => element("li", refundLine(refund))),
        ),
      );
    },
    forget(): void {
      shown = "";
      part.hidden = true;
      part.open = false;
      summary.textContent = "";
      list.replaceChildren();
    },
  };
}
