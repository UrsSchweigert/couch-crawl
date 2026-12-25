/**
 * The team lead's account page: sign in by a mailed code, request, change, pay and cancel
 * sessions, and run one that is open (`?session=<booking id>`, or `?code=<code of its link>`, as the
 * page a phone shows for the link has it). Everything from the server goes in as text.
 */
import {
  FREE_CANCEL_HOURS,
  HOSTS,
  PRODUCTS,
  SIZES,
  SIZE_TARIFFS,
  hostProduct,
  isHost,
  isSize,
  priceOf,
  type Product,
  type Size,
} from "@couch-crawl/protocol";
import { NEW_SITE, accountServer, gameServer } from "../config";
import { mountInvitations, sendInvitations } from "../invitations";
import { mountControls } from "../panel";
import { AccountApi, ApiError, type Account, type Booking } from "./api";
import { billingFields } from "./billing";
import { gallery } from "./gallery";
import { dropProof, keepMissingProof } from "./known";
import { TOKEN_KEY, byId, confirmer, element, storedToken, wireSignIn } from "./ui";
import {
  HOST_NAMES,
  KIND_NAMES,
  PRODUCT_NAMES,
  bookingName,
  bookingOf,
  cancelText,
  conditionsText,
  dayRange,
  dayValue,
  euros,
  hostPrice,
  isLive,
  isPaid,
  mailOf,
  nextText,
  outcomeText,
  picturesText,
  problemText,
  requestText,
  sizeName,
  spareCredits,
  stateName,
  stepText,
  stepTime,
  timeOfDay,
  timeRange,
  totalOf,
} from "./words";

/** As the service has it. */
const AHEAD_DAYS = 90;
/** The seats of a trial. */
const TRIAL_SEATS = 2;
/** A session that opens meanwhile gets its button. */
const REFRESH_MS = 30_000;

const api = new AccountApi(accountServer(), storedToken);
const confirm = confirmer(() => render());
const problem = byId("problem");
const code = byId<HTMLInputElement>("code");
const form = byId<HTMLFormElement>("book");
const day = byId<HTMLInputElement>("day");
const start = byId<HTMLSelectElement>("start");
const bookButton = byId<HTMLButtonElement>("book-button");
const keep = byId<HTMLButtonElement>("keep");
const list = byId<HTMLUListElement>("bookings");
const notice = byId("notice");
const radios = (name: string): HTMLInputElement[] => [
  ...form.querySelectorAll<HTMLInputElement>(`input[name=${name}]`),
];
const kinds = radios("kind");
const sizes = radios("size");
const hosts = radios("host");
const checked = (of: HTMLInputElement[]): string | undefined => of.find((r) => r.checked)?.value;

const billing = billingFields();
/** Whether the fields have been given what was entered last time. */
let billingFilled = false;

const shown = gallery({
  api,
  list: byId("pictures"),
  act: (button, work) => act(button, work),
  changed: () => load(),
});
function closePictures(): void {
  shown.close();
  byId("gallery").hidden = true;
}

let account: Account | undefined;
/** The booking that is being given a new time. */
let moving: Booking | undefined;
/** Only the answer to the newest question about starts counts. */
let asked = 0;
/** And only the newest answer about the account; a sign-out makes every one on its way old. */
let loads = 0;
/** Something the lead asked for is under way. */
let busy = 0;
/** The bookings of which all is shown. */
const unfolded = new Set<string>();
/** Of those that are over or fell through, this many are shown; the rest unfolds. */
const PAST_SHOWN = 3;
let pastOpen = false;
/** What the list shows, so that a refresh that changes nothing leaves it alone. */
let listed = "";

function show(id: "ask-code" | "enter-code" | "account" | "session"): void {
  for (const view of ["ask-code", "enter-code", "account", "session"]) {
    byId(view).hidden = view !== id;
  }
  document.body.classList.toggle("wide", id === "account");
}

