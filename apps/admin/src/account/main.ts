/**
 * The team lead's account page: sign in by a mailed code, request, change, pay and cancel
 * sessions, and run one that is open (`?session=<booking id>`, or `?code=<code of its link>`, as the
 * page a phone shows for the link has it). Booking and controlling are two areas that never share a
 * screen: `pages.ts` has those of the first, `session/screens.ts` those of the second. Everything
 * from the server goes in as text.
 */
import {
  CREDIT_HOURS,
  EARLY_MINUTES,
  HOSTS,
  PRODUCTS,
  SIZES,
  SIZE_TARIFFS,
  hostProduct,
  isHost,
  isSize,
  type Product,
  type Size,
} from "@couch-crawl/protocol";
import { NEW_SITE, accountServer, gameServer } from "../config";
import { sendInvitations, watchInvited } from "../invitations";
import { box, fillPlaque, line } from "../look";
import { goTo, onScreen, replaceBy, screenNow } from "../route";
import { icon } from "../session/icons";
import { mountSession } from "../session/screens";
import { Backoff } from "../backoff";
import { SERVER_STARTS_FOR_LEAD, Loading, type Wait } from "../loading";
import { askSession } from "../ready";
import {
  AccountApi,
  ApiError,
  PASSING,
  failure,
  reasonOf,
  type Account,
  type Booking,
} from "./api";
import { billingFields } from "./billing";
import { feedbackLine, feedbackScreen } from "./feedback";
import { gallery } from "./gallery";
import { dropProof, keepMissingProof } from "./known";
import {
  aboutBooking,
  homeRows,
  inOrder,
  openScreen,
  readMore,
  resultOf,
  showPast,
  wireWays,
} from "./pages";
import { TOKEN_KEY, byId, confirmer, element, storedToken, wireSignIn } from "./ui";
import {
  HOST_NAMES,
  KIND_NAMES,
  PRODUCT_NAMES,
  askedText,
  bookingName,
  bookingOf,
  cancelDetails,
  cancelText,
  cancelWays,
  conditionsText,
  costText,
  controlsText,
  dayRange,
  dayValue,
  discountText,
  euros,
  isFixed,
  isLive,
  isRunning,
  isPaid,
  mailOf,
  nextText,
  offerText,
  oldConditionsText,
  picturesText,
  priceWith,
  pricesOf,
  problemText,
  refundText,
  requestText,
  sizeName,
  spareCredits,
  stepText,
  stepTime,
  testText,
  timeOfDay,
  timeRange,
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
}

const feedback = feedbackScreen({ api, act, load });

let account: Account | undefined;
/** The booking that is being given a new time. */
let moving: Booking | undefined;
/** Only the answer to the newest question about starts counts. */
let asked = 0;
/** And only the newest answer about the account; a sign-out makes every one on its way old. */
let loads = 0;
/** Something the lead asked for is under way. */
let busy = 0;
/** What the lists show, so that a refresh that changes nothing leaves them alone. */
let listed = "";

const OPENING: Wait = { title: "Opening your account", text: "One moment." };
const RETRY_MS = 5000;
/** Of the game server, before the account service is asked again. */
const ASKS = 12;
const LOOKING: Wait = { title: "Looking for your session", text: "One moment." };
const loading = new Loading(byId("loading"));
/** On the screen of a session that is not open yet. */
const waking = new Loading(byId("waking"));
let retry: ReturnType<typeof setTimeout> | undefined;
const backoff = new Backoff();

function show(id: "loading" | "ask-code" | "enter-code" | "account" | "session"): void {
  if (id === "loading") loading.say(OPENING);
  else loading.hide();
  for (const view of ["ask-code", "enter-code", "account", "session"]) {
    byId(view).hidden = view !== id;
  }
  document.body.classList.toggle("dim", id === "account" && screenNow() !== "");
}

/** `screen`: where a new sign-in goes on. */
function signedOut(screen = ""): void {
  localStorage.removeItem(TOKEN_KEY);
  loads++;
  asked++;
  listed = "";
  list.replaceChildren();
  byId("who").textContent = "";
  byId("operator-link").hidden = true;
  account = undefined;
  moving = undefined;
  byId("booking").replaceChildren();
  showPast([]);
  closePictures();
  billing.write(undefined);
  billingFilled = false;
  feedback.forget();
  notice.textContent = "";
  code.value = "";
  replaceBy(screen);
  show("ask-code");
}

