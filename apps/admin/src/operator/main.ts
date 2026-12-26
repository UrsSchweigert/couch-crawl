/**
 * The operator panel: the table of bookings, and behind the wheel everything that is set once in a
 * while. The page is open to anybody; the service gives and takes nothing for an address that is
 * not an operator's. Everything from the server goes in as text.
 */
import { ApiError } from "../account/api";
import { keepMissingProof } from "../account/known";
import { TOKEN_KEY, byId, storedToken, wireSignIn } from "../account/ui";
import { accountServer } from "../config";
import { OperatorApi } from "./api";
import { bookingTable } from "./bookings";
import { creditPanel } from "./credits";
import { guidePanel } from "./guides";
import { operatorProblem } from "./hours";
import { invoicePanel } from "./invoices";
import { openingPanel } from "./opening";
import type { Panel } from "./panel";
import { refundPanel } from "./refunds";
import { reportPanel } from "./reports";
import { stripePanel } from "./stripe";
import { templatePanel } from "./templates";
import { testPanel } from "./tests";
import { thanksPanel } from "./thanks";

const REFRESH_MS = 30_000;
/** The address of the settings, so that "back" leads out of them and a reload stays there. */
const SETTINGS = "#settings";
const REPORTS = "#reports";

const api = new OperatorApi(accountServer(), storedToken);
const problem = byId("problem");
const notice = byId("notice");
const wheel = byId("wheel");
const toReports = byId("to-reports");

let busy = 0;
/** A sign-out makes every answer on its way old. */
let session = 0;

const panel: Panel = {
  act,
  say: (text) => {
    notice.textContent = text;
    problem.textContent = "";
  },
  changed: () => table.changed(),
  still: () => {
    const mine = session;
    return () => mine === session;
  },
};
const credits = creditPanel(api, panel);
const opening = openingPanel(api, panel);
guidePanel(api, panel);
const invoicing = invoicePanel(api, panel);
const texts = templatePanel(api, panel);
const thanks = thanksPanel(api, panel, loadBookings);
const reports = reportPanel(api, panel, invoicing);
const tests = testPanel(api, panel, loadBookings);
const refunds = refundPanel(api, panel, loadBookings);
const stripe = stripePanel(api, panel, loadBookings);
const table = bookingTable(api, panel, {
  stripe,
  tests: tests.show,
  refunds: refunds.show,
  invoicing,
  pictures: thanks.open,
  credits: (email) => {
    location.hash = SETTINGS;
    showPart();
    credits.open(email);
  },
});

type View = "ask-code" | "enter-code" | "refused" | "operator";

function show(id: View): void {
  for (const view of ["ask-code", "enter-code", "refused", "operator"]) {
    byId(view).hidden = view !== id;
  }
  byId("tools").hidden = id !== "operator";
}

/** The table, the reports, or what is behind the wheel. */
function showPart(): void {
  const settings = location.hash === SETTINGS;
  const reporting = location.hash === REPORTS;
  byId("settings-view").hidden = !settings;
  byId("reports-view").hidden = !reporting;
  byId("bookings-view").hidden = byId("find").hidden = settings || reporting;
  wheel.setAttribute("aria-expanded", String(settings));
  toReports.setAttribute("aria-expanded", String(reporting));
  // Asked for when somebody looks: nothing else needs them.
  if (reporting && !byId("operator").hidden) reports.open();
}
/** To a part, or from it back to the bookings. */
function goTo(part: string): void {
  location.hash = location.hash === part ? "" : part;
  showPart();
  scrollTo({ top: 0 });
}
wheel.onclick = () => goTo(SETTINGS);
toReports.onclick = () => goTo(REPORTS);
byId("to-bookings").onclick = byId("from-reports").onclick = () => goTo("");
addEventListener("hashchange", showPart);
showPart();

/** Nothing of anybody stays on the page. */
function forget(): void {
  session++;
  table.forget();
  byId("who").textContent = notice.textContent = "";
  byId<HTMLInputElement>("code").value = "";
  credits.forget();
  opening.forget();
  invoicing.forget();
  texts.forget();
  thanks.forget();
  tests.forget();
  refunds.forget();
  reports.forget();
  stripe.forget();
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
  notice.textContent = "";
  problem.textContent = operatorProblem(reason);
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

async function loadBookings(): Promise<void> {
  const mine = session;
  const bookings = await table.load();
  if (mine === session) thanks.follow(bookings);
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
  await Promise.all([opening.load(), loadBookings(), invoicing.load(), texts.load()]);
  if (mine !== session) return;
  byId("who").textContent = account.email;
  show("operator");
  showPart();
}

wireSignIn({ api, show, act, enter, problem });

function signOut(): void {
  // Signed out here also when the server cannot be told.
  void api.signOut().catch(() => {});
  signedOut();
  problem.textContent = "";
}
byId("sign-out").onclick = byId("sign-out-refused").onclick = signOut;

/** Bookings only: the opening times may be half edited. */
function refresh(): void {
  if (document.hidden || busy || table.busy || tests.busy || refunds.busy) return;
  if (byId("operator").hidden) {
    // Also gets the page going if its first answer never came.
    if (localStorage.getItem(TOKEN_KEY) && byId("refused").hidden) {
      void enter().then(() => (problem.textContent = ""), complain);
    }
    return;
  }
  loadBookings().then(
    () => {
      if (problem.textContent === operatorProblem("offline")) problem.textContent = "";
    },
    (error: unknown) => complain(error),
  );
}
setInterval(refresh, REFRESH_MS);
document.addEventListener("visibilitychange", refresh);

// "/" goes to the search, as on many pages; not where somebody is typing.
document.addEventListener("keydown", (event) => {
  const typing = (event.target as Element).closest("input, textarea, select");
  if (event.key !== "/" || typing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (byId("operator").hidden || byId("find").hidden) return;
  event.preventDefault();
  byId<HTMLInputElement>("search").focus();
});

// The head of the table stays right under the bar, however many lines the bar has.
const bar = byId("bar");
new ResizeObserver(() => {
  document.documentElement.style.setProperty("--bar", `${bar.offsetHeight}px`);
}).observe(bar);

if (localStorage.getItem(TOKEN_KEY)) void enter().catch(complain);
else show("ask-code");
