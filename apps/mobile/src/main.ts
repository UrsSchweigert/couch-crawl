/**
 * The team lead's app: sign in by a mailed code, see, move and cancel sessions, and run one that is
 * open (`?session=<booking id>`, or `?code=<code of its link>` for a link that opened the app).
 *
 * A page of its own on the parts of the account page (`apps/admin`), instead of that page with things
 * hidden: requesting and paying are on the web only, so nothing of them is here to slip through (D16).
 * Booking and controlling are two areas that never share a screen (`pages.ts`, `session/screens.ts`).
 * Everything from the server goes in as text.
 */
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { PRODUCTS, SIZE_TARIFFS } from "@couch-crawl/protocol";
import {
  AccountApi,
  ApiError,
  PASSING,
  type Account,
  type Booking,
} from "../../admin/src/account/api";
import { gallery } from "../../admin/src/account/gallery";
import { dropProof, keepMissingProof } from "../../admin/src/account/known";
import {
  aboutBooking,
  homeRows,
  inOrder,
  openScreen,
  readMore,
  shortBooking,
  wireWays,
} from "../../admin/src/account/pages";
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
  cancelDetails,
  cancelText,
  cancelWays,
  dayRange,
  dayValue,
  isFixed,
  isLive,
  isPaid,
  mailOf,
  picturesText,
  refundText,
  stepTime,
  timeOfDay,
  timeRange,
} from "../../admin/src/account/words";
import { Backoff } from "../../admin/src/backoff";
import { accountServer, gameServer } from "../../admin/src/config";
import { sendInvitations } from "../../admin/src/invitations";
import { Loading, SERVER_STARTS_FOR_LEAD, type Wait } from "../../admin/src/loading";
import { box, line, plaque } from "../../admin/src/look";
import { askSession } from "../../admin/src/ready";
import { goTo, onScreen, replaceBy, screenNow } from "../../admin/src/route";
import { icon } from "../../admin/src/session/icons";
import { mountSession } from "../../admin/src/session/screens";
import { codeOf, mayOpen } from "./links";
import { nextText, problemWords, stepWords } from "./words";

/** As the service has it. */
const AHEAD_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The seats of a trial. */
const TRIAL_SEATS = 2;
const REFRESH_MS = 30_000;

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
/** What the lists show, so that a refresh that changes nothing leaves them alone. */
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
  document.body.classList.toggle("dim", id === "account" && screenNow() !== "");
  // Not beside the controls of a session, and in the booking area with the account.
  byId("legal").hidden = id === "session" || (id === "account" && screenNow() !== "account");
}

function closePictures(): void {
  shown.close();
}

function stopMoving(): void {
  moving = undefined;
  asked++;
}

function signedOut(): void {
  localStorage.removeItem(TOKEN_KEY);
  loads++;
  listed = "";
  list.replaceChildren();
  account = undefined;
  byId("booking").replaceChildren();
  byId("past").replaceChildren();
  stopMoving();
  closePictures();
  notice.textContent = "";
  byId<HTMLInputElement>("code").value = "";
  replaceBy("");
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
  goTo("move");
  void loadStarts().catch(complain);
}

/** The link with all that is done with it. */
function linkOf(link: string, booking: Booking): HTMLElement[] {
  const field = element("input", "", "link-field");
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
  const mail = element("a", "", "button");
  mail.href = mailOf(link, booking);
  mail.append(icon("mail", 22), "Mail the link");
  return [field, box("pair", mail, copy)];
}