function complain(error: unknown): void {
  const reason = reasonOf(error);
  // A link in a mail may lead to a screen: it is still wanted after the sign-in.
  if (reason === "signed-out") signedOut(loading.shown ? screenNow() : "");
  const words = failure(error, problemText);
  if (loading.shown) {
    // Nothing else is on the page yet: it says why, and goes on trying.
    problem.textContent = "";
    if (reason === undefined) return loading.fail("Your account does not open", words);
    loading.say({
      title: "Your account does not open yet",
      text: `${words} This page tries again.`,
    });
    clearTimeout(retry);
    retry = setTimeout(() => {
      retry = undefined;
      refresh();
    }, backoff.next());
    return;
  }
  problem.textContent = words;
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

/** What is taken off a request now. */
const percentOff = (): number => account?.discount?.percent ?? 0;

/** What the choice costs beyond what the account's credits cover, open requests first. */
function toPay(): Product[] {
  if (percentOff() === 100) return [];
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
  return costText(toPay(), percentOff());
}

/** What the conditions come to for the start that is chosen; a trial has none. */
function conditions(): string {
  if (chosenKind() !== "play" || !start.value) return "";
  if (onTerms()) return conditionsText(start.value, Date.now());
  // Each booking keeps its own conditions, and one from before there were any has none.
  return moving?.freeHours ? oldConditionsText(start.value, Date.now(), moving.freeHours) : "";
}

/** Whether today's conditions hold for what is asked for. */
const onTerms = (): boolean =>
  chosenKind() === "play" && (moving ? !!moving.cancelTimes : percentOff() !== 100);

/** Always all: the button must not name another thing than the price does. */
function showPrice(): void {
  byId("price").textContent = priceText();
  byId("conditions").textContent = conditions();
  byId("terms").hidden = !onTerms();
  bookButton.textContent = moving
    ? "Request the new time"
    : requestText({ kind: chosenKind(), ...chosenExtras() }, toPay(), percentOff());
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
    radio.nextElementSibling!.textContent = `${sizeName(size)}, ${priceWith([size], percentOff())}`;
  }
  for (const host of HOSTS) {
    const radio = hosts.find((r) => r.value === host)!;
    radio.nextElementSibling!.textContent = `${HOST_NAMES[host]}, ${priceWith([hostProduct(host)], percentOff())}`;
  }
  const offer = byId("offer");
  offer.hidden = !!moving || !account.discount;
  offer.textContent = account.discount ? offerText(account.discount) : "";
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
    open.onclick = () => goTo(`pictures/${id}`);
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
  const field = element("input", "", "link-field");
  field.readOnly = true;
  field.value = link;
  field.setAttribute("aria-label", "Session link");
  field.dataset.key = `link:${booking.id}`;
  field.onfocus = () => field.select();
  const copier = element("button", "Copy link");
  copier.type = "button";
  copier.dataset.key = `copy:${booking.id}`;
  copier.onclick = () => copy(field, copier);
  const mail = element("a", "", "button");
  mail.href = mailOf(link, booking);
  mail.append(icon("mail", 22), "Mail the link");
  return [field, box("pair", mail, copier)];
}

/** The team lead's own: the address of the controls. It holds no key, and asks for the sign-in. */
function ownLinkOf({ id }: Booking): HTMLElement[] {
  const field = element("input", "", "link-field");
  field.readOnly = true;
  field.value = new URL(`account.html?session=${encodeURIComponent(id)}`, location.href).href;
  field.setAttribute("aria-label", "Your own link");
  field.dataset.key = `own-link:${id}`;
  field.onfocus = () => field.select();
  const copier = element("button", "Copy your link");
  copier.type = "button";
  copier.dataset.key = `own-copy:${id}`;
  copier.onclick = () => copy(field, copier);
  return [
    element(
      "p",
      `Your own, to run the session. It opens ${EARLY_MINUTES} minutes before the start. Do not send it to your players.`,
    ),
    field,
    box("pair", copier),
  ];
}