function signedOut(): void {
  localStorage.removeItem(TOKEN_KEY);
  loads++;
  asked++;
  listed = "";
  list.replaceChildren();
  byId("who").textContent = "";
  byId("operator-link").hidden = true;
  account = undefined;
  moving = undefined;
  unfolded.clear();
  pastOpen = false;
  closePictures();
  billing.write(undefined);
  billingFilled = false;
  notice.textContent = "";
  code.value = "";
  show("ask-code");
}

function complain(error: unknown): void {
  const reason = error instanceof ApiError ? error.reason : "failed";
  if (reason === "signed-out") signedOut();
  problem.textContent = problemText(reason);
  problem.scrollIntoView({ block: "nearest" });
}

/** Runs one thing the team lead asked for, with `button` off meanwhile. */
async function act(button: HTMLButtonElement | null, work: () => Promise<void>): Promise<void> {
  problem.textContent = "";
  if (button) button.disabled = true;
  busy++;
  try {
    await work();
  } catch (error) {
    complain(error);
    // What was refused may have changed what is there.
    if (account) await load().catch(complain);
  } finally {
    busy--;
    if (button) button.disabled = false;
    checkForm();
  }
}

/** The trial is ticked in the page itself, so that one of them always is. */
const chosenKind = (): Booking["kind"] => moving?.kind ?? (checked(kinds) as Booking["kind"]);

/** The size and host of what is to be booked; a moved booking keeps its own. */
function chosenExtras(): Pick<Booking, "size" | "host"> {
  if (moving) return moving;
  if (chosenKind() !== "play") return {};
  const size = checked(sizes);
  const host = checked(hosts);
  return { ...(isSize(size) ? { size } : {}), ...(isHost(host) ? { host } : {}) };
}

function chosenProducts(): Product[] {
  const { size, host } = chosenExtras();
  return [...(size ? [size] : []), ...(host ? [hostProduct(host)] : [])];
}

/** What the choice costs beyond what the account's credits cover, open requests first. */
function toPay(): Product[] {
  const spare = account && spareCredits(account.credits, account.bookings);
  return chosenProducts().filter((product) => !spare || spare[product] < 1);
}

function priceText(): string {
  if (moving) {
    return moving.state === "requested"
      ? "We confirm the new time, or decline it, by mail."
      : "A new time has to be confirmed again. Until then your link does not work.";
  }
  if (chosenKind() !== "play") return "The trial is free. We confirm your request first.";
  const due = toPay();
  if (due.length === 0) return "Covered by your credit: nothing to pay. We confirm it first.";
  return `Price: ${euros(totalOf(due))}. No VAT is charged (§ 19 UStG). Nothing is charged now: payment starts only after we confirm.`;
}

/** Until when cancelling is free, for the start that is chosen; a trial has no such limit. */
function conditions(): string {
  if (chosenKind() !== "play" || !start.value) return "";
  // A moved booking keeps its own conditions, and one from before there were any has none.
  if (!moving) return conditionsText(start.value, Date.now());
  return moving.freeHours ? conditionsText(start.value, Date.now(), moving.freeHours) : "";
}

/** Always all: the button must not name another thing than the price does. */
function showPrice(): void {
  byId("price").textContent = priceText();
  byId("conditions").textContent = conditions();
  bookButton.textContent = moving
    ? "Request the new time"
    : requestText({ kind: chosenKind(), ...chosenExtras() }, toPay());
}

function checkForm(): void {
  const none = start.options.length
    ? "The time you chose is no longer free. Choose another."
    : chosenExtras().host
      ? `No time with a free host on this day. Try another day${moving ? "" : ", or ask without a host"}.`
      : "No free start on this day. Try another.";
  const why = start.value ? "" : none;
  byId("book-hint").textContent = why;
  bookButton.disabled = busy > 0 || why !== "";
  showPrice();
}

