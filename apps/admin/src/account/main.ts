/**
 * The team lead's account page: sign in by a mailed code, book, change and cancel sessions, and
 * run one that is open (`?session=<booking id>`). Everything from the server goes in as text.
 */
import { accountServer, gameServer, isHosted } from "../config";
import { mountInvitations, sendInvitations } from "../invitations";
import { mountControls } from "../panel";
import { AccountApi, ApiError, type Account, type Booking } from "./api";
import { KIND_NAMES, dayRange, dayValue, problemText, timeOfDay, timeRange } from "./words";

const TOKEN_KEY = "cc.account.token";
/** As the service has it. */
const AHEAD_DAYS = 90;
/** A session that opens meanwhile gets its button. */
const REFRESH_MS = 30_000;
const CONFIRM_MS = 4000;

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = "") => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
};

const api = new AccountApi(accountServer(), () => localStorage.getItem(TOKEN_KEY) ?? undefined);
const problem = byId("problem");
const askCode = byId<HTMLFormElement>("ask-code");
const enterCode = byId<HTMLFormElement>("enter-code");
const email = byId<HTMLInputElement>("email");
const code = byId<HTMLInputElement>("code");
const form = byId<HTMLFormElement>("book");
const day = byId<HTMLInputElement>("day");
const start = byId<HTMLSelectElement>("start");
const bookButton = byId<HTMLButtonElement>("book-button");
const keep = byId<HTMLButtonElement>("keep");
const list = byId<HTMLUListElement>("bookings");
const notice = byId("notice");
const kinds = [...form.querySelectorAll<HTMLInputElement>("input[name=kind]")];

let account: Account | undefined;
/** The booking that is being given a new time. */
let moving: Booking | undefined;
/** What waits for its second tap. */
let armed = "";
let disarm: ReturnType<typeof setTimeout> | undefined;
/** Only the answer to the newest question about starts counts. */
let asked = 0;
/** And only the newest answer about the account; a sign-out makes every one on its way old. */
let loads = 0;
/** Something the lead asked for is under way. */
let busy = 0;
/** What the list shows, so that a refresh that changes nothing leaves it alone. */
let listed = "";

function show(id: "ask-code" | "enter-code" | "account" | "session"): void {
  for (const view of ["ask-code", "enter-code", "account", "session"]) {
    byId(view).hidden = view !== id;
  }
}

