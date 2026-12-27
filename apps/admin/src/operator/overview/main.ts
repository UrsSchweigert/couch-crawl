/**
 * The operator's overview, for a phone: what goes on right now, and each table of the panel in
 * short. It changes nothing and starts nothing; whatever is to be done leads to the panel. Same
 * sign-in; the service gives nothing to an address that is not an operator's.
 */
import { ApiError, failure, reasonOf, step } from "../../account/api";
import { keepMissingProof } from "../../account/known";
import { TOKEN_KEY, byId, element, storedToken, wireSignIn } from "../../account/ui";
import { momentText, timeOfDay } from "../../account/words";
import { Backoff } from "../../backoff";
import { accountServer } from "../../config";
import { Loading, type Wait } from "../../loading";
import { OperatorApi, type Alert } from "../api";
import { operatorProblem } from "../hours";
import {
  OLD_MS,
  ageText,
  cardsOf,
  nextOf,
  runningOf,
  serverText,
  type Card,
  type Found,
  type Running,
} from "./summary";

const REFRESH_MS = 60_000;
/** Words such as "20 seconds ago" and "in 5 minutes" are written again this often. */
const CLOCK_MS = 10_000;

const api = new OperatorApi(accountServer(), storedToken);
const problem = byId("problem");
const loading = new Loading(byId("loading"));
const backoff = new Backoff();
const OPENING: Wait = { title: "Opening the overview", text: "One moment." };

let found: Found | undefined;
/** When the figures that are shown were asked for: they are at least as new as that. */
let asked = 0;
/** The last try to load them, also one that failed: an outage is not asked again every few seconds. */
let tried = 0;
/** A sign-out makes every answer on its way old. */
let session = 0;
let loads = 0;
let retry: ReturnType<typeof setTimeout> | undefined;

type View = "loading" | "ask-code" | "enter-code" | "refused" | "overview";
function show(id: View): void {
  if (id === "loading") loading.say(OPENING);
  else loading.hide();
  for (const view of ["ask-code", "enter-code", "refused", "overview"]) {
    byId(view).hidden = view !== id;
  }
}

function alertItem({ title, what, first, since }: Alert): HTMLLIElement {
  const node = element("li", "", "box bad");
  const more = element("details");
  const steps = element("ol");
  steps.append(...first.map((text) => element("li", text)));
  more.append(element("summary", "What to do first"), steps);
  node.append(
    element("h3", title),
    element("p", `Since ${momentText(since)}.`),
    element("p", what),
    more,
  );
  return node;
}

function runningItem({ title, who, time, players, phase }: Running): HTMLLIElement {
  const node = element("li", "", "box session");
  const words = element("div");
  words.append(element("h4", who), element("p", `${title}, ${time}`), element("p", phase));
  node.append(words);
  if (players) {
    const count = element("p", "", "count");
    count.append(element("b", players), element("span", "players"));
    node.append(count);
  }
  return node;
}

function cardItem({ id, title, main, lines, groups = [], warn, href }: Card): HTMLLIElement {
  const node = element("li", "", "box card");
  node.id = `card-${id}`;
  const head = element("h3");
  const link = element("a", title);
  link.href = href;
  head.append(link);
  node.append(head, element("p", main, "main"));
  if (warn) node.append(element("p", warn, "warn"));
  node.append(...lines.map((text) => element("p", text)));
  for (const group of groups) {
    const facts = element("dl");
    for (const [name, value] of group.facts) {
      const pair = element("div");
      pair.append(element("dt", name), element("dd", value));
      facts.append(pair);
    }
    node.append(element("h4", group.title), facts);
  }
  return node;
}

const drawn = new Map<HTMLElement, string>();
/** Only what has changed: an open part stays open, and the focus where it is. */
function fill<T>(list: HTMLElement, items: T[], draw: (item: T) => HTMLElement): void {
  const now = JSON.stringify(items);
  if (drawn.get(list) === now) return;
  drawn.set(list, now);
  const focused = list.contains(document.activeElement)
    ? (document.activeElement as HTMLAnchorElement).href
    : undefined;
  list.replaceChildren(...items.map(draw));
  if (focused) {
    [...list.querySelectorAll("a")]
      .find(({ href }) => href === focused)
      ?.focus({
        preventScroll: true,
      });
  }
}