async function loadStarts(): Promise<void> {
  const question = ++asked;
  const kind = chosenKind();
  const range = dayRange(day.value);
  const starts = range ? await api.starts(kind, ...range, moving?.id, chosenExtras().host) : [];
  if (question !== asked) return;
  // Read now: it may have been chosen while the answer was under way.
  const wanted = start.value;
  // Another time must not take the place of a chosen one without a word.
  const lost = start.options.length > 0 && !starts.includes(wanted);
  start.replaceChildren(
    ...starts.map((iso) => {
      const option = element("option", timeOfDay(iso));
      option.value = iso;
      return option;
    }),
  );
  if (lost && starts.length > 0) {
    const choose = element("option", "Choose a start");
    choose.value = "";
    start.prepend(choose);
    start.value = "";
  } else if (starts.includes(wanted)) start.value = wanted;
  checkForm();
}

/** After another day or kind: what was listed is not what is asked for, so nothing to tap on. */
function refreshStarts(): void {
  start.replaceChildren();
  bookButton.disabled = true;
  byId("book-hint").textContent = "Looking for free starts…";
  void loadStarts().catch(complain);
}

function renderForm(): void {
  if (!account) return;
  const { credits } = account;
  byId("form-title").textContent = moving
    ? `New time for your ${moving.kind === "trial" ? "trial" : "play session"}`
    : "Request a session";
  byId("kinds").hidden = !!moving;
  keep.hidden = !moving;
  const [trial, play] = kinds as [HTMLInputElement, HTMLInputElement];
  // Which one is chosen is the lead's alone: the page never changes it (#86).
  trial.nextElementSibling!.textContent = KIND_NAMES.trial;
  play.nextElementSibling!.textContent = KIND_NAMES.play;
  const spare = spareCredits(credits, account.bookings);
  const paid = SIZES.find((size) => spare[size] > 0);
  if (!checked(sizes)) sizes.find((r) => r.value === (paid ?? "small"))!.checked = true;
  for (const radio of sizes) {
    const size = radio.value as Size;
    radio.nextElementSibling!.textContent = `${sizeName(size)}, ${euros(priceOf(size))}`;
  }
  for (const host of HOSTS) {
    const radio = hosts.find((r) => r.value === host)!;
    radio.nextElementSibling!.textContent = `${HOST_NAMES[host]}, ${euros(hostPrice(host))}`;
  }
  byId("sizes").hidden = byId("hosts").hidden = !!moving || chosenKind() !== "play";
  // Hidden and off: a trial and a new time ask for no address.
  const paid_for = byId<HTMLFieldSetElement>("billing");
  paid_for.hidden = paid_for.disabled = !!moving || chosenKind() !== "play";
  const last = account.bookings.filter((b) => b.billing).at(-1)?.billing;
  if (!billingFilled && last) {
    billing.write(last);
    billingFilled = true;
  }
  const held = PRODUCTS.filter((product) => credits[product] > 0).map((product) =>
    element("li", `${credits[product]} × ${PRODUCT_NAMES[product]}`),
  );
  showPrice();
  byId("credits").replaceChildren(...(held.length ? held : [element("li", "None.")]));
}

function copy(link: HTMLInputElement, button: HTMLButtonElement): void {
  const done = (): void => void (button.textContent = "Copied");
  link.select();
  // Without a secure context there is no clipboard: the selected text can be copied by hand.
  if (!navigator.clipboard) return;
  navigator.clipboard.writeText(link.value).then(done, () => {});
}

/** For a confirmed request, where it can be paid on the page. */
function payment({ id, due, payPage }: Booking): HTMLElement {
  if (payPage) {
    const open = element("a", `Pay ${euros(due ?? 0)} on Stripe's page`);
    open.href = payPage;
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    return open;
  }
  const button = element("button");
  button.type = "button";
  button.dataset.key = `pay:${id}`;
  const label = `Pay ${euros(due ?? 0)} now (test: nothing is charged)`;
  confirm.twice(button, `pay:${id}`, label, () => {
    void act(button, async () => {
      await api.pay(id);
      await load();
      notice.textContent = "Paid. We mailed you the link.";
    });
  });
  return button;
}

