/**
 * The team lead's app: sign in by a mailed code, see, move and cancel sessions, and run one that is
 * open (`?session=<booking id>`, or `?code=<code of its link>` for a link that opened the app).
 *
 * A page of its own on the parts of the account page (`apps/admin`), instead of that page with things
 * hidden: requesting and paying are on the web only, so nothing of them is here to slip through (D16).
 * Everything from the server goes in as text.
 */
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { PRODUCTS, SIZE_TARIFFS } from "@couch-crawl/protocol";
import { AccountApi, ApiError, type Account, type Booking } from "../../admin/src/account/api";
import { gallery } from "../../admin/src/account/gallery";
import { dropProof, keepMissingProof } from "../../admin/src/account/known";
import {
  TOKEN_KEY,
  byId,
  confirmer,
  element,
  storedToken,
  wireSignIn,
} from "../../admin/src/account/ui";
import {
  bookingName,
  bookingOf,
  cancelText,
  dayRange,
  dayValue,
  isLive,
  isPaid,
  mailOf,
  outcomeText,
  picturesText,
  stateName,
  stepTime,
  timeOfDay,
  timeRange,
} from "../../admin/src/account/words";
import { accountServer, gameServer } from "../../admin/src/config";
import { mountInvitations, sendInvitations } from "../../admin/src/invitations";
import { mountControls } from "../../admin/src/panel";
import { codeOf, mayOpen } from "./links";
import { nextText, problemWords, stepWords } from "./words";

/** As the service has it. */
const AHEAD_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The seats of a trial. */
const TRIAL_SEATS = 2;
const REFRESH_MS = 30_000;
/** Of those that are over or fell through. */
const PAST_SHOWN = 5;

const api = new AccountApi(accountServer(), storedToken);
const confirm = confirmer(() => render());
const problem = byId("problem");
const notice = byId("notice");
const list = byId<HTMLUListElement>("bookings");
const day = byId<HTMLInputElement>("day");
const start = byId<HTMLSelectElement>("start");
const moveButton = byId<HTMLButtonElement>("move-button");

let account: Account | undefined;
let moving: Booking | undefined;
/** Only the newest answer counts, about starts and about the account. */
let asked = 0;
let loads = 0;
/** Something the lead asked for is under way. */
let busy = 0;
const unfolded = new Set<string>();
/** What the list shows, so that a refresh that changes nothing leaves it alone. */
let listed = "";

const shown = gallery({
  api,
  list: byId("pictures"),
  act: (button, work) => act(button, work),
  changed: () => load(),
});

function show(id: "ask-code" | "enter-code" | "account" | "session"): void {
  for (const view of ["ask-code", "enter-code", "account", "session"]) {
    byId(view).hidden = view !== id;
  }
}

function closePictures(): void {
  shown.close();
  byId("gallery").hidden = true;
}

function stopMoving(): void {
  moving = undefined;
  asked++;
  byId("move").hidden = true;
}

function signedOut(): void {
  localStorage.removeItem(TOKEN_KEY);
  loads++;
  listed = "";
  list.replaceChildren();
  account = undefined;
  unfolded.clear();
  stopMoving();
  closePictures();
  notice.textContent = "";
  byId<HTMLInputElement>("code").value = "";
  show("ask-code");
}

function complain(error: unknown): void {
  const reason = error instanceof ApiError ? error.reason : "failed";
  if (reason === "signed-out") signedOut();
  problem.textContent = problemWords(reason);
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
  }
}

function button(text: string, act: (self: HTMLButtonElement) => void): HTMLButtonElement {
  const node = element("button", text);
  node.type = "button";
  node.onclick = () => act(node);
  return node;
}

/** Another page of the app: a fresh one, so nothing of the controls of a session stays behind. */
const go = (query = ""): void => window.location.assign(`index.html${query}`);

async function loadStarts(): Promise<void> {
  if (!moving) return;
  const question = ++asked;
  const range = dayRange(day.value);
  moveButton.disabled = true;
  start.replaceChildren();
  byId("move-hint").textContent = "Looking for free starts…";
  const starts = range ? await api.starts(moving.kind, ...range, moving.id, moving.host) : [];
  if (question !== asked) return;
  start.replaceChildren(
    ...starts.map((iso) => {
      const option = element("option", timeOfDay(iso));
      option.value = iso;
      return option;
    }),
  );
  moveButton.disabled = starts.length === 0;
  byId("move-hint").textContent = starts.length
    ? "The new time has to be confirmed again. Until then your link does not work."
    : "No free start on this day. Try another.";
}

function move(booking: Booking): void {
  moving = booking;
  day.value = dayValue(new Date(booking.start));
  problem.textContent = notice.textContent = "";
  byId("move-about").textContent = `Now: ${timeRange(booking)}`;
  byId("move").hidden = false;
  byId("move").scrollIntoView({ block: "center" });
  void loadStarts().catch(complain);
}