function render(): void {
  if (!found) return;
  const now = Date.now();
  const age = byId("age");
  age.textContent = `As of ${timeOfDay(new Date(asked).toISOString())}, ${ageText(now - asked)}`;
  age.classList.toggle("warn", now - asked >= OLD_MS);

  const { alerts = [] } = found;
  byId("alerts").hidden = alerts.length === 0;
  fill(byId("alerts").querySelector("ul")!, alerts, alertItem);

  const server = byId("server");
  const { title, text, tone } = serverText(found.server, now);
  server.className = `box ${tone}`;
  server.querySelector(".main")!.textContent = title;
  server.querySelector(".text")!.textContent = text;

  const running = runningOf(found, now);
  if (running.length > 0) fill(byId("running"), running, runningItem);
  else fill(byId("running"), ["No session is running."], (words) => element("li", words, "box"));

  const next = nextOf(found.bookings, now);
  fill(byId("next"), next ? [next] : [], ({ who, title, when, until, more }) => {
    const node = element("div");
    node.append(
      element("p", until, "main"),
      element("p", when),
      element("p", `${title}, ${who}`),
      ...(more > 0 ? [element("p", `${more} more confirmed after it.`)] : []),
    );
    return node;
  });
  if (!next) byId("next").textContent = "No confirmed session is ahead.";

  fill(byId("cards"), cardsOf(found, now), cardItem);
}

/** A call that a service from before it does not know. */
const ifKnown = async <T>(work: Promise<T>): Promise<T | undefined> => {
  try {
    return await work;
  } catch (error) {
    if (error instanceof ApiError && error.reason === "not-found") return undefined;
    throw error;
  }
};

async function load(): Promise<void> {
  const mine = session;
  const start = (tried = Date.now());
  const [now, bookings, stripe, invoices, report] = await Promise.all([
    step("the game server", ifKnown(api.now())),
    step("the bookings", api.bookings()),
    step("the payments", ifKnown(api.stripe())),
    step("the invoices", api.invoices()),
    step("the reports", api.reports()),
  ]);
  if (mine !== session) return;
  found = { ...bookings, server: now?.server, stripe: stripe?.stripe, invoices, report };
  asked = start;
  problem.textContent = "";
  render();
}

/** Nothing of anybody stays on the page. */
function forget(): void {
  session++;
  found = undefined;
  drawn.clear();
  for (const id of ["running", "next", "cards", "age", "who"]) byId(id).replaceChildren();
  byId("alerts").querySelector("ul")!.replaceChildren();
  byId<HTMLInputElement>("code").value = "";
}

function complain(error: unknown): void {
  const reason = reasonOf(error);
  if (reason === "signed-out") {
    localStorage.removeItem(TOKEN_KEY);
    forget();
    show("ask-code");
  } else if (reason === "not-operator") {
    forget();
    show("refused");
  }
  const words = failure(error, operatorProblem);
  if (!loading.shown) {
    // The figures from before stay, and say how old they are.
    problem.textContent = words;
    return;
  }
  problem.textContent = "";
  if (reason === undefined) return loading.fail("The overview does not open", words);
  loading.say({ title: "The overview does not open yet", text: `${words} This page tries again.` });
  clearTimeout(retry);
  retry = setTimeout(() => {
    retry = undefined;
    refresh();
  }, backoff.next());
}

async function act(button: HTMLButtonElement | null, work: () => Promise<void>): Promise<void> {
  problem.textContent = "";
  if (button) button.disabled = true;
  const mine = session;
  try {
    await work();
  } catch (error) {
    if (mine === session) complain(error);
  } finally {
    if (button) button.disabled = false;
  }
}

async function enter(): Promise<void> {
  loads++;
  try {
    const mine = session;
    show("loading");
    const account = await step("your account", api.account());
    if (mine !== session) return;
    keepMissingProof(account.known);
    if (!account.operator) {
      forget();
      show("refused");
      return;
    }
    await load();
    if (mine !== session) return;
    backoff.reset();
    byId("who").textContent = account.email;
    show("overview");
  } finally {
    loads--;
  }
}

/** Only while somebody looks. `button`: the one that was pressed for it. */
function refresh(button: HTMLButtonElement | null = null): void {
  if (loads > 0 || document.hidden) return;
  if (!found) {
    if (localStorage.getItem(TOKEN_KEY) && byId("refused").hidden) void enter().catch(complain);
    return;
  }
  loads++;
  void act(button, load).finally(() => loads--);
}

wireSignIn({ api, show, act, enter, problem });
const again = byId<HTMLButtonElement>("refresh");
again.onclick = () => refresh(again);
byId("sign-out").onclick = byId("sign-out-refused").onclick = () => {
  // Signed out here also when the server cannot be told.
  void api.signOut().catch(() => {});
  localStorage.removeItem(TOKEN_KEY);
  forget();
  show("ask-code");
  problem.textContent = "";
};
setInterval(() => {
  render();
  if (found && Date.now() - tried >= REFRESH_MS) refresh();
}, CLOCK_MS);
document.addEventListener("visibilitychange", () => {
  render();
  // Taken out of the pocket: what was on the page then says nothing about now.
  if (!found || Date.now() - tried >= CLOCK_MS) refresh();
});

if (localStorage.getItem(TOKEN_KEY)) void enter().catch(complain);
else show("ask-code");
