/**
 * What Stripe says of invoices and payments, in the operator panel: in the lines of the bookings,
 * under them, and as sums by month above the table. Hidden while payments are not Stripe's. The
 * words are functions without DOM, for the tests.
 */
import { ApiError } from "../account/api";
import { byId, element } from "../account/ui";
import { momentText } from "../account/words";
import type { Bill, OperatorApi, OperatorBooking, StripeMonth, StripeView } from "./api";
import type { Panel } from "./panel";
import { shortDay } from "./table";

export const cents = (amount: number): string =>
  `${(amount / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;

const METHODS: Record<string, string> = {
  card: "Card",
  customer_balance: "Bank transfer",
  sepa_debit: "SEPA direct debit",
  paypal: "PayPal",
  link: "Link",
  outside: "Marked as paid in Stripe",
};
export const methodName = (method: string): string =>
  METHODS[method] ?? (method.charAt(0).toUpperCase() + method.slice(1)).replace(/_/g, " ");

const STATES: Record<Bill["state"], string> = {
  making: "Being made",
  open: "Open",
  overdue: "Overdue",
  paid: "Paid",
  uncollectible: "Uncollectible",
  void: "Void",
};
export function stateName({ state, cents: all, refunded = 0, dispute }: Bill): string {
  if (state !== "paid") return STATES[state];
  if (dispute && dispute !== "won") return "Paid, disputed";
  return refunded === 0 ? "Paid" : refunded >= all ? "Refunded" : "Partly refunded";
}

const PROBLEMS: Record<string, string> = {
  "no-key":
    "The key of Stripe could not be read. Run infra/aws/setup_stripe.py --check on your computer.",
  "not-a-test-key": "The stored key is not one of Stripe's test mode, so nothing is sent.",
  "not-a-live-key": "The stored key is not one of Stripe's live mode, so nothing is sent.",
  "live-mode": "Stripe answered from live mode, which is not switched on here.",
  "test-mode": "Stripe answered from its test mode, though payments are live here.",
  "no-settings": 'Fill in the settings, "Invoice details": name, address and tax number.',
  "no-billing": "The booking has no invoice address. Cancel it and ask for a new request.",
  "no-answer": "Stripe did not answer.",
  "wrong-amount": "The draft at Stripe has another amount than the booking. Delete that draft.",
  "changed-amount":
    "The invoice at Stripe has another amount than the booking, so no link was released.",
  "no-page": "Stripe gave no page to pay on. Look at the invoice in Stripe.",
};
/** What is wrong or to be done; the most pressing first. */
export function warningsOf(bill: Bill): string[] {
  const { problem, came, dispute, otherDay, ending, state, stillBooked, twice } = bill;
  const words: string[] = [];
  if (came === "refund" && !bill.refunded) {
    words.push("Paid, but there is nothing it pays for any more: pay it back in Stripe.");
  }
  if (dispute && dispute !== "won") {
    words.push(`The payer's bank disputes it (${dispute.replace(/_/g, " ")}): answer in Stripe.`);
  }
  if (stillBooked) {
    words.push(
      "Money went back or is disputed, but the session is still booked. If you cancel it, or the " +
        'team lead does in time, they get a credit as well: take that back under "Credits".',
    );
  }
  if (twice) {
    words.push(
      "More money went back than was due, and what was paid is there as a credit too: take that " +
        'back under "Credits".',
    );
  }
  if (problem) {
    const again = state === "making" || ending ? " It is tried again by itself." : "";
    words.push((PROBLEMS[problem] ?? `Stripe refused it (${problem}).`) + again);
  }
  if (ending && !problem) words.push("It is being voided: what it asks for has changed.");
  if (otherDay) {
    words.push("The session is on another day now than this invoice says. Ask your tax adviser.");
  }
  if (came === "credit") {
    words.push("Paid after the booking had fallen through: the team lead got it as credit.");
  }
  return words;
}

