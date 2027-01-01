/**
 * The table of bookings: one line for each session with all that is known of it and all that can
 * be done. What needs more room opens under the line. Everything from the server goes in as text.
 */
import { byId, confirmer, element } from "../account/ui";
import {
  bookingName,
  discountText,
  euros,
  germanDay,
  isLive,
  stepText,
  stepTime,
  timeRange,
} from "../account/words";
import type { TestSession } from "../account/api";
import type { Aside, Alert, OperatorApi, OperatorBooking, Refund } from "./api";
import type { invoicePanel } from "./invoices";
import { mailPanel } from "./mails";
import type { Panel } from "./panel";
import { shortFacts, stateName, warningsOf, type stripePanel } from "./stripe";
import {
  COLUMNS,
  PARTS,
  PART_NAMES,
  arrange,
  lineOf,
  nextOrder,
  shortTime,
  type Column,
  type Order,
  type Part,
} from "./table";

export interface TableParts {
  invoicing: ReturnType<typeof invoicePanel>;
  /** Payments and invoices at Stripe, where these are Stripe's. */
  stripe: ReturnType<typeof stripePanel>;
  /** The pictures of a session and the thank-you mail. */
  pictures(booking: OperatorBooking): void;
  credits(email: string): void;
  /** The test sessions come with the bookings, and are shown elsewhere. */
  tests(found: TestSession[] | undefined): void;
  /** So does the money that is due. */
  refunds(found: Refund[] | undefined): void;
  alerts(found: Alert[] | undefined): void;
  /** All of them: some need a look (`looks.ts`). */
  looks(bookings: OperatorBooking[]): void;
  /** So does how many mails to the public address wait. */
  talks(found: { waiting: number } | undefined): void;
  /** What is left of the test mode (`aside.ts`). */
  aside(bookings: OperatorBooking[], aside: Aside | undefined): void;
}

/** What can be open under a line. */
type Section = "move" | "paid" | "history" | "stripe" | "invoice" | "sent" | "received";
const SECTIONS: Section[] = ["move", "paid", "history", "stripe", "invoice", "sent", "received"];

const EMPTY: Record<Part, string> = {
  future: "No request and no booking.",
  ongoing: "No session is running.",
  archived: "Nothing yet.",
};