/** The link with all that is done with it. */
function linkOf(link: string, booking: Booking): HTMLElement[] {
  const field = element("input");
  field.readOnly = true;
  field.value = link;
  field.setAttribute("aria-label", "Session link");
  field.onfocus = () => field.select();
  const copy = button("Copy link", (self) => {
    field.select();
    navigator.clipboard?.writeText(link).then(
      () => void (self.textContent = "Copied"),
      () => {},
    );
  });
  const row = element("div", "", "link");
  row.append(field, copy);
  const mail = element("a", "Mail it to your team");
  mail.href = mailOf(link, booking);
  return [row, mail];
}

function changesOf(booking: Booking): HTMLElement {
  const { id, state, late } = booking;
  const acts = element("div", "", "acts");
  // The service refuses a new time for one that is binding by now.
  if (!late) acts.append(button("Change time", () => move(booking)));
  const cancel = element("button");
  cancel.type = "button";
  const outcome = outcomeText(booking);
  const work = (): void =>
    void act(cancel, async () => {
      await api.cancel(id, late ? "none" : "back");
      if (moving?.id === id) stopMoving();
      await load();
      notice.textContent = "Cancelled. We sent you a mail.";
    });
  const what = state === "booked" ? "Cancel booking" : "Cancel request";
  confirm.twice(cancel, `cancel:${id}:${outcome}`, what, work, outcome);
  acts.append(cancel);
  return acts;
}

