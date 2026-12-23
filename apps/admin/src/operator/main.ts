/**
 * The operator panel: every booking, play credits, opening times, closed dates and capacity. The
 * page is open to anybody; the service gives and takes nothing for an address that is not an
 * operator's. Everything from the server goes in as text.
 */
import { PRODUCTS, type Product } from "@couch-crawl/protocol";
import { ApiError } from "../account/api";
import { keepMissingProof } from "../account/known";
import { TOKEN_KEY, byId, confirmer, element, storedToken, wireSignIn } from "../account/ui";
import { PRODUCT_NAMES, bookingName, euros, isLive, timeRange } from "../account/words";
import { accountServer } from "../config";
import { OperatorApi, type OperatorBooking } from "./api";
import { DAY_NAMES, closedDaySpan, fromRows, operatorProblem, toRows, type Row } from "./hours";
import { invoicePanel } from "./invoices";
import type { Panel } from "./panel";
import { templatePanel } from "./templates";
import { thanksPanel } from "./thanks";

const REFRESH_MS = 30_000;

const api = new OperatorApi(accountServer(), storedToken);
const confirm = confirmer(() => render());
const problem = byId("problem");
const notice = byId("notice");
const hoursNote = byId("hours-note");
const creditResult = byId("credit-result");
const creditEmail = byId<HTMLInputElement>("credit-email");
const creditCount = byId<HTMLInputElement>("credit-count");
const takeBack = byId<HTMLButtonElement>("take-back");
const creditProduct = byId<HTMLSelectElement>("credit-product");
const capacity = byId<HTMLInputElement>("capacity");
const closedDate = byId<HTMLInputElement>("closed-date");

/** Today's, see `hours.ts`. */
const offset = -new Date().getTimezoneOffset();

let bookings: OperatorBooking[] = [];
/** The opening times as they stand in the form; only loading and saving replace them. */
let rows: Row[] = [];
let hosting: Row[] = [];
let closed: string[] = [];
/** The booking that is being given a new time, and what stands in its field. */
let moving: { id: string; value: string } | undefined;
let busy = 0;
/** Of the bookings only the newest answer counts. */
let loads = 0;
/** A sign-out makes every answer on its way old. */
let session = 0;
let listed = "";

const panel: Panel = {
  act: (button, work) => act(button, work),
  say: (text) => (notice.textContent = text),
  changed: () => {
    listed = "";
    renderBookings();
  },
};
const invoicing = invoicePanel(api, panel);
const texts = templatePanel(api, panel);
const thanks = thanksPanel(api, panel, () => loadBookings());

type View = "ask-code" | "enter-code" | "refused" | "operator";

function show(id: View): void {
  for (const view of ["ask-code", "enter-code", "refused", "operator"]) {
    byId(view).hidden = view !== id;
  }
}

/** Nothing of anybody stays on the page. */
function forget(): void {
  session++;
  loads++;
  confirm.reset();
  bookings = [];
  moving = undefined;
  listed = "";
  byId("bookings").replaceChildren();
  byId("past").replaceChildren();
  byId("who").textContent = "";
  notice.textContent = hoursNote.textContent = creditResult.textContent = "";
  creditEmail.value = "";
  byId<HTMLInputElement>("code").value = "";
  invoicing.forget();
  texts.forget();
  thanks.forget();
}

function signedOut(): void {
  localStorage.removeItem(TOKEN_KEY);
  forget();
  show("ask-code");
}

function complain(error: unknown): void {
  const reason = error instanceof ApiError ? error.reason : "failed";
  if (reason === "signed-out") signedOut();
  else if (reason === "not-operator") {
    forget();
    show("refused");
  }
  problem.textContent = operatorProblem(reason);
  problem.scrollIntoView({ block: "nearest" });
}

async function act(button: HTMLButtonElement | null, work: () => Promise<void>): Promise<void> {
  problem.textContent = "";
  if (button) button.disabled = true;
  busy++;
  const mine = session;
  try {
    await work();
  } catch (error) {
    // After a sign-out nothing of this is wanted.
    if (mine !== session) return;
    complain(error);
    // What was refused may have changed what is there.
    if (!byId("operator").hidden) await loadBookings().catch(complain);
  } finally {
    busy--;
    if (button) button.disabled = false;
  }
}