/** New time and cancelling, until the start. */
function changesOf(booking: Booking): HTMLElement {
  const { id } = booking;
  const acts = element("div", "", "acts");
  const change = element("button", "Change time");
  change.type = "button";
  change.dataset.key = `change:${id}`;
  change.onclick = () => {
    moving = booking;
    day.value = dayValue(new Date(booking.start));
    goTo("request");
    renderForm();
    refreshStarts();
  };
  if (!isFixed(booking, Date.now())) acts.append(change);
  for (const { told, label, outcome } of cancelWays(booking, true)) {
    const cancel = element("button");
    cancel.type = "button";
    cancel.dataset.key = `cancel:${id}:${told}`;
    const work = (): void =>
      void act(cancel, async () => {
        await api.cancel(id, told);
        if (moving?.id === id) moving = undefined;
        await load();
        notice.textContent = "Cancelled. We sent you a mail.";
      });
    // With what will happen: if that changes meanwhile, the first tap does not count for it.
    confirm.twice(cancel, `cancel:${id}:${outcome}`, label, work, outcome);
    acts.append(cancel);
  }
  return acts;
}

/** The money instead of the credit, where that is to be had. */
function exchangeOf(booking: Booking): HTMLElement[] {
  if (booking.exchange === undefined) return [];
  const { id } = booking;
  const take = element("button");
  take.type = "button";
  take.dataset.key = `exchange:${id}`;
  const work = (): void =>
    void act(take, async () => {
      await api.exchange(id);
      await load();
      notice.textContent = "The money goes back to you. We sent you a mail.";
    });
  const outcome = "your credit for it goes";
  confirm.twice(take, `exchange:${id}`, "Take the money instead", work, outcome);
  const acts = element("div", "", "acts");
  acts.append(take);
  return [acts];
}

/** What happened to it, the newest on top. */
function historyOf({ history = [], kind }: Booking): HTMLElement[] {
  if (history.length === 0) return [];
  const steps = element("ol", "", "steps");
  steps.setAttribute("aria-label", "History, the newest first");
  for (const step of [...history].reverse()) {
    const item = element("li");
    const when = element("time", stepTime(step));
    if (step.at) when.dateTime = step.at;
    item.append(when, element("span", stepText(step, kind, "lead")));
    steps.append(item);
  }
  return [box("panel", element("h2", "History"), steps)];
}

const changeable = (booking: Booking): boolean =>
  isLive(booking) && !isRunning(booking) && Date.now() < Date.parse(booking.start);

/** When, what, what became of it and what comes next, and what is to be done about it now. */
function summary(booking: Booking): HTMLElement[] {
  const { id, state, link } = booking;
  const parts = aboutBooking(booking, [nextText(booking, account!.payOnline, account!.stripe)]);
  const rule = isRunning(booking) ? "" : cancelText(booking, Date.now());
  const discount = discountText(booking);
  if (discount) parts.push(element("p", discount));
  const tested = testText(booking);
  if (tested) parts.push(element("p", tested));
  if (rule) parts.push(element("p", rule, booking.late ? "rule-late" : ""));
  if (!isRunning(booking)) parts.push(...readMore(cancelDetails(booking, Date.now()), id));
  const money = refundText(booking, true);
  if (money) parts.push(element("p", money));
  parts.push(...exchangeOf(booking));
  if (booking.adminKey) {
    const open = element("a", "", "plaque amber");
    open.href = `account.html?session=${encodeURIComponent(id)}`;
    fillPlaque(open, "lantern", "Open the session", "Go to the controls");
    parts.push(open);
  }
  if (link)
    parts.push(element("p", "For your players:"), ...linkOf(link, booking), ...ownLinkOf(booking));
  if (
    state === "awaiting-payment" &&
    changeable(booking) &&
    (account!.payOnline || booking.payPage)
  ) {
    parts.push(payment(booking));
  }
  return parts;
}

/** The screen of one booking: all of it. */
function detail(booking: Booking): HTMLElement[] {
  const pictures = picturesOf(booking, isLive(booking));
  return [
    box("panel", ...summary(booking), ...(changeable(booking) ? [changesOf(booking)] : [])),
    ...resultOf(booking),
    ...historyOf(booking),
    ...(pictures.length > 0 ? [box("panel", element("h2", "Pictures"), ...pictures)] : []),
  ];
}

/** Shows the screen the address names, as far as there is such a thing. */
function place(): void {
  const { name, id } = openScreen(screenNow());
  if (name !== "request" && moving) {
    moving = undefined;
    renderForm();
    refreshStarts();
  }
  const booking = account?.bookings.find((b) => b.id === id);
  if (name === "pictures") {
    if (booking && shown.booking?.id !== id) {
      byId("gallery-title").textContent = timeRange(booking);
      shown.open(booking);
    }
  } else closePictures();
  if (!account) return;
  if (name === "booking" && !booking) replaceBy("");
  if (name === "pictures" && !booking?.pictures?.list.length)
    replaceBy(booking ? `booking/${id}` : "");
}