/** A time field takes local time without a zone. */
function localValue(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const movable = (booking: OperatorBooking): boolean =>
  isLive(booking) && Date.now() < Date.parse(booking.start);

export function bookingTable(api: OperatorApi, panel: Panel, parts: TableParts) {
  const { invoicing, stripe } = parts;
  /** Of our own or at Stripe: what the column "Invoice" is sorted and searched by. */
  const numberOf = (id: string): { number: string } | undefined => {
    const number = stripe.of(id)?.number ?? invoicing.of(id)?.number;
    return number === undefined ? undefined : { number };
  };
  const table = byId("bookings");
  const search = byId<HTMLInputElement>("search");
  const waiting = byId("waiting");
  const confirm = confirmer(() => render());
  const mails = mailPanel(api, panel);

  let bookings: OperatorBooking[] = [];
  let receiving = false;
  let order: Order | undefined;
  let archiveOpen = false;
  /** `<section>:<booking>` of all that is open. */
  const open = new Set<string>();
  /** The booking that is being given a new time, and what stands in its field. */
  let moving: { id: string; value: string } | undefined;
  /** The booking that is being marked as paid, and the day in its field. */
  let paying: { id: string; day: string } | undefined;
  /** Of the bookings only the newest answer counts. */
  let loads = 0;
  let listed = "";

  /** `key`: the same after the table is drawn again, so that the keyboard stays where it was. */
  function button(label: string, key: string, title: string, work?: () => void): HTMLButtonElement {
    const node = element("button", label);
    node.type = "button";
    node.dataset.key = key;
    node.title = title;
    if (work) node.onclick = work;
    return node;
  }

  function copyButton(label: string, key: string, title: string, text: string): HTMLButtonElement {
    return button(label, key, title, () => {
      void navigator.clipboard.writeText(text).then(
        () => panel.say("Link copied."),
        () => panel.say(`The browser did not let it be copied: ${text}`),
      );
    });
  }

  /** One tap, or two, on a booking; then the list is loaded again. */
  function answer(
    { id }: OperatorBooking,
    label: string,
    title: string,
    work: () => Promise<{ state: string }>,
    { twice = true, done = "" } = {},
  ): HTMLButtonElement {
    const node = button(label, `${label}:${id}`, title);
    const run = (): void =>
      void panel.act(node, async () => {
        const still = panel.still();
        const { state } = await work();
        if (!still()) return;
        if (moving?.id === id) moving = undefined;
        if (paying?.id === id) paying = undefined;
        await load();
        await invoicing.refresh();
        const next = state === "awaiting-payment" ? " It awaits payment." : "";
        panel.say(`${done}${next} The team lead got a mail.`);
      });
    if (twice) confirm.twice(node, `${label}:${id}`, label, run);
    else node.onclick = run;
    return node;
  }

  /** Opens and closes a part under the line. */
  function toggle(id: string, section: Section, label: string, title: string): HTMLButtonElement {
    const key = `${section}:${id}`;
    const node = button(label, key, title, () => {
      if (open.delete(key)) mails.stale(id);
      else open.add(key);
      render();
    });
    node.className = "fold";
    node.setAttribute("aria-expanded", String(open.has(key)));
    return node;
  }

  function actsOf(booking: OperatorBooking): HTMLElement {
    const { id, state, email } = booking;
    const acts = element("div", "", "acts");
    if (state === "requested") {
      acts.append(
        answer(booking, "Confirm", "Confirm this request", () => api.confirm(id), {
          twice: false,
          done: "Confirmed.",
        }),
        answer(booking, "Decline", "Decline this request", () => api.decline(id), {
          done: "Declined.",
        }),
      );
    }
    const byHand = !stripe.on || booking.byHand;
    if (state === "awaiting-payment" && byHand && paying?.id !== id) {
      acts.append(
        button("Mark as paid", `paid:${id}`, "The money is there", () => {
          paying = { id, day: germanDay(Date.now()) };
          panel.say("");
          render();
          table.querySelector<HTMLInputElement>("form input[type=date]")?.focus();
        }),
      );
    }
    // What the lead cancelled too late stays paid, so it can still be billed.
    const kept = state === "cancelled" && booking.late;
    const billable = booking.size && (state === "awaiting-payment" || state === "booked" || kept);
    if (billable && !stripe.on && !invoicing.of(id)) {
      const bill = () => invoicing.open(booking);
      acts.append(button("Invoice", `bill:${id}`, "Preview and send an invoice", bill));
    }
    if (booking.hostLink) {
      const title = "Copy the link that opens the session as its host. Do not pass it on";
      acts.append(copyButton("Host link", `host:${id}`, title, booking.hostLink));
    }
    if (movable(booking) && moving?.id !== id) {
      acts.append(
        button("Move", `change:${id}`, "Give it another time", () => {
          moving = { id, value: localValue(booking.start) };
          panel.say("");
          render();
          table.querySelector<HTMLInputElement>("form input")?.focus();
        }),
      );
    }
    if (isLive(booking)) {
      const what = state === "booked" ? "booking" : "request";
      const instead = booking.cancelTimes ? ". The team lead can have it as money instead" : "";
      const back = `. What was paid comes back as credit, however late it is${instead}`;
      const title = `Cancel this ${what}${booking.size ? back : ""}`;
      acts.append(
        answer(booking, "Cancel", title, () => api.cancelAny(id), {
          done: "Cancelled.",
        }),
      );
    }
    const count = booking.pictures?.list.length ?? 0;
    if (count > 0) {
      const title = "Look at the pictures and send the thank-you mail";
      const look = () => parts.pictures(booking);
      acts.append(button(`Pictures (${count})`, `pictures:${id}`, title, look));
    }
    const give = () => parts.credits(email);
    acts.append(button("Credits", `credits:${id}`, "Give or take back credits", give));
    return acts;
  }

  function linkOf({ id, link }: OperatorBooking): Node[] {
    if (!link) return [];
    const anchor = element("a", new URL(link).searchParams.get("code") ?? "Open");
    anchor.href = link;
    anchor.target = "_blank";
    anchor.rel = "noopener";
    anchor.title = "Open the session's link";
    anchor.dataset.key = `link:${id}`;
    return [anchor, copyButton("Copy", `copy:${id}`, "Copy the session's link", link)];
  }

  function stateOf(booking: OperatorBooking, words: string): Node[] {
    const { id, pictures, look } = booking;
    const nodes: Node[] = [toggle(id, "history", words, "What happened to it, and when")];
    if (look) nodes.push(element("small", "Look at this", "warn"));
    if (pictures?.thanked) {
      const text = pictures.unsure ? "Thank-you mail: unknown" : "Thank-you mail sent";
      const note = element("small", text);
      if (pictures.unsure) {
        note.title = "It is not known whether the mail went out. It is not sent again.";
      }
      nodes.push(note);
    }
    return nodes;
  }

  function invoiceOf({ id, byHand }: OperatorBooking): Node[] {
    const bill = stripe.of(id);
    const [newest] = invoicing.all(id);
    const nodes: Node[] = [];
    if (bill) {
      const title = "Amount, dates, fee and what is left; ask Stripe again";
      nodes.push(toggle(id, "stripe", bill.number ?? "Being made", title));
      const links = element("small", "", "links");
      links.append(...stripe.links(bill));
      nodes.push(links);
    }
    if (!newest) return nodes;
    nodes.push(toggle(id, "invoice", newest.number, "The PDF, sending it again, the cancellation"));
    if (invoicing.all(id).some((i) => i.needsCancellation)) {
      const owed = element("small", "Cancellation owed", "warn");
      if (byHand && stripe.on) {
        owed.title =
          "Once it is cancelled, Stripe writes the new invoice and the team lead is told.";
      }
      nodes.push(owed);
    } else if (!newest.sent) nodes.push(element("small", "Not sent", "warn"));
    else if (newest.cancels) nodes.push(element("small", "Cancellation"));
    return nodes;
  }

  /** In the words of the booking, and under them those of Stripe. */
  function paymentOf(booking: OperatorBooking, words: string): (Node | string)[] {
    const { id, refund, discount } = booking;
    const bill = stripe.of(id);
    const off = discountText(booking) ? [element("small", `${discount!.percent}% discount`)] : [];
    for (const note of off) note.title = discountText(booking);
    if (!bill) return [words, ...off];
    const warnings = warningsOf(bill);
    const notes = shortFacts(bill).map((text) => element("small", text));
    const state = stateName(bill);
    if (!["Paid", "Open", "Being made"].includes(state)) {
      notes.unshift(element("small", state, state === "Void" ? "" : "warn"));
    }
    if (warnings.length > 0) {
      const note = element("small", "Needs a look", "warn");
      note.title = warnings.join("\n");
      notes.push(note);
    }
    return [
      `${words}${bill.state === "paid" && !refund ? ` ${euros(bill.cents / 100)}` : ""}`.trim(),
      ...off,
      ...notes,
    ];
  }

  function row(booking: OperatorBooking): HTMLTableRowElement {
    const { id, email, billing, mails: count } = booking;
    const line = lineOf(booking, numberOf(id), Date.now());
    const item = element("tr", "", `line ${booking.state}`);
    const cell = (name: string, label: string, ...content: (Node | string)[]): void => {
      const node = element("td", "", name);
      node.dataset.label = label;
      node.append(...content);
      item.append(node);
      if (content.length === 0 || content[0] === "") node.classList.add("none");
    };
    const day = element("time", line.day);
    day.dateTime = booking.start;
    day.title = timeRange(booking);
    cell("day", "Day", day);
    cell("time", "Time", shortTime(booking));
    // A long address breaks at its "@" first.
    const at = email.lastIndexOf("@");
    cell("contact", "Contact", email.slice(0, at), element("wbr"), email.slice(at));
    const company = element("span", line.company);
    if (billing) {
      const { street, zip, city, country, vatId, po } = billing;
      company.title = [street, `${zip} ${city}`, country, vatId, po].filter(Boolean).join("\n");
    }
    cell("company", "Company", ...(line.company ? [company] : []));
    const session = element("span", line.session);
    session.title = bookingName(booking);
    cell("session", "Session", session);
    cell("host", "Host", line.host);
    cell("state", "State", ...stateOf(booking, line.state));
    cell("payment", "Payment", ...paymentOf(booking, line.payment));
    cell("invoice", "Invoice", ...invoiceOf(booking));
    cell("url", "Link", ...linkOf(booking));
    cell(
      "mails",
      "Mails",
      toggle(id, "sent", `Sent ${count?.sent ?? 0}`, `Mails sent to ${email}`),
      toggle(id, "received", `Received ${count?.received ?? 0}`, `Mails received from ${email}`),
    );
    cell("actions", "Actions", actsOf(booking));
    return item;
  }

  function moveForm(booking: OperatorBooking): HTMLFormElement {
    const form = element("form", "", "move");
    const field = element("input");
    field.type = "datetime-local";
    field.required = true;
    field.step = "900";
    field.value = moving!.value;
    field.dataset.key = `start:${booking.id}`;
    field.setAttribute("aria-label", "New start");
    field.oninput = () => (moving = { id: booking.id, value: field.value });
    const save = button("Move booking", `save:${booking.id}`, "");
    save.type = "submit";
    const keep = button("Keep the old time", `keep:${booking.id}`, "", () => {
      moving = undefined;
      render();
    });
    const free = booking.cancelTimes
      ? "If it does not suit the team lead, they can cancel for everything back within 48 hours from now, before the new start."
      : `If the team lead can still cancel free of charge, that stays so for at least ${booking.freeHours} hours from now, or until the start.`;
    const words = "New start, in your time zone, also outside opening times.";
    form.append(element("p", booking.freeHours ? `${words} ${free}` : words), field);
    form.append(save, keep);
    form.onsubmit = (event) => {
      event.preventDefault();
      const start = new Date(field.value);
      if (Number.isNaN(start.getTime())) return;
      void panel.act(save, async () => {
        const still = panel.still();
        await api.moveAny(booking.id, start.toISOString());
        if (!still()) return;
        moving = undefined;
        await load();
        await invoicing.refresh();
        panel.say("Moved. The team lead got a mail.");
      });
    };
    return form;
  }

  /** Asks for the day, and is the second tap. */
  function paidForm(booking: OperatorBooking): HTMLFormElement {
    const { id, history } = booking;
    const form = element("form", "", "move");
    const field = element("input");
    field.type = "date";
    field.required = true;
    const asked = history?.[0]?.at;
    if (asked) field.min = germanDay(Date.parse(asked));
    field.max = germanDay(Date.now());
    field.value = paying!.day;
    field.dataset.key = `day:${id}`;
    field.setAttribute("aria-label", "Day the money arrived");
    field.oninput = () => (paying = { id, day: field.value });
    const save = button("Confirm: mark as paid", `save-paid:${id}`, "");
    save.type = "submit";
    const keep = button("Not yet", `keep-paid:${id}`, "", () => {
      paying = undefined;
      render();
    });
    const words =
      "The day the money arrived, as on the bank statement. It decides the month and the tax year " +
      "in the reports. If it arrived before the request, take the first day allowed, then enter two " +
      "corrections in the reports: minus on that day, plus on the right one.";
    form.append(element("p", words), field, save, keep);
    form.onsubmit = (event) => {
      event.preventDefault();
      void panel.act(save, async () => {
        const still = panel.still();
        await api.markPaid(id, field.value);
        if (!still()) return;
        paying = undefined;
        await load();
        await invoicing.refresh();
        panel.say("Paid. The team lead got a mail.");
      });
    };
    return form;
  }

  function invoicesOf(booking: OperatorBooking): HTMLElement {
    const part = element("section", "", "invoices");
    part.setAttribute("aria-label", `Invoices, ${timeRange(booking)}`);
    const list = element("ul", "", "plain cards");
    list.append(...invoicing.all(booking.id).map((invoice) => invoicing.item(invoice)));
    part.append(element("h3", "Invoices"), list);
    return part;
  }

  /** What the team lead sees on the account page, in the operator's words and time zone. */
  function historyOf(booking: OperatorBooking): HTMLElement {
    const part = element("section", "", "history");
    part.setAttribute("aria-label", `History, ${timeRange(booking)}`);
    part.append(element("h3", "History"));
    const steps = element("ol", "", "steps");
    for (const step of [...(booking.history ?? [])].reverse()) {
      const item = element("li");
      const when = element("time", stepTime(step));
      if (step.at) when.dateTime = step.at;
      item.append(when, element("span", stepText(step, booking.kind, "operator")));
      steps.append(item);
    }
    part.append(steps.childElementCount > 0 ? steps : element("p", "Nothing is written down."));
    return part;
  }

  /** What is open under the line, if anything is. */
  function under(booking: OperatorBooking): HTMLTableRowElement[] {
    const { id } = booking;
    const shown = SECTIONS.filter((section) =>
      section === "move"
        ? moving?.id === id
        : section === "paid"
          ? paying?.id === id
          : open.has(`${section}:${id}`),
    );
    if (shown.length === 0) return [];
    const cell = element("td");
    cell.colSpan = 12;
    for (const section of shown) {
      if (section === "move") cell.append(moveForm(booking));
      else if (section === "paid") cell.append(paidForm(booking));
      else if (section === "history") cell.append(historyOf(booking));
      else if (section === "stripe") {
        const title = `Invoices at Stripe, ${timeRange(booking)}`;
        cell.append(stripe.section(booking, title));
      } else if (section === "invoice") cell.append(invoicesOf(booking));
      else cell.append(mails.section(booking, section, receiving));
    }
    const item = element("tr", "", "under");
    item.append(cell);
    return [item];
  }

  function heading(part: Part, count: number, shown: boolean): HTMLTableRowElement {
    const row = element("tr", "", "part");
    const cell = element("th");
    cell.colSpan = 12;
    cell.scope = "rowgroup";
    const title = element("h2");
    const words = `${PART_NAMES[part]} (${count})`;
    if (part === "archived") {
      const fold = button(words, "archive", "", () => {
        archiveOpen = !shown;
        render();
      });
      fold.id = "archive";
      fold.className = "fold";
      fold.setAttribute("aria-expanded", String(shown));
      title.append(fold);
    } else title.textContent = words;
    if (part === "future") {
      const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
      title.append(element("small", `Times in ${timeZone}`));
    }
    cell.append(title);
    row.append(cell);
    return row;
  }

  function renderHead(): void {
    for (const column of Object.keys(COLUMNS) as Column[]) {
      const node = byId(`by-${column}`);
      const mine = order?.column === column;
      const direction = order?.down ? "descending" : "ascending";
      if (mine) node.parentElement!.setAttribute("aria-sort", direction);
      else node.parentElement!.removeAttribute("aria-sort");
    }
  }

  function render(): void {
    const now = Date.now();
    // A session that started or was cancelled meanwhile can no longer be moved.
    if (moving && !bookings.some((b) => b.id === moving!.id && movable(b))) moving = undefined;
    if (!bookings.some((b) => b.id === paying?.id && b.state === "awaiting-payment")) {
      paying = undefined;
    }
    const asked = search.value.trim();
    const found = arrange(bookings, { now, order, search: asked, invoiceOf: numberOf });
    const showing = JSON.stringify([
      PARTS.map((part) => found[part]),
      ...[confirm.armed, moving?.id, paying?.id, order, asked, archiveOpen, receiving, [...open]],
    ]);
    if (showing === listed) return;
    listed = showing;
    const requests = bookings.filter((b) => b.state === "requested").length;
    waiting.textContent =
      requests === 0 ? "" : `${requests} ${requests === 1 ? "waits" : "wait"} for your answer`;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
    renderHead();
    for (const part of PARTS) {
      // Whoever searches wants to see what was found.
      const shown = part !== "archived" || archiveOpen || asked !== "";
      const rows = found[part].flatMap((booking) => [row(booking), ...under(booking)]);
      if (rows.length === 0) {
        const cell = element("td", asked ? "Nothing found." : EMPTY[part], "empty");
        cell.colSpan = 12;
        const empty = element("tr");
        empty.append(cell);
        rows.push(empty);
      }
      byId(part).replaceChildren(heading(part, found[part].length, shown), ...(shown ? rows : []));
    }
    if (focused && !document.activeElement?.closest("#bookings")) {
      const same = [...table.querySelectorAll<HTMLElement>("[data-key]")].find(
        ({ dataset }) => dataset.key === focused,
      );
      same?.focus({ preventScroll: true });
    }
  }

  async function load(): Promise<OperatorBooking[]> {
    const mine = ++loads;
    const [found] = await Promise.all([api.bookings(), stripe.load()]);
    if (mine === loads) {
      bookings = found.bookings;
      receiving = found.receiving ?? false;
      render();
      parts.tests(found.tests);
      parts.refunds(found.refunds);
      parts.looks(bookings);
      parts.aside(bookings, found.aside);
      parts.alerts(found.alerts);
      parts.talks(found.talks);
    }
    return bookings;
  }

  search.oninput = () => render();
  for (const column of Object.keys(COLUMNS) as Column[]) {
    byId(`by-${column}`).onclick = () => {
      order = nextOrder(order, column);
      render();
    };
  }

  return {
    load,
    /** For who comes from the overview to look at it. */
    openArchive(): void {
      archiveOpen = true;
      render();
    },
    /** What the lines show has changed elsewhere. */
    changed(): void {
      listed = "";
      render();
    },
    /** Somebody is about to tap a second time, or types a new time. */
    get busy(): boolean {
      return (
        !!confirm.armed || (!!(moving ?? paying) && !!document.activeElement?.closest("#bookings"))
      );
    },
    forget(): void {
      loads++;
      confirm.reset();
      mails.forget();
      open.clear();
      moving = undefined;
      paying = undefined;
      bookings = [];
      order = undefined;
      archiveOpen = false;
      search.value = "";
      listed = "";
      render();
    },
  };
}