/** A time field takes local time without a zone. */
function localValue(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function moveForm(booking: OperatorBooking): HTMLFormElement {
  const form = element("form");
  const field = element("input");
  field.type = "datetime-local";
  field.required = true;
  field.step = "900";
  field.value = moving!.value;
  field.setAttribute("aria-label", "New start");
  field.oninput = () => (moving = { id: booking.id, value: field.value });
  const save = element("button", "Move booking");
  save.type = "submit";
  const keep = element("button", "Keep the old time");
  keep.type = "button";
  keep.onclick = () => {
    moving = undefined;
    render();
  };
  form.append(element("p", "New start, in your time zone, also outside opening times."), field);
  form.append(save, keep);
  form.onsubmit = (event) => {
    event.preventDefault();
    const start = new Date(field.value);
    if (Number.isNaN(start.getTime())) return;
    void act(save, async () => {
      const mine = session;
      await api.moveAny(booking.id, start.toISOString());
      if (mine !== session) return;
      moving = undefined;
      await loadBookings();
      await invoicing.refresh();
      notice.textContent = "Moved. The team lead got a mail.";
    });
  };
  return form;
}

/** One tap, or two, on a booking; then the list is loaded again. */
function answer(
  booking: OperatorBooking,
  label: string,
  work: () => Promise<{ state: string }>,
  { twice = true, done = "" } = {},
): HTMLButtonElement {
  const button = element("button", label);
  button.type = "button";
  const run = (): void =>
    void act(button, async () => {
      const mine = session;
      const { state } = await work();
      if (mine !== session) return;
      if (moving?.id === booking.id) moving = undefined;
      await loadBookings();
      await invoicing.refresh();
      const next = state === "awaiting-payment" ? " It awaits payment." : "";
      notice.textContent = `${done}${next} The team lead got a mail.`;
    });
  if (twice) confirm.twice(button, `${label}:${booking.id}`, label, run);
  else button.onclick = run;
  return button;
}

function stateLine({ state, due, start }: OperatorBooking): string {
  if (state === "requested") return "Requested: confirm or decline.";
  if (state === "awaiting-payment") return `Awaiting payment of ${euros(due ?? 0)}.`;
  if (state === "booked") return Date.now() >= Date.parse(start) ? "Running now." : "Confirmed.";
  return state === "over" ? "Over" : state.charAt(0).toUpperCase() + state.slice(1);
}

function row(booking: OperatorBooking): HTMLLIElement {
  const { id, state, email } = booking;
  const item = element("li");
  item.append(element("h3", timeRange(booking)), element("p", email));
  item.append(element("p", bookingName(booking)), element("p", stateLine(booking)));
  const acts = element("div", "", "acts line");
  if (state === "requested") {
    acts.append(
      answer(booking, "Confirm request", () => api.confirm(id), {
        twice: false,
        done: "Confirmed.",
      }),
      answer(booking, "Decline", () => api.decline(id), { done: "Declined." }),
    );
  }
  const invoice = invoicing.of(id);
  if (invoice) item.append(element("p", `Invoice ${invoice.number} issued.`));
  else if (booking.size && (state === "awaiting-payment" || state === "booked")) {
    const bill = element("button", "Invoice");
    bill.type = "button";
    bill.onclick = () => invoicing.open(booking);
    acts.append(bill);
  }
  if (state === "awaiting-payment") {
    acts.append(answer(booking, "Mark as paid", () => api.markPaid(id), { done: "Paid." }));
  }
  if (movable(booking) && moving?.id !== id) {
    const change = element("button", "Change time");
    change.type = "button";
    change.onclick = () => {
      moving = { id, value: localValue(booking.start) };
      problem.textContent = notice.textContent = "";
      render();
    };
    acts.append(change);
  }
  if (isLive(booking)) {
    const what = state === "booked" ? "Cancel booking" : "Cancel request";
    acts.append(answer(booking, what, () => api.cancelAny(id), { done: "Cancelled." }));
  }
  const pictures = booking.pictures?.list.length ?? 0;
  if (booking.pictures?.thanked) {
    const { unsure } = booking.pictures;
    const text = unsure
      ? "It is not known whether the thank-you mail went out. It is not sent again."
      : "The thank-you mail is sent.";
    item.append(element("p", text));
  }
  if (pictures > 0) {
    const look = element("button", `Pictures and thank-you mail (${pictures})`);
    look.type = "button";
    look.onclick = () => thanks.open(booking);
    acts.append(look);
  }
  const credits = element("button", "Credits");
  credits.type = "button";
  credits.onclick = () => {
    creditEmail.value = email;
    creditResult.textContent = "";
    confirm.reset();
    render();
    byId("credit-form").scrollIntoView({ block: "center" });
    creditCount.focus({ preventScroll: true });
  };
  acts.append(credits);
  item.append(acts);
  if (moving?.id === id && movable(booking)) item.append(moveForm(booking));
  return item;
}

const movable = (booking: OperatorBooking): boolean =>
  isLive(booking) && Date.now() < Date.parse(booking.start);

/** What waits for the operator comes first. */
const urgency = ({ state }: OperatorBooking): number =>
  state === "requested" ? 0 : state === "awaiting-payment" ? 1 : 2;

function renderBookings(): void {
  // A session that started or was cancelled meanwhile can no longer be moved.
  if (moving && !bookings.some((b) => b.id === moving!.id && movable(b))) moving = undefined;
  const current = bookings.filter(isLive).sort((a, b) => urgency(a) - urgency(b));
  const past = bookings.filter((b) => !isLive(b)).reverse();
  const showing = JSON.stringify([
    bookings.map((b) => [b, Date.now() >= Date.parse(b.start)]),
    confirm.armed,
    moving?.id,
  ]);
  if (showing === listed) return;
  listed = showing;
  byId("bookings").replaceChildren(...current.map(row));
  if (current.length === 0) byId("bookings").append(element("li", "No request and no booking."));
  byId("past").replaceChildren(...past.map(row));
  byId("past-title").textContent = `Past and dropped (${past.length})`;
}

function takeBackButton(): void {
  const email = creditEmail.value.trim();
  const count = creditCount.value;
  const what = `take:${email}:${creditProduct.value}:${count}`;
  confirm.twice(takeBack, what, "Take back", () => giveCredits(-1, takeBack));
}

function render(): void {
  renderBookings();
  takeBackButton();
}

function giveCredits(sign: 1 | -1, button: HTMLButtonElement): void {
  creditResult.textContent = "";
  const form = byId<HTMLFormElement>("credit-form");
  if (!form.reportValidity()) return;
  const email = creditEmail.value.trim();
  const change = sign * Number(creditCount.value);
  const product = creditProduct.value as Product;
  void act(button, async () => {
    const mine = session;
    const { credits } = await api.grant(email, product, change);
    if (mine !== session) return;
    creditResult.textContent = `${email} now has ${credits[product]} × ${PRODUCT_NAMES[product]}.`;
  });
}

/** A list of weekly windows: the opening times or the hosting times. */
function renderWindows(id: "windows" | "hosting", rows: Row[], empty: string): void {
  const list = byId(id);
  list.replaceChildren(
    ...rows.map((window, index) => {
      const item = element("li");
      const day = element("select");
      day.setAttribute("aria-label", "Day");
      for (const number of [1, 2, 3, 4, 5, 6, 0]) {
        const option = element("option", DAY_NAMES[number]);
        option.value = String(number);
        day.append(option);
      }
      day.value = String(window.day);
      day.onchange = () => edited(() => (window.day = Number(day.value)));
      const times = (["from", "to"] as const).map((end) => {
        const field = element("input");
        field.type = "time";
        field.value = window[end];
        field.setAttribute("aria-label", end === "from" ? "From" : "To");
        field.oninput = () => edited(() => (window[end] = field.value));
        return field;
      });
      const remove = element("button", "Remove");
      remove.type = "button";
      remove.onclick = () => {
        edited(() => rows.splice(index, 1));
        renderWindows(id, rows, empty);
      };
      item.append(day, ...times, remove);
      return item;
    }),
  );
  if (rows.length === 0) list.append(element("li", empty));
}

const renderOpen = (): void => renderWindows("windows", rows, "No window: nothing can be booked.");
const renderHosting = (): void =>
  renderWindows("hosting", hosting, "No hosting time: no host can be booked.");

function renderClosed(): void {
  const list = byId("closed");
  list.replaceChildren(
    ...closed.map((date) => {
      const item = element("li");
      const remove = element("button", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${date}`);
      remove.onclick = () => {
        edited(() => (closed = closed.filter((d) => d !== date)));
        renderClosed();
      };
      item.append(element("span", date), remove);
      return item;
    }),
  );
  if (closed.length === 0) list.append(element("li", "None."));
}

function edited(change: () => void): void {
  change();
  hoursNote.textContent = "Not saved yet.";
}

function addClosed(): void {
  const date = closedDate.value;
  if (!date) return;
  if (!closed.includes(date)) edited(() => (closed = [...closed, date].sort()));
  closedDate.value = "";
  renderClosed();
}

async function loadOpening(): Promise<void> {
  const mine = session;
  const opening = await api.opening();
  if (mine !== session) return;
  rows = toRows(opening.windows, offset);
  hosting = toRows(opening.hosting, offset);
  closed = [...opening.closed].sort();
  capacity.value = String(opening.capacity);
  renderOpen();
  renderHosting();
  renderClosed();
}

async function loadBookings(): Promise<void> {
  const mine = ++loads;
  const found = await api.bookings();
  if (mine !== loads) return;
  bookings = found;
  render();
  thanks.follow(bookings);
}

async function enter(): Promise<void> {
  const mine = session;
  const account = await api.account();
  if (mine !== session) return;
  keepMissingProof(account.known);
  if (!account.operator) {
    forget();
    show("refused");
    return;
  }
  await loadOpening();
  await loadBookings();
  await invoicing.load();
  await texts.load();
  if (mine !== session) return;
  byId("who").textContent = `Signed in as ${account.email}`;
  show("operator");
}

wireSignIn({ api, show, act, enter, problem });

byId<HTMLFormElement>("credit-form").onsubmit = (event) => {
  event.preventDefault();
  giveCredits(1, byId<HTMLButtonElement>("grant"));
};
for (const product of PRODUCTS) {
  const option = element("option", PRODUCT_NAMES[product]);
  option.value = product;
  creditProduct.append(option);
}
for (const field of [creditEmail, creditCount, creditProduct]) {
  field.oninput = () => {
    creditResult.textContent = "";
    confirm.reset();
    render();
  };
}

byId("add-window").onclick = () => {
  edited(() => rows.push({ day: 1, from: "09:00", to: "17:00" }));
  renderOpen();
};
byId("add-hosting").onclick = () => {
  edited(() => hosting.push({ day: 1, from: "09:00", to: "17:00" }));
  renderHosting();
};
byId("add-closed").onclick = addClosed;
capacity.oninput = () => edited(() => {});
byId<HTMLFormElement>("opening").onsubmit = (event) => {
  event.preventDefault();
  // A date that was chosen and not added is meant too.
  addClosed();
  const windows = fromRows(rows, offset);
  const hosted = fromRows(hosting, offset);
  const sessions = Number(capacity.value);
  if (typeof windows === "string" || typeof hosted === "string") {
    hoursNote.textContent = typeof windows === "string" ? windows : (hosted as string);
    return;
  }
  if (!capacity.value || !Number.isInteger(sessions) || sessions < 0 || sessions > 20) {
    hoursNote.textContent = "Sessions at the same time: a whole number from 0 to 20.";
    return;
  }
  hoursNote.textContent = "";
  void act(byId<HTMLButtonElement>("save-opening"), async () => {
    const mine = session;
    await api.setOpening({ windows, hosting: hosted, closed, capacity: sessions });
    if (mine !== session) return;
    await loadOpening();
    if (mine !== session) return;
    hoursNote.textContent = "Saved.";
  });
};

function signOut(): void {
  // Signed out here also when the server cannot be told.
  void api.signOut().catch(() => {});
  signedOut();
  problem.textContent = "";
}
byId("sign-out").onclick = byId("sign-out-refused").onclick = signOut;

byId("zone-note").textContent =
  "Weekly, in your time zone. An end of 00:00 is midnight; an end before the start runs into " +
  "the next day. The times are kept in UTC: where clocks change, they show an hour later or " +
  "earlier.";
byId("closed-note").textContent = `A closed date shuts that day in UTC: ${closedDaySpan(offset)}.`;

/** Bookings only: the opening times may be half edited. */
function refresh(): void {
  if (document.hidden || confirm.armed || busy) return;
  if (byId("operator").hidden) {
    // Also gets the page going if its first answer never came.
    if (localStorage.getItem(TOKEN_KEY) && byId("refused").hidden) {
      void enter().then(() => (problem.textContent = ""), complain);
    }
    return;
  }
  // Also while a new time is typed: it is kept, and a booking that is gone closes its form.
  if (moving && document.activeElement?.closest("#bookings")) return;
  loadBookings().then(
    () => {
      if (problem.textContent === operatorProblem("offline")) problem.textContent = "";
    },
    (error: unknown) => complain(error),
  );
}
setInterval(refresh, REFRESH_MS);
document.addEventListener("visibilitychange", refresh);

if (localStorage.getItem(TOKEN_KEY)) void enter().catch(complain);
else show("ask-code");