function picturesOf(booking: Booking, live: boolean): HTMLElement[] {
  const { id, pictures } = booking;
  if (!pictures) return [];
  const { on, list: taken } = pictures;
  const parts: HTMLElement[] = [];
  const acts = element("div", "", "acts");
  if (taken.length > 0) {
    acts.append(
      button(`Look at the pictures (${taken.length})`, () => {
        byId("gallery").hidden = false;
        byId("gallery-title").textContent = `Pictures: ${timeRange(booking)}`;
        shown.open(booking);
        byId("gallery").scrollIntoView({ block: "start" });
      }),
    );
  }
  if (live) {
    parts.push(element("p", picturesText(on)));
    const flip = element("button");
    flip.type = "button";
    const work = (): void =>
      void act(flip, async () => {
        await api.switchPictures(id, !on);
        await load();
        notice.textContent = on ? "No pictures of that session." : "Pictures are taken again.";
      });
    if (taken.length > 0) {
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

function historyOf({ history = [], kind }: Booking): HTMLElement[] {
  if (history.length === 0) return [];
  const steps = element("ol", "", "steps");
  steps.setAttribute("aria-label", "History, the newest first");
  for (const step of [...history].reverse()) {
    const item = element("li");
    const when = element("time", stepTime(step));
    if (step.at) when.dateTime = step.at;
    item.append(when, element("span", stepWords(step, kind)));
    steps.append(item);
  }
  return [steps];
}

function row(booking: Booking): HTMLLIElement {
  const { id, state, link } = booking;
  const live = isLive(booking);
  const changeable = live && !booking.adminKey && Date.now() < Date.parse(booking.start);
  const item = element("li", "", `${state}${live ? "" : " past"}`);
  const lines = [element("h3", timeRange(booking)), element("p", bookingName(booking))];
  lines.push(element("p", stateName(booking), "state"));
  const rule = booking.adminKey ? "" : cancelText(booking, Date.now());
  for (const text of [nextText(booking), rule]) if (text) lines.push(element("p", text));
  const todo = element("div", "", "todo");
  if (booking.adminKey) {
    todo.append(button("Open the controls", () => go(`?session=${encodeURIComponent(id)}`)));
  }
  if (link) todo.append(...linkOf(link, booking));
  item.append(...lines, todo);

  const more = [
    ...(changeable ? [changesOf(booking)] : []),
    ...picturesOf(booking, live),
    ...historyOf(booking),
  ];
  if (more.length === 0) return item;
  const open = unfolded.has(id);
  const fold = button(changeable ? "Change, cancel, history" : "More", () => {
    if (!unfolded.delete(id)) unfolded.add(id);
    render();
  });
  fold.className = "fold";
  fold.setAttribute("aria-expanded", String(open));
  item.append(fold);
  if (open) {
    const box = element("div", "", "more");
    box.append(...more);
    item.append(box);
  }
  return item;
}

function render(): void {
  if (!account) return;
  const { bookings, email, credits, known } = account;
  byId("who").textContent = `Signed in as ${email}`;
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  byId("zone").textContent = bookings.length ? `Times in ${timeZone}.` : "";
  const current = bookings.filter(isLive);
  const past = bookings.filter((b) => !isLive(b)).reverse();
  const rows = [...current, ...past.slice(0, PAST_SHOWN)];
  const showing = JSON.stringify([
    rows.map((b) => [b, Date.now() >= Date.parse(b.start)]),
    confirm.armed,
    [...unfolded],
  ]);
  if (showing !== listed) {
    listed = showing;
    list.replaceChildren(...rows.map(row));
    // How to get one is not said here: that is on the web (D16).
    if (rows.length === 0) list.append(element("li", "There is no session for this address."));
  }
  shown.follow(bookings);
  if (!shown.booking?.pictures?.list.length) closePictures();
  const remove = byId<HTMLButtonElement>("delete");
  const loses = PRODUCTS.some((product) => credits[product] > 0) || current.some(isPaid);
  const outcome = loses ? "nothing that was paid comes back" : "";
  const work = (): void =>
    void act(remove, async () => {
      await api.delete();
      dropProof(known);
      signedOut();
      problem.textContent = "Your account is deleted.";
    });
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
}

/** The controls of one running session. */
async function openSession(id: string): Promise<void> {
  const about = byId("session-about");
  show("session");
  const found = (await api.account()).bookings.find((b) => b.id === id);
  if (found?.state === "booked" && !found.adminKey) {
    about.textContent = `This session is booked for ${timeRange(found)}. The controls open then.`;
    setTimeout(() => showSession(id), REFRESH_MS / 2);
    return;
  }
  if (!found?.adminKey || !found.link) {
    about.textContent = "This session is over or no longer exists.";
    return;
  }
  const code = new URL(found.link).searchParams.get("code") ?? "";
  about.textContent = `${bookingName(found)}, ${timeRange(found)}`;
  const server = gameServer().http;
  // The first to ask after the start has the game server set the session up.
  const ready = await fetch(`${server}/sessions/${encodeURIComponent(code)}`).catch(
    () => undefined,
  );
  if (!ready?.ok) {
    about.textContent = "The game server does not answer yet. The app tries again.";
    setTimeout(() => showSession(id), REFRESH_MS / 6);
    return;
  }
  const { adminKey, link } = found;
  const seats = found.size ? SIZE_TARIFFS[found.size].seats : TRIAL_SEATS;
  const controls = byId("session").querySelector<HTMLElement>(".controls")!;
  mountControls(controls, code, adminKey, link, seats, true);
  const invitations = byId("invitations");
  invitations.hidden = false;
  mountInvitations(
    invitations,
    (from, players) => sendInvitations({ server, code, adminKey, from, players }),
    code,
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
      if (storedToken()) setTimeout(() => showSession(id), REFRESH_MS / 6);
    },
  );
}

const address = new URLSearchParams(window.location.search);
const sessionAsked = address.get("session");
const codeAsked = address.get("code");

/** After signing in, and at once for whoever is signed in. */
async function enter(): Promise<void> {
  if (sessionAsked !== null) return showSession(sessionAsked);
  if (codeAsked === null) return load();
  const found = bookingOf((await api.account()).bookings, codeAsked);
  if (found) return window.location.replace(`index.html?session=${encodeURIComponent(found.id)}`);
  await load();
  notice.textContent =
    "The link you came from belongs to no open session of this address. To play, open it in a " +
    "browser on a computer. If you lead that session with another address, sign in with that one.";
}

wireSignIn({ api, show, act, enter, problem });

byId<HTMLFormElement>("move-form").onsubmit = (event) => {
  event.preventDefault();
  const booking = moving;
  const at = start.value;
  if (!booking || !at) return;
  void act(moveButton, async () => {
    await api.move(booking.id, at);
    stopMoving();
    await load();
    notice.textContent = "New time requested. We mail you when it is confirmed.";
    notice.scrollIntoView({ block: "nearest" });
  });
};
byId("keep").onclick = stopMoving;
day.onchange = () => void loadStarts().catch(complain);
const now = new Date();
day.min = dayValue(now);
day.max = dayValue(new Date(now.getTime() + AHEAD_DAYS * DAY_MS));

byId("gallery-close").onclick = closePictures;
byId("back").onclick = () => go();
// A phone that was in the pocket has lost its connection.
byId("again").onclick = () => window.location.reload();
byId("sign-out").onclick = () => {
  // Signed out here also when the server cannot be told.
  void api.signOut().catch(() => {});
  signedOut();
  problem.textContent = "";
};

// No link leads out of the app but a mail of the lead's own, whoever has put it on the page.
document.addEventListener(
  "click",
  (event) => {
    const link = (event.target as Element | null)?.closest?.("a[href]");
    if (link && !mayOpen((link as HTMLAnchorElement).href, window.location.href)) {
      event.preventDefault();
      event.stopPropagation();
    }
  },
  true,
);

if (Capacitor.isNativePlatform()) {
  // Also for the link that started the app: it is kept until somebody listens.
  void App.addListener("appUrlOpen", ({ url }) => {
    const code = codeOf(url);
    if (code) go(`?code=${encodeURIComponent(code)}`);
  });
  // The back button and gesture of Android.
  void App.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else void App.minimizeApp();
  });
}

function refresh(): void {
  if (!storedToken() || sessionAsked !== null) return;
  // Not under the finger of somebody about to tap a second time.
  if (document.hidden || confirm.armed || busy || byId("account").hidden) return;
  load().then(
    () => {
      if (problem.textContent === problemWords("offline")) problem.textContent = "";
    },
    (error: unknown) => complain(error),
  );
}
setInterval(refresh, REFRESH_MS);
document.addEventListener("visibilitychange", refresh);

/** Tried again until there is an answer: a phone is often without a network when an app starts. */
function begin(): void {
  enter().catch((error: unknown) => {
    complain(error);
    if (storedToken()) setTimeout(begin, REFRESH_MS / 6);
  });
}
if (storedToken()) begin();
else show("ask-code");