/** The switch while there is something to switch, and the way to those there are. */
function picturesOf({ id, pictures }: Booking, live: boolean): HTMLElement[] {
  if (!pictures) return [];
  const parts: HTMLElement[] = [];
  const acts = element("div", "", "acts");
  const { on, list } = pictures;
  if (list.length > 0) {
    const open = element("button", `Look at the pictures (${list.length})`);
    open.type = "button";
    open.dataset.key = `look:${id}`;
    open.onclick = () => {
      const booking = account!.bookings.find((b) => b.id === id)!;
      byId("gallery").hidden = false;
      byId("gallery-title").textContent = `Pictures: ${timeRange(booking)}`;
      shown.open(booking);
      byId("gallery").scrollIntoView({ block: "start" });
    };
    acts.append(open);
  }
  if (live) {
    parts.push(element("p", picturesText(on)));
    const flip = element("button");
    flip.type = "button";
    flip.dataset.key = `pictures:${id}`;
    const work = (): void =>
      void act(flip, async () => {
        await api.switchPictures(id, !on);
        await load();
        notice.textContent = on ? "No pictures of that session." : "Pictures are taken again.";
      });
    if (list.length > 0) {
      confirm.twice(flip, `pictures:${id}`, "Switch pictures off and delete them", work);
    } else {
      flip.textContent = on ? "Switch pictures off" : "Take pictures";
      flip.onclick = work;
    }
    acts.append(flip);
  }
  if (acts.childElementCount > 0) parts.push(acts);
  return parts;
}

/** The link with all that is done with it. */
function linkOf(link: string, booking: Booking): HTMLElement[] {
  const field = element("input");
  field.readOnly = true;
  field.value = link;
  field.setAttribute("aria-label", "Session link");
  field.dataset.key = `link:${booking.id}`;
  field.onfocus = () => field.select();
  const copier = element("button", "Copy link");
  copier.type = "button";
  copier.dataset.key = `copy:${booking.id}`;
  copier.onclick = () => copy(field, copier);
  const share = element("div", "", "link");
  const mail = element("a", "Mail it to your team");
  mail.href = mailOf(link, booking);
  share.append(field, copier);
  return [share, mail];
}

/** New time and cancelling, until the start. */
function changesOf(booking: Booking): HTMLElement {
  const { id, state, late } = booking;
  const acts = element("div", "", "acts");
  const change = element("button", "Change time");
  change.type = "button";
  change.dataset.key = `change:${id}`;
  change.onclick = () => {
    moving = booking;
    day.value = dayValue(new Date(booking.start));
    problem.textContent = notice.textContent = "";
    renderForm();
    refreshStarts();
    form.scrollIntoView({ block: "center" });
  };
  const cancel = element("button");
  cancel.type = "button";
  cancel.dataset.key = `cancel:${id}`;
  const what = state === "booked" ? "Cancel booking" : "Cancel request";
  // With what will happen: if that changes meanwhile, the first tap does not count for it.
  const outcome = outcomeText(booking);
  const work = (): void =>
    void act(cancel, async () => {
      await api.cancel(id, late ? "none" : "back");
      if (moving?.id === id) moving = undefined;
      await load();
      notice.textContent = "Cancelled. We sent you a mail.";
    });
  confirm.twice(cancel, `cancel:${id}:${outcome}`, what, work, outcome);
  // The service refuses a new time for it.
  if (!late) acts.append(change);
  acts.append(cancel);
  return acts;
}