function render(): void {
  if (!account) return;
  byId("who").textContent = `Signed in as ${account.email}`;
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  byId("zone").textContent = account.bookings.length ? `Times in ${timeZone}.` : "";
  byId("operator-link").hidden = !account.operator;
  renderForm();
  const { live, past } = inOrder(account.bookings);
  const { id } = openScreen(screenNow());
  const one = account.bookings.find((b) => b.id === id);
  const showing = JSON.stringify([
    [...live, ...past].map((b) => [b, Date.now() >= Date.parse(b.start)]),
    account.credits,
    account.feedback,
    confirm.armed,
    id,
  ]);
  if (showing !== listed) {
    listed = showing;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
    list.replaceChildren(...homeRows(live, summary));
    if (live.length === 0) {
      list.append(element("li", "Nothing is booked. What you request appears here.", "panel"));
    }
    byId("booking").replaceChildren(...(one ? detail(one) : []));
    showPast(past);
    const said = feedbackLine(account);
    byId("ways").replaceChildren(
      line(
        "scroll",
        "Request a session",
        "A free trial, or for the whole team",
        () => goTo("request"),
        "further",
      ),
      ...(past.length > 0
        ? [
            line(
              "frame",
              "Past sessions",
              `${past.length} · results, pictures, history`,
              () => goTo("past"),
              "further",
            ),
          ]
        : []),
      ...(said ? [said] : []),
      line(
        "check",
        "Connection test",
        "Do the game and voice get through your network?",
        () => window.location.assign("check.html"),
        "further",
      ),
      line("key", "Account", "Credits, sign out, privacy", () => goTo("account"), "further"),
    );
    // Drawn again: the keyboard stays where it was.
    const same = [...document.querySelectorAll<HTMLElement>("#account [data-key]")].find(
      (node) => focused && node.dataset.key === focused && node.offsetParent,
    );
    same?.focus({ preventScroll: true });
  }
  feedback.render(account);
  shown.follow(account.bookings);
  place();
  const remove = byId<HTMLButtonElement>("delete");
  const loses = PRODUCTS.some((product) => account!.credits[product] > 0) || live.some(isPaid);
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
  backoff.reset();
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
  const about = byId("session-about");
  show("session");
  // Only at first: before a booked time this comes again and again.
  if (!waking.shown && !about.textContent) waking.say(LOOKING);
  const { bookings, operator } = await api.account();
  const booked = bookings.find((b) => b.id === id);
  const test = !booked && operator ? await testSession(id) : undefined;
  const found = booked ?? test;
  backoff.reset();
  const waits = found && !found.adminKey ? controlsText(found) : undefined;
  if (waits) {
    waking.hide();
    about.textContent = waits;
    setTimeout(() => showSession(id), REFRESH_MS / 2);
    return;
  }
  if (!found?.adminKey || !found.link) {
    waking.hide();
    byId("wait-link").hidden = true;
    about.textContent = found
      ? "This session is over."
      : "This session is over or no longer exists. If you booked with another address, " +
        "go to your bookings, sign out, and sign in with that one.";
    return;
  }
  const session = new URL(found.link).searchParams.get("code") ?? "";
  about.textContent = `${test ? "Test session" : bookingName(found)}, ${timeRange(found)}`;
  // The link is there before the server is: it can be sent meanwhile.
  const waitLink = byId("wait-link");
  if (waitLink.hidden) {
    const words = "You can send it already. Whoever opens it waits there until the server is up.";
    waitLink.replaceChildren(
      element("h2", "The link for your players"),
      ...linkOf(found.link, found),
      element("p", words, "about"),
    );
    waitLink.hidden = false;
  }
  if ((await askSession(session)) !== "there") {
    waking.say(SERVER_STARTS_FOR_LEAD);
    // Its booking is looked at again now and then: it may be cancelled meanwhile.
    let there = false;
    for (let i = 0; i < ASKS && !there; i++) {
      await new Promise((again) => setTimeout(again, RETRY_MS));
      there = (await askSession(session)) === "there";
    }
    if (!there) return showSession(id);
  }
  waking.hide();
  const seats = found.size ? SIZE_TARIFFS[found.size].seats : TRIAL_SEATS;
  const { adminKey, link } = found;
  byId("session-wait").hidden = true;
  mountSession({
    root: byId("session").querySelector<HTMLElement>(".controls-of-session")!,
    ...{ code: session, key: adminKey, link, seats, booked: true },
    about: about.textContent,
    leave: () => window.location.assign("account.html"),
    invite: {
      send: (from, players) =>
        sendInvitations({ server: gameServer().http, code: session, adminKey, from, players }),
      lasts: `The link works until your booked time is over. The session has ${seats} seats.`,
    },
  });
}