/** Everything about it on lines of a list: what it is, and what Stripe says. */
export function factsOf(bill: Bill): [name: string, value: string][] {
  const { cents: all, issued, due, paid, method, refunded, credited, taken, fee, left } = bill;
  const facts: [string, string | undefined][] = [
    ["Amount", cents(all)],
    ["State", stateName(bill)],
    ["Issued", issued && momentText(issued)],
    ["Due", bill.state === "void" ? undefined : momentText(due)],
    ["Paid", paid && momentText(paid)],
    ["Paid by", method && methodName(method)],
    ["Refunded", refunded ? cents(refunded) : undefined],
    ["Credit notes", credited ? cents(credited) : undefined],
    ["Taken back by the bank", taken ? cents(taken) : undefined],
    ["Stripe's fee", paid && (fee === undefined ? "Not known yet" : cents(fee))],
    ["Left", left === undefined ? undefined : cents(left)],
    ["Asked of Stripe", bill.fetched && momentText(bill.fetched)],
  ];
  return facts.filter((fact): fact is [string, string] => !!fact[1]);
}

/** Two short lines under "Payment" in the table. */
export function shortFacts(bill: Bill): string[] {
  const { state, paid, due, method, fee, left } = bill;
  if (state === "paid") {
    return [
      [paid && shortDay(paid), method && methodName(method)].filter(Boolean).join(", "),
      fee === undefined ? "Fee not known yet" : `Fee ${cents(fee)}, left ${cents(left ?? 0)}`,
    ];
  }
  return state === "open" || state === "overdue" ? [`Due ${shortDay(due)}`] : [];
}

/** The bill of a booking that counts: the newest that is not void, or else the newest. */
export const billOf = (bills: readonly Bill[], booking: string): Bill | undefined => {
  const own = bills.filter((bill) => bill.booking === booking);
  return own.find(({ state }) => state !== "void") ?? own[0];
};

export const monthName = (month: string): string =>
  new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

/** One line of the sums, as the columns of the table have it. */
export const monthCells = (sums: StripeMonth): string[] => [
  monthName(sums.month),
  `${cents(sums.issued.cents)} (${sums.issued.n})`,
  `${cents(sums.open.cents)} (${sums.open.n})`,
  `${cents(sums.paid.cents)} (${sums.paid.n})`,
  cents(sums.back),
  cents(sums.fee) + (sums.unknown > 0 ? `, ${sums.unknown} not known yet` : ""),
  cents(sums.left),
];

/** Beside the title: whether this is about money. */
export const modeText = (mode: StripeView["mode"]): string =>
  mode === "live" ? "Live: real money" : "Test mode: no real money";

const NEWEST_MONTHS = 3;