function signedOut(): void {
  localStorage.removeItem(TOKEN_KEY);
  loads++;
  asked++;
  listed = "";
  list.replaceChildren();
  byId("who").textContent = "";
  account = undefined;
  moving = undefined;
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

/** A button that does its work only on the second tap. */
function twice(button: HTMLButtonElement, id: string, label: string, work: () => void): void {
  button.textContent = armed === id ? `Confirm: ${label.toLowerCase()}` : label;
  button.onclick = () => {
    clearTimeout(disarm);
    if (armed === id) {
      armed = "";
      button.textContent = label;
      work();
      return;
    }
    armed = id;
    render();
    disarm = setTimeout(() => {
      armed = "";
      render();
    }, CONFIRM_MS);
  };
}

const chosenKind = (): Booking["kind"] | undefined =>
  moving?.kind ?? (kinds.find((k) => k.checked)?.value as Booking["kind"] | undefined);

/** Why nothing can be booked now, or empty. */
function obstacle(): string {
  if (moving || !account) return "";
  if (chosenKind() === "play" && account.credits < 1) return "Add a play credit first.";
  return "";
}

function checkForm(): void {
  const none = start.options.length
    ? "The time you chose is no longer free. Choose another."
    : "No free start on this day. Try another.";
  const why = obstacle() || (start.value ? "" : none);
  byId("book-hint").textContent = why;
  bookButton.disabled = busy > 0 || why !== "";
}

async function loadStarts(): Promise<void> {
  const question = ++asked;
  const kind = chosenKind();
  const range = dayRange(day.value);
  const starts = kind && range ? await api.starts(kind, ...range, moving?.id) : [];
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
  const { trialAvailable, credits } = account;
  byId("form-title").textContent = moving
    ? `New time for your ${moving.kind === "trial" ? "trial" : "play session"}`
    : "Book a session";
  byId("kinds").hidden = !!moving;
  keep.hidden = !moving;
  bookButton.textContent = moving ? "Move booking" : "Book";
  const [trial, play] = kinds as [HTMLInputElement, HTMLInputElement];
  trial.disabled = !trialAvailable;
  trial.nextElementSibling!.textContent = trialAvailable
    ? KIND_NAMES.trial
    : `${KIND_NAMES.trial}: used or booked`;
  play.nextElementSibling!.textContent = KIND_NAMES.play;
  if (trial.checked && !trialAvailable) trial.checked = false;
  if (!trial.checked && !play.checked)
    (trialAvailable && credits < 1 ? trial : play).checked = true;
  byId("credits").textContent =
    `${credits} play ${credits === 1 ? "credit" : "credits"}. A play session takes one; ` +
    "cancelling gives it back.";
}

function copy(link: HTMLInputElement, button: HTMLButtonElement): void {
  const done = (): void => void (button.textContent = "Copied");
  link.select();
  // Without a secure context there is no clipboard: the selected text can be copied by hand.
  if (!navigator.clipboard) return;
  navigator.clipboard.writeText(link.value).then(done, () => {});
}

function row(booking: Booking): HTMLLIElement {
  const { id, kind, state, link } = booking;
  const item = element("li", "", state === "booked" ? "" : "past");
  const status = { booked: "", cancelled: "Cancelled", over: "Over" }[state];
  item.append(element("h3", timeRange(booking)), element("p", KIND_NAMES[kind]));
  if (status) item.append(element("p", status));
  if (!link) return item;
  const field = element("input");
  field.readOnly = true;
  field.value = link;
  field.setAttribute("aria-label", "Session link");
  field.onfocus = () => field.select();
  const copier = element("button", "Copy link");
  copier.type = "button";
  copier.onclick = () => copy(field, copier);
  const share = element("div", "", "link");
  share.append(field, copier);
  item.append(share);
  const acts = element("div", "", "acts");
  const started = Date.now() >= Date.parse(booking.start);
  if (booking.adminKey) {
    const open = element("a", "Open the controls");
    open.href = `account.html?session=${encodeURIComponent(id)}`;
    item.append(element("p", "Running now."), open);
  } else if (!started) {
    const change = element("button", "Change time");
    change.type = "button";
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
    twice(cancel, `cancel:${id}`, "Cancel booking", () => {
      void act(cancel, async () => {
        await api.cancel(id);
        if (moving?.id === id) moving = undefined;
        await load();
        notice.textContent = "Cancelled. We sent you a mail.";
      });
    });
    acts.append(change, cancel);
    item.append(acts);
  }
  return item;
}

function render(): void {
  if (!account) return;
  byId("who").textContent = `Signed in as ${account.email}`;
  renderForm();
  // What is to come first, then what is past, newest first.
  const current = account.bookings.filter((b) => b.state === "booked");
  const past = account.bookings.filter((b) => b.state !== "booked").reverse();
  const rows = [...current, ...past];
  const showing = JSON.stringify(rows.map((b) => [b, Date.now() >= Date.parse(b.start), armed]));
  if (showing !== listed) {
    listed = showing;
    list.replaceChildren(...rows.map(row));
    if (rows.length === 0) list.append(element("li", "Nothing booked yet."));
  }
  twice(byId<HTMLButtonElement>("delete"), "delete", "Delete account", () => {
    void act(byId<HTMLButtonElement>("delete"), async () => {
      await api.delete();
      signedOut();
      problem.textContent = "Your account is deleted.";
    });
  });
}

async function load(): Promise<void> {
  const mine = ++loads;
  const answer = await api.account();
  if (mine !== loads) return;
  account = answer;
  render();
  show("account");
  await loadStarts();
}

/** The controls of one running session. */
async function openSession(id: string): Promise<void> {
  const root = byId("session");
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
  const session = new URL(found.link).searchParams.get("code") ?? "";
  about.textContent = `${KIND_NAMES[found.kind]}, ${timeRange(found)}`;
  // The first to ask after the start has the game server set the session up.
  const ready = await fetch(`${gameServer().http}/sessions/${encodeURIComponent(session)}`).catch(
    () => undefined,
  );
  if (!ready?.ok) {
    about.textContent = "The game server does not answer yet. This page tries again.";
    setTimeout(() => showSession(id), REFRESH_MS / 6);
    return;
  }
  mountControls(root.querySelector<HTMLElement>(".controls")!, session, found.adminKey, found.link);
  // A hosted game server asks for the create key, which a team lead does not have (M1-25).
  if (isHosted()) return;
  const invitations = byId("invitations");
  invitations.hidden = false;
  mountInvitations(
    invitations,
    (from, players) => sendInvitations({ server: gameServer().http, code: session, from, players }),
    session,
    localStorage,
    "The link works until your booked time is over.",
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

const sessionAsked = new URLSearchParams(window.location.search).get("session");

async function enter(): Promise<void> {
  if (sessionAsked !== null) showSession(sessionAsked);
  else await load();
}

askCode.onsubmit = (event) => {
  event.preventDefault();
  void act(askCode.querySelector("button"), async () => {
    await api.sendCode(email.value.trim());
    byId("sent-to").textContent = `We mailed a code to ${email.value.trim()}.`;
    code.value = "";
    show("enter-code");
    code.focus();
  });
};
enterCode.onsubmit = (event) => {
  event.preventDefault();
  void act(enterCode.querySelector("button"), async () => {
    const { token } = await api.signIn(email.value.trim(), code.value.trim());
    localStorage.setItem(TOKEN_KEY, token);
    await enter();
  });
};
byId("other-email").onclick = () => {
  problem.textContent = "";
  show("ask-code");
};

form.onsubmit = (event) => {
  event.preventDefault();
  const kind = chosenKind();
  const at = start.value;
  if (!kind || !at) return;
  const booking = moving;
  void act(bookButton, async () => {
    if (booking) await api.move(booking.id, at);
    else await api.book(kind, at);
    moving = undefined;
    // Taken now, by this booking: not to be reported as lost.
    start.replaceChildren();
    await load();
    notice.textContent = `${booking ? "Moved" : "Booked"}. We mailed you the link and the time.`;
    notice.scrollIntoView({ block: "nearest" });
  });
};
keep.onclick = () => {
  moving = undefined;
  renderForm();
  refreshStarts();
};
day.onchange = refreshStarts;
for (const kind of kinds) kind.onchange = refreshStarts;

byId<HTMLButtonElement>("buy").onclick = (event) => {
  notice.textContent = "";
  void act(event.currentTarget as HTMLButtonElement, async () => {
    await api.buy(1);
    await load();
  });
};
byId<HTMLButtonElement>("sign-out").onclick = () => {
  // Signed out here also when the server cannot be told.
  void api.signOut().catch(() => {});
  signedOut();
  problem.textContent = "";
};

const now = new Date();
day.min = dayValue(now);
day.max = dayValue(new Date(now.getTime() + AHEAD_DAYS * 24 * 60 * 60 * 1000));
// An hour from now is on today, unless today is nearly over.
day.value = dayValue(new Date(now.getTime() + 60 * 60 * 1000));

/** Also gets the page going if its first answer never came. */
function refresh(): void {
  if (!localStorage.getItem(TOKEN_KEY) || sessionAsked !== null) return;
  // Not under the finger of somebody about to tap a second time.
  if (document.hidden || armed || busy) return;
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