/** The same, tried again until it works. */
function showSession(id: string): void {
  openSession(id).then(
    () => (problem.textContent = ""),
    (error: unknown) => {
      complain(error);
      if (localStorage.getItem(TOKEN_KEY)) setTimeout(() => showSession(id), backoff.next());
    },
  );
}

const address = new URLSearchParams(window.location.search);
let sessionAsked = address.get("session");
let codeAsked = address.get("code");

async function enter(): Promise<void> {
  show("loading");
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

watchInvited();
wireSignIn({ api, show, act, enter, problem });

form.onsubmit = (event) => {
  event.preventDefault();
  const kind = chosenKind();
  const at = start.value;
  if (!at) return;
  const booking = moving;
  const extras = chosenExtras();
  const prices = pricesOf(chosenProducts(), percentOff());
  void act(bookButton, async () => {
    let asked: Booking;
    if (booking) asked = await api.move(booking.id, at);
    else {
      const buyer =
        kind === "play" ? { billing: billing.read(), prices, freeHours: CREDIT_HOURS } : {};
      asked = await api.book(kind, at, { ...extras, ...buyer });
    }
    moving = undefined;
    // A host is chosen for one booking, not for the next one too.
    hosts[0]!.checked = true;
    // Taken now, by this booking: not to be reported as lost.
    start.replaceChildren();
    await load();
    // There to be seen at once, with all that can be done with it.
    replaceBy(`booking/${asked.id}`);
    notice.textContent = askedText(asked, !!booking);
    notice.scrollIntoView({ block: "nearest" });
  });
};
keep.onclick = () => replaceBy(moving ? `booking/${moving.id}` : "");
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

byId("gallery-close").onclick = () => {
  const { id } = openScreen(screenNow());
  replaceBy(`booking/${id}`);
};
wireWays();
onScreen(() => {
  if (sessionAsked !== null) return;
  // What was said is about the screen before.
  problem.textContent = notice.textContent = "";
  render();
});
byId<HTMLButtonElement>("sign-out").onclick = () => {
  // Signed out here also when the server cannot be told.
  void api.signOut().catch(() => {});
  signedOut();
};

// What a browser keeps, it keeps per address: a sign-in at the old one does not count here.
byId("moved").hidden = window.location.hostname !== NEW_SITE;

const now = new Date();
day.min = dayValue(now);
day.max = dayValue(new Date(now.getTime() + AHEAD_DAYS * 24 * 60 * 60 * 1000));
// An hour from now is on today, unless today is nearly over.
day.value = dayValue(new Date(now.getTime() + 60 * 60 * 1000));

let refreshing = false;

/** Also gets the page going if its first answer never came. */
function refresh(): void {
  if (refreshing) return;
  if (!localStorage.getItem(TOKEN_KEY) || sessionAsked !== null) return;
  if (codeAsked !== null) {
    // Its first answer never came.
    if (loading.shown && !busy) begin();
    return;
  }
  // Not under the finger of somebody about to tap a second time.
  if (document.hidden || confirm.armed || busy) return;
  refreshing = true;
  load()
    .then(
      () => {
        if (PASSING.some((reason) => problem.textContent === problemText(reason))) {
          problem.textContent = "";
        }
      },
      (error: unknown) => complain(error),
    )
    .finally(() => (refreshing = false));
}

/** For whoever is signed in already. */
function begin(): void {
  refreshing = true;
  enter()
    .catch(complain)
    .finally(() => (refreshing = false));
}
setInterval(() => {
  // Not beside a try that is due anyway.
  if (retry === undefined) refresh();
}, REFRESH_MS);
document.addEventListener("visibilitychange", refresh);

if (localStorage.getItem(TOKEN_KEY)) begin();
else show("ask-code");