export function stripePanel(api: OperatorApi, panel: Panel, reload: () => Promise<void>) {
  const section = byId("stripe");
  let view: StripeView | undefined;
  let shown = "";
  /** The service of before knows no Stripe: it is not asked again until the page is loaded anew. */
  let unknown = false;
  let allMonths = false;

  function render(): void {
    const on = !!view;
    section.hidden = !on;
    // Our own invoicing: what is of no use once Stripe writes the invoices.
    for (const node of document.querySelectorAll<HTMLElement>("[data-own-invoices]")) {
      node.hidden = on;
    }
    for (const node of document.querySelectorAll<HTMLElement>("[data-stripe]")) node.hidden = !on;
    byId("credit-mode").hidden = view?.mode !== "test";
    if (!view) return;
    const { months, bills, fetched, mode } = view;
    byId("stripe-mode").textContent = modeText(mode);
    byId("stripe-mode").classList.toggle("live", mode === "live");
    byId("stripe-months").replaceChildren(
      ...months.slice(0, allMonths ? undefined : NEWEST_MONTHS).map((sums) => {
        const row = element("tr");
        const [name = "", ...cells] = monthCells(sums);
        const head = element("th", name);
        head.scope = "row";
        row.append(head, ...cells.map((text) => element("td", text)));
        return row;
      }),
    );
    byId("stripe-sums").hidden = months.length === 0;
    byId("stripe-none").hidden = months.length > 0;
    byId("stripe-more").hidden = allMonths || months.length <= NEWEST_MONTHS;
    byId("stripe-fetched").textContent = fetched
      ? `Last asked ${momentText(fetched)}.`
      : "Not asked yet.";
    const needed = bills.filter((b) => warningsOf(b).length > 0 && b.came !== "credit").length;
    byId("stripe-warning").textContent =
      needed === 0 ? "" : `${needed} ${needed === 1 ? "invoice needs" : "invoices need"} a look`;
    // One whose booking is gone has no line in the table.
    const lost = bills.filter(({ came, refunded }) => came === "refund" && !refunded);
    byId("stripe-lost").replaceChildren(...lost.map((bill) => card(bill)));
  }

  function outside(text: string, href: string, title: string): HTMLAnchorElement {
    const anchor = element("a", text);
    anchor.href = href;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.title = title;
    return anchor;
  }
  function linksOf({ id, pdf, dashboard }: Bill): HTMLAnchorElement[] {
    const links: HTMLAnchorElement[] = [];
    if (pdf) links.push(outside("PDF", pdf, "The invoice, from Stripe"));
    if (dashboard) links.push(outside("Stripe", dashboard, "This invoice in Stripe's dashboard"));
    for (const link of links) link.dataset.key = `${link.textContent}:${id}`;
    return links;
  }

  function card(bill: Bill): HTMLLIElement {
    const item = element("li");
    const facts = element("dl", "", "facts");
    for (const [name, value] of factsOf(bill)) {
      const pair = element("div");
      pair.append(element("dt", name), element("dd", value));
      facts.append(pair);
    }
    item.append(element("h3", bill.number ?? "Not at Stripe yet"));
    item.append(...warningsOf(bill).map((text) => element("p", text, "warn")), facts);
    const links = element("p", "", "links");
    links.append(...linksOf(bill));
    if (links.childElementCount > 0) item.append(links);
    return item;
  }

  async function fetchAgain(button: HTMLButtonElement, booking?: string): Promise<void> {
    await panel.act(button, async () => {
      const still = panel.still();
      const { more } = await api.fetchStripe(booking);
      if (!still()) return;
      await reload();
      panel.say(more > 0 ? `Fetched. ${more} are left: press again.` : "Fetched from Stripe.");
    });
  }

  const all = byId<HTMLButtonElement>("stripe-fetch");
  all.onclick = () => void fetchAgain(all);
  byId("stripe-more").onclick = () => {
    allMonths = true;
    render();
  };

  return {
    get on(): boolean {
      return !!view;
    },
    async load(): Promise<void> {
      if (unknown) return;
      const still = panel.still();
      let found: StripeView | undefined;
      try {
        found = (await api.stripe()).stripe;
      } catch (error) {
        if (!(error instanceof ApiError) || error.reason !== "not-found") throw error;
        unknown = true;
      }
      if (!still()) return;
      view = found;
      const now = JSON.stringify(found ?? null);
      if (now === shown) return;
      shown = now;
      render();
      panel.changed();
    },
    of: (booking: string): Bill | undefined => billOf(view?.bills ?? [], booking),
    /** All that is known of a booking's bills, under its line. */
    section(booking: OperatorBooking, title: string): HTMLElement {
      const part = element("section", "", "invoices");
      part.setAttribute("aria-label", title);
      const list = element("ul", "", "plain cards");
      const own = view?.bills.filter((bill) => bill.booking === booking.id) ?? [];
      list.append(...own.map(card));
      const again = element("button", "Fetch again");
      again.type = "button";
      again.dataset.key = `fetch:${booking.id}`;
      again.title = "Ask Stripe how these stand";
      again.onclick = () => void fetchAgain(again, booking.id);
      part.append(element("h3", "Invoices at Stripe"), list, again);
      return part;
    },
    links: linksOf,
    forget(): void {
      view = undefined;
      shown = "";
      allMonths = false;
      byId("stripe-months").replaceChildren();
      byId("stripe-lost").replaceChildren();
      render();
    },
  };
}