/** What happened to it, the newest on top; all of it once it is unfolded. */
function historyOf({ history = [], kind }: Booking, all: boolean): HTMLElement[] {
  if (history.length === 0) return [];
  const steps = element("ol", "", "steps");
  steps.setAttribute("aria-label", all ? "History, the newest first" : "Latest");
  for (const step of all ? [...history].reverse() : history.slice(-1)) {
    const item = element("li");
    const when = element("time", stepTime(step));
    if (step.at) when.dateTime = step.at;
    item.append(when, element("span", stepText(step, kind, "lead")));
    steps.append(item);
  }
  return [steps];
}

/** One line: when, what became of it and what comes next, the link; more unfolds under it. */
function row(booking: Booking): HTMLLIElement {
  const { id, state, link, history = [] } = booking;
  const live = isLive(booking);
  const changeable = live && !booking.adminKey && Date.now() < Date.parse(booking.start);
  const item = element("li", "", `${state}${live ? "" : " past"}`);
  const about = element("div");
  about.append(element("h3", timeRange(booking)), element("p", bookingName(booking)));
  const became = element("div");
  became.append(element("p", stateName(booking), "state"));
  const next = nextText(booking, account!.payOnline, account!.stripe);
  if (next) became.append(element("p", next));
  const rule = booking.adminKey ? "" : cancelText(booking, Date.now());
  if (rule) became.append(element("p", rule, booking.late ? "rule late" : "rule"));
  const todo = element("div", "", "todo");
  if (booking.adminKey) {
    const open = element("a", "Open the controls");
    open.href = `account.html?session=${encodeURIComponent(id)}`;
    todo.append(open);
  }
  if (link) todo.append(...linkOf(link, booking));
  if (state === "awaiting-payment" && changeable && (account!.payOnline || booking.payPage)) {
    todo.append(payment(booking));
  }
  if (!live) todo.append(...picturesOf(booking, false));

  const all = unfolded.has(id);
  const under = element("div", "", "under");
  under.append(...historyOf(booking, all));
  const inside = [
    history.length > 0 && "History",
    live && booking.pictures && "pictures",
    changeable && !booking.late && "change",
    changeable && "cancel",
  ].filter((part) => typeof part === "string");
  // Also from a service that sends no history yet.
  if (inside.some((part) => part !== "History") || history.length > 1) {
    const fold = element("button", inside.join(", "), "fold");
    fold.type = "button";
    fold.dataset.key = `fold:${id}`;
    fold.setAttribute("aria-expanded", String(all));
    fold.onclick = () => {
      if (!unfolded.delete(id)) unfolded.add(id);
      render();
    };
    under.append(fold);
  }
  item.append(about, became, todo, under);
  if (all && live) {
    const more = element("div", "", "more");
    if (changeable) more.append(changesOf(booking));
    more.append(...picturesOf(booking, true));
    item.append(more);
  }
  return item;
}

/** Shows and hides the older ones that are past. */
function pastFold(count: number): HTMLLIElement {
  const item = element("li");
  const fold = element("button", `More past sessions (${count})`, "fold");
  fold.type = "button";
  fold.dataset.key = "past";
  fold.setAttribute("aria-expanded", String(pastOpen));
  fold.onclick = () => {
    pastOpen = !pastOpen;
    render();
  };
  item.append(fold);
  return item;
}