function changesOf(booking: Booking): HTMLElement {
  const { id } = booking;
  const acts = element("div", "", "acts");
  if (!isFixed(booking, Date.now())) {
    acts.append(button("Change time", () => move(booking)));
  }
  for (const { told, label, outcome } of cancelWays(booking, false)) {
    const cancel = element("button");
    cancel.type = "button";
    const work = (): void =>
      void act(cancel, async () => {
        await api.cancel(id, told);
        if (moving?.id === id) stopMoving();
        await load();
        notice.textContent = "Cancelled. We sent you a mail.";
      });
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

function picturesOf(booking: Booking, live: boolean): HTMLElement[] {
  const { id, pictures } = booking;
  if (!pictures) return [];
  const { on, list: taken } = pictures;
  const parts: HTMLElement[] = [];
  const acts = element("div", "", "acts");
  if (taken.length > 0) {
    acts.append(button(`Look at the pictures (${taken.length})`, () => goTo(`pictures/${id}`)));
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
  return [box("panel", element("h2", "History"), steps)];
}

const changeable = (booking: Booking): boolean =>
  isLive(booking) && !booking.adminKey && Date.now() < Date.parse(booking.start);

/** When, what, what became of it and what comes next, and what is to be done about it now. */
function summary(booking: Booking): HTMLElement[] {
  const { id, link } = booking;
  const rule = booking.adminKey ? "" : cancelText(booking, Date.now());
  const parts = aboutBooking(booking, [nextText(booking), rule]);
  if (!booking.adminKey) parts.push(...readMore(cancelDetails(booking, Date.now()), id));
  const money = refundText(booking, false);
  if (money) parts.push(element("p", money));
  parts.push(...exchangeOf(booking));
  if (booking.adminKey) {
    const open = (): void => go(`?session=${encodeURIComponent(id)}`);
    parts.push(plaque("lantern", "Open the session", "Go to the controls", open));
  }
  if (link) parts.push(...linkOf(link, booking));
  return parts;
}

/** The screen of one booking: all of it. */
function detail(booking: Booking): HTMLElement[] {
  const pictures = picturesOf(booking, isLive(booking));
  return [
    box("panel", ...summary(booking), ...(changeable(booking) ? [changesOf(booking)] : [])),
    ...historyOf(booking),
    ...(pictures.length > 0 ? [box("panel", element("h2", "Pictures"), ...pictures)] : []),
  ];
}

/** Shows the screen the address names, as far as there is such a thing. */
function place(): void {
  const { name, id } = openScreen(screenNow());
  if (name !== "move" && moving) stopMoving();
  const booking = account?.bookings.find((b) => b.id === id);
  if (name === "pictures") {
    if (booking && shown.booking?.id !== id) {
      byId("gallery-title").textContent = timeRange(booking);
      shown.open(booking);
    }
  } else closePictures();
  if (!account) return;
  if (name === "move" && !moving) replaceBy("");
  if (name === "booking" && !booking) replaceBy("");
  if (name === "pictures" && !booking?.pictures?.list.length) {
    replaceBy(booking ? `booking/${id}` : "");
  }
}

function render(): void {
  if (!account) return;
  const { bookings, email, credits, known } = account;
  byId("who").textContent = `Signed in as ${email}`;
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  byId("zone").textContent = bookings.length ? `Times in ${timeZone}.` : "";
  const { live, past } = inOrder(bookings);
  const { id } = openScreen(screenNow());
  const one = bookings.find((b) => b.id === id);
  const showing = JSON.stringify([
    [...live, ...past].map((b) => [b, Date.now() >= Date.parse(b.start)]),
    confirm.armed,
    id,
  ]);
  if (showing !== listed) {
    listed = showing;
    list.replaceChildren(...homeRows(live, summary));
    // How to get one is not said here: that is on the web (D16).
    if (live.length === 0) {
      const none =
        past.length > 0
          ? "No session is coming up. Those that are over are under Past sessions."
          : "There is no session for this address.";
      list.append(element("li", none, "panel"));
    }
    byId("booking").replaceChildren(...(one ? detail(one) : []));
    byId("past").replaceChildren(
      ...past.map((b) => {
        const item = element("li");
        item.append(shortBooking(b));
        return item;
      }),
    );
    byId("ways").replaceChildren(
      ...(past.length > 0
        ? [
            line(
              ...(["frame", "Past sessions", `${past.length} · pictures and history`] as const),
              () => goTo("past"),
              "further",
            ),
          ]
        : []),
      line("key", "Account", "Sign out, privacy", () => goTo("account"), "further"),
    );
  }
  shown.follow(bookings);
  place();
  const remove = byId<HTMLButtonElement>("delete");
  const loses = PRODUCTS.some((product) => credits[product] > 0) || live.some(isPaid);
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

const backoff = new Backoff();
/** While the game server of an open session is still on its way up. */
const waking = new Loading(byId("waking"));
const APP_WAITS: Wait = {
  ...SERVER_STARTS_FOR_LEAD,
  text: "It is off while nobody plays. Starting it can take a few minutes. The controls appear by themselves.",
  late: "This takes longer than it should. The app keeps trying. Please answer our last mail, so that we can help.",
};

/** The controls of one running session. */
async function openSession(id: string): Promise<void> {
  const about = byId("session-about");
  show("session");
  const found = (await api.account()).bookings.find((b) => b.id === id);
  backoff.reset();
  if (found?.state === "booked" && !found.adminKey) {
    about.textContent = `This session is booked for ${timeRange(found)}. The controls open then.`;
    setTimeout(() => showSession(id), REFRESH_MS / 2);
    return;
  }
  if (!found?.adminKey || !found.link) {
    waking.hide();
    about.textContent = "This session is over or no longer exists.";
    return;
  }
  const code = new URL(found.link).searchParams.get("code") ?? "";
  about.textContent = `${bookingName(found)}, ${timeRange(found)}`;
  const server = gameServer().http;
  // The first to ask after the start has the game server set the session up.
  if ((await askSession(code)) !== "there") {
    waking.say(APP_WAITS);
    setTimeout(() => showSession(id), REFRESH_MS / 6);
    return;
  }
  waking.hide();
  const { adminKey, link } = found;
  const seats = found.size ? SIZE_TARIFFS[found.size].seats : TRIAL_SEATS;
  byId("session-wait").hidden = true;
  mountSession({
    root: byId("session").querySelector<HTMLElement>(".controls-of-session")!,
    ...{ code, key: adminKey, link, seats, booked: true },
    about: about.textContent,
    leave: () => go(),
    invite: {
      send: (from, players) => sendInvitations({ server, code, adminKey, from, players }),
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
      if (storedToken()) setTimeout(() => showSession(id), backoff.next());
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
    replaceBy(`booking/${booking.id}`);
    notice.textContent = "New time requested. We mail you when it is confirmed.";
  });
};
byId("keep").onclick = () => replaceBy(moving ? `booking/${moving.id}` : "");
day.onchange = () => void loadStarts().catch(complain);
const now = new Date();
day.min = dayValue(now);
day.max = dayValue(new Date(now.getTime() + AHEAD_DAYS * DAY_MS));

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
  if (account) show("account");
});
byId("back").onclick = () => go();
// A phone that was in the pocket has lost its connection.
byId("again").onclick = () => window.location.reload();
byId("sign-out").onclick = () => {
  // Signed out here also when the server cannot be told.
  void api.signOut().catch(() => {});
  signedOut();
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

let refreshing = false;

function refresh(): void {
  if (!storedToken() || sessionAsked !== null) return;
  // Not under the finger of somebody about to tap a second time.
  if (document.hidden || confirm.armed || busy || byId("account").hidden) return;
  if (refreshing) return;
  refreshing = true;
  load()
    .then(
      () => {
        if (PASSING.some((reason) => problem.textContent === problemWords(reason))) {
          problem.textContent = "";
        }
      },
      (error: unknown) => complain(error),
    )
    .finally(() => (refreshing = false));
}
setInterval(refresh, REFRESH_MS);
document.addEventListener("visibilitychange", refresh);

/** Tried again until there is an answer: a phone is often without a network when an app starts. */
function begin(): void {
  enter().catch((error: unknown) => {
    complain(error);
    if (storedToken()) setTimeout(begin, backoff.next());
  });
}
if (storedToken()) begin();
else show("ask-code");