function render(): void {
  if (!account) return;
  byId("who").textContent = `Signed in as ${account.email}`;
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  byId("zone").textContent = account.bookings.length ? `Times in ${timeZone}.` : "";
  byId("operator-link").hidden = !account.operator;
  renderForm();
  // What is to come first, then what is past, newest first.
  const current = account.bookings.filter(isLive);
  const past = account.bookings.filter((b) => !isLive(b)).reverse();
  const rows = [...current, ...past];
  const showing = JSON.stringify([
    rows.map((b) => [b, Date.now() >= Date.parse(b.start)]),
    account.credits,
    confirm.armed,
    [...unfolded],
    pastOpen,
  ]);
  if (showing !== listed) {
    listed = showing;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
    const older = past.slice(PAST_SHOWN);
    list.replaceChildren(
      ...[...current, ...past.slice(0, PAST_SHOWN)].map(row),
      ...(older.length > 0 ? [pastFold(older.length)] : []),
      ...(pastOpen ? older.map(row) : []),
    );
    if (rows.length === 0) {
      list.append(element("li", "Nothing requested yet. What you request below appears here."));
    }
    // Drawn again: the keyboard stays where it was.
    const same = [...list.querySelectorAll<HTMLElement>("[data-key]")].find(
      ({ dataset }) => focused && dataset.key === focused,
    );
    same?.focus({ preventScroll: true });
  }
  shown.follow(account.bookings);
  if (!shown.booking?.pictures?.list.length) closePictures();
  const remove = byId<HTMLButtonElement>("delete");
  const loses = PRODUCTS.some((product) => account!.credits[product] > 0) || current.some(isPaid);
  const work = (): void =>
    void act(remove, async () => {
      await api.delete();
      if (account) dropProof(account.known);
      signedOut();
      problem.textContent = "Your account is deleted.";
    });
  const outcome = loses ? "nothing that was paid comes back" : "";
  confirm.twice(remove, `delete:${outcome}`, "Delete account", work, outcome);
}

async function load(): Promise<void> {
  const mine = ++loads;
  const answer = await api.account();
  if (mine !== loads) return;
  account = answer;
  keepMissingProof(answer.known);
  render();
  show("account");
  await loadStarts();
}

/** One that the operator made for trying things out, as if it were booked; none if it is over. */
async function testSession(id: string): Promise<Booking | undefined> {
  try {
    return { ...(await api.testSession(id)), kind: "play", size: "full", state: "booked" };
  } catch (error) {
    if (error instanceof ApiError && error.reason === "no-test") return undefined;
    throw error;
  }
}

/** The controls of one running session. */
async function openSession(id: string): Promise<void> {
  const root = byId("session");
  const about = byId("session-about");
  show("session");
  const { bookings, operator } = await api.account();
  const booked = bookings.find((b) => b.id === id);
  const test = !booked && operator ? await testSession(id) : undefined;
  const found = booked ?? test;
  if (found?.state === "booked" && !found.adminKey) {
    about.textContent = `This session is booked for ${timeRange(found)}. The controls open then.`;
    setTimeout(() => showSession(id), REFRESH_MS / 2);
    return;
  }
  if (!found?.adminKey || !found.link) {
    about.textContent = "This session is over or no longer exists.";
    return;
  }
  const session = new URL(found.link).searchParams.get("code") ?? "";
  about.textContent = `${test ? "Test session" : bookingName(found)}, ${timeRange(found)}`;
  // The first to ask after the start has the game server set the session up.
  const ready = await fetch(`${gameServer().http}/sessions/${encodeURIComponent(session)}`).catch(
    () => undefined,
  );
  if (!ready?.ok) {
    about.textContent = "The game server does not answer yet. This page tries again.";
    setTimeout(() => showSession(id), REFRESH_MS / 6);
    return;
  }
  const seats = found.size ? SIZE_TARIFFS[found.size].seats : TRIAL_SEATS;
  const controls = root.querySelector<HTMLElement>(".controls")!;
  const { adminKey } = found;
  mountControls(controls, session, adminKey, found.link, seats, true);
  const invitations = byId("invitations");
  invitations.hidden = false;
  mountInvitations(
    invitations,
    (from, players) =>
      sendInvitations({ server: gameServer().http, code: session, adminKey, from, players }),
    session,
    localStorage,
    `The link works until your booked time is over. The session has ${seats} seats.`,
  );
}

/** The same, tried again until it works. */
function showSession(id: string): void {
  openSession(id).then(
    () => (problem.textContent = ""),
    (error: unknown) => {
      complain(error);
      if (localStorage.getItem(TOKEN_KEY)) setTimeout(() => showSession(id), REFRESH_MS / 6);
    },
  );
}

const address = new URLSearchParams(window.location.search);
let sessionAsked = address.get("session");
let codeAsked = address.get("code");

async function enter(): Promise<void> {
  if (sessionAsked === null && codeAsked !== null) {
    const found = bookingOf((await api.account()).bookings, codeAsked);
    codeAsked = null;
    sessionAsked = found?.id ?? null;
    const query = found ? `?session=${encodeURIComponent(found.id)}` : "";
    history.replaceState(null, "", `account.html${query}`);
    if (!found) {
      await load();
      notice.textContent =
        "The link you came from belongs to no open booking of this account. " +
        "If you booked with another address, sign out and sign in with that one.";
      return;
    }
  }
  if (sessionAsked !== null) showSession(sessionAsked);
  else await load();
}

wireSignIn({ api, show, act, enter, problem });

form.onsubmit = (event) => {
  event.preventDefault();
  const kind = chosenKind();
  const at = start.value;
  if (!at) return;
  const booking = moving;
  const extras = chosenExtras();
  const prices = Object.fromEntries(chosenProducts().map((p) => [p, priceOf(p)]));
  void act(bookButton, async () => {
    let asked = booking;
    if (booking) await api.move(booking.id, at);
    else {
      const buyer =
        kind === "play" ? { billing: billing.read(), prices, freeHours: FREE_CANCEL_HOURS } : {};
      asked = await api.book(kind, at, { ...extras, ...buyer });
    }
    moving = undefined;
    // There to be seen at once, with all that can be done with it.
    if (asked) unfolded.add(asked.id);
    // A host is chosen for one booking, not for the next one too.
    hosts[0]!.checked = true;
    // Taken now, by this booking: not to be reported as lost.
    start.replaceChildren();
    await load();
    notice.textContent = `${booking ? "New time requested" : "Requested"}. We mail you when it is confirmed.`;
    notice.scrollIntoView({ block: "nearest" });
  });
};
keep.onclick = () => {
  moving = undefined;
  renderForm();
  refreshStarts();
};
day.onchange = refreshStarts;
for (const kind of kinds) {
  kind.onchange = () => {
    renderForm();
    refreshStarts();
  };
}
// The size changes only the price; a host also which starts are free.
for (const size of sizes) size.onchange = checkForm;
for (const host of hosts) {
  host.onchange = () => {
    showPrice();
    // The list stays until the answer: a chosen time that the host cannot make is not replaced.
    bookButton.disabled = true;
    void loadStarts().catch(complain);
  };
}
start.onchange = checkForm;

byId("gallery-close").onclick = closePictures;
byId<HTMLButtonElement>("sign-out").onclick = () => {
  // Signed out here also when the server cannot be told.
  void api.signOut().catch(() => {});
  signedOut();
  problem.textContent = "";
};

// What a browser keeps, it keeps per address: a sign-in at the old one does not count here.
byId("moved").hidden = window.location.hostname !== NEW_SITE;

const now = new Date();
day.min = dayValue(now);
day.max = dayValue(new Date(now.getTime() + AHEAD_DAYS * 24 * 60 * 60 * 1000));
// An hour from now is on today, unless today is nearly over.
day.value = dayValue(new Date(now.getTime() + 60 * 60 * 1000));

/** Also gets the page going if its first answer never came. */
function refresh(): void {
  if (!localStorage.getItem(TOKEN_KEY) || sessionAsked !== null || codeAsked !== null) return;
  // Not under the finger of somebody about to tap a second time.
  if (document.hidden || confirm.armed || busy) return;
  load().then(
    () => {
      if (problem.textContent === problemText("offline")) problem.textContent = "";
    },
    (error: unknown) => complain(error),
  );
}
setInterval(refresh, REFRESH_MS);
document.addEventListener("visibilitychange", refresh);

if (localStorage.getItem(TOKEN_KEY)) void enter().catch(complain);
else show("ask-code");
