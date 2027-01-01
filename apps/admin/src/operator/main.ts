/**
 * The operator panel: the table of bookings, and behind the wheel everything that is set once in a
 * while. The page is open to anybody; the service gives and takes nothing for an address that is
 * not an operator's. Everything from the server goes in as text.
 */
import { PASSING, failure, reasonOf, step } from "../account/api";
import { keepMissingProof } from "../account/known";
import { TOKEN_KEY, byId, storedToken, wireSignIn } from "../account/ui";
import { Backoff } from "../backoff";
import { accountServer } from "../config";
import { Loading, type Wait } from "../loading";
import { alertPanel } from "./alerts";
import { OperatorApi } from "./api";
import { bookingTable } from "./bookings";
import { asidePanel } from "./aside";
import { creditPanel } from "./credits";
import { discountPanel } from "./discounts";
import { feedbackPanel } from "./feedback";
import { guidePanel } from "./guides";
import { operatorProblem } from "./hours";
import { invoicePanel } from "./invoices";
import { openingPanel } from "./opening";
import type { Panel } from "./panel";
import { lookPanel } from "./looks";
import { refundPanel } from "./refunds";
import { reportPanel } from "./reports";
import { stripePanel } from "./stripe";
import { MAILS, inMails, talkPanel } from "./talks";
import { templatePanel } from "./templates";
import { testPanel } from "./tests";
import { thanksPanel } from "./thanks";

const REFRESH_MS = 30_000;
/** The address of the settings, so that "back" leads out of them and a reload stays there. */
const SETTINGS = "#settings";
const REPORTS = "#reports";
/** Parts of the first page that the overview leads to (`overview/summary.ts`). */
const PLACES = ["#future", "#ongoing", "#archived", "#stripe", "#refunds", "#looks", "#aside"];

const api = new OperatorApi(accountServer(), storedToken);
const problem = byId("problem");
const notice = byId("notice");
const wheel = byId("wheel");
const toReports = byId("to-reports");
const toMails = byId("to-mails");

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
const discounts = discountPanel(api, panel);
const feedback = feedbackPanel(api, panel);
const opening = openingPanel(api, panel);
guidePanel(api, panel);
const invoicing = invoicePanel(api, panel);
const texts = templatePanel(api, panel);
const thanks = thanksPanel(api, panel, loadBookings);
const reports = reportPanel(api, panel, invoicing);
const alerts = alertPanel(api, panel);
const tests = testPanel(api, panel, loadBookings);
const refunds = refundPanel(api, panel, loadBookings);
const looks = lookPanel(api, panel, loadBookings);
const aside = asidePanel();
const talks = talkPanel(api, panel);
const stripe = stripePanel(api, panel, loadBookings);
const table = bookingTable(api, panel, {
  stripe,
  tests: tests.show,
  alerts: alerts.show,
  refunds: refunds.show,
  looks: looks.show,
  aside: aside.show,
  talks: talks.show,
  invoicing,
  pictures: thanks.open,
  credits: (email) => {
    location.hash = SETTINGS;
    showPart();
    credits.open(email);
  },
});

const OPENING: Wait = { title: "Opening the panel", text: "One moment." };
const loading = new Loading(byId("loading"));
let retry: ReturnType<typeof setTimeout> | undefined;
const backoff = new Backoff();

type View = "loading" | "ask-code" | "enter-code" | "refused" | "operator";

function show(id: View): void {
  if (id === "loading") loading.say(OPENING);
  else loading.hide();
  for (const view of ["ask-code", "enter-code", "refused", "operator"]) {
    byId(view).hidden = view !== id;
  }
  byId("tools").hidden = id !== "operator";
}

/** The table, the mails, the reports, or what is behind the wheel. */
function showPart(): void {
  const settings = location.hash === SETTINGS;
  const reporting = location.hash === REPORTS;
  const mailing = inMails(location.hash);
  byId("settings-view").hidden = !settings;
  byId("reports-view").hidden = !reporting;
  byId("mails-view").hidden = !mailing;
  byId("bookings-view").hidden = byId("find").hidden = settings || reporting || mailing;
  wheel.setAttribute("aria-expanded", String(settings));
  toReports.setAttribute("aria-expanded", String(reporting));
  toMails.setAttribute("aria-expanded", String(mailing));
  // Asked for when somebody looks: nothing else needs them.
  if (byId("operator").hidden) return;
  if (reporting) reports.open();
  if (mailing) talks.open(location.hash);
}
/** To a part, or from it back to the bookings. */
function goTo(part: string): void {
  location.hash = location.hash === part ? "" : part;
  showPart();
  scrollTo({ top: 0 });
}
wheel.onclick = () => goTo(SETTINGS);
toReports.onclick = () => goTo(REPORTS);
toMails.onclick = () => goTo(inMails(location.hash) ? location.hash : MAILS);
byId("to-bookings").onclick = byId("from-reports").onclick = () => goTo("");
byId("from-mails").onclick = () => goTo("");
byId("to-talks").onclick = () => goTo(MAILS);
/** To the part of the first page that the address names, if it is there. */
function goToPlace(): void {
  if (!PLACES.includes(location.hash) || byId("operator").hidden) return;
  if (location.hash === "#archived") table.openArchive();
  byId(location.hash.slice(1)).scrollIntoView();
}
addEventListener("hashchange", () => {
  showPart();
  goToPlace();
});
showPart();

/** Nothing of anybody stays on the page. */
function forget(): void {
  session++;
  table.forget();
  byId("who").textContent = notice.textContent = "";
  byId<HTMLInputElement>("code").value = "";
  credits.forget();
  discounts.forget();
  feedback.forget();
  opening.forget();
  invoicing.forget();
  texts.forget();
  thanks.forget();
  tests.forget();
  alerts.forget();
  refunds.forget();
  looks.forget();
  aside.forget();
  talks.forget();
  reports.forget();
  stripe.forget();
}

function signedOut(): void {
  localStorage.removeItem(TOKEN_KEY);
  forget();
  show("ask-code");
}

function complain(error: unknown): void {
  const reason = reasonOf(error);
  if (reason === "signed-out") signedOut();
  else if (reason === "not-operator") {
    forget();
    show("refused");
  }
  notice.textContent = "";
  const words = failure(error, operatorProblem);
  if (loading.shown) {
    // Nothing else is on the page yet: it says why, and goes on trying.
    problem.textContent = "";
    if (reason === undefined) return loading.fail("The panel does not open", words);
    loading.say({ title: "The panel does not open yet", text: `${words} This page tries again.` });
    clearTimeout(retry);
    retry = setTimeout(() => {
      retry = undefined;
      refresh();
    }, backoff.next());
    return;
  }
  problem.textContent = words;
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

/** Under way: another one would only wait behind it. */
let loadings = 0;

async function enter(): Promise<void> {
  loadings++;
  try {
    await open();
  } finally {
    loadings--;
  }
}

async function open(): Promise<void> {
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
  await Promise.all([
    step("the opening times", opening.load()),
    step("the bookings", loadBookings()),
    step("the invoices", invoicing.load()),
    step("the discounts", discounts.load()),
    step("the feedback", feedback.load()),
    step("the texts of the mails", texts.load()),
  ]);
  if (mine !== session) return;
  backoff.reset();
  byId("who").textContent = account.email;
  show("operator");
  showPart();
  goToPlace();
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
  if (loadings > 0 || document.hidden || busy) return;
  if (table.busy || tests.busy || refunds.busy || looks.busy || talks.busy) return;
  if (byId("operator").hidden) {
    // Also gets the page going if its first answer never came.
    if (localStorage.getItem(TOKEN_KEY) && byId("refused").hidden) {
      void enter().then(() => (problem.textContent = ""), complain);
    }
    return;
  }
  loadings++;
  loadBookings()
    .then(
      () => {
        if (PASSING.some((reason) => problem.textContent === operatorProblem(reason))) {
          problem.textContent = "";
        }
      },
      (error: unknown) => complain(error),
    )
    .finally(() => loadings--);
}
setInterval(() => {
  // Not beside a try that is due anyway.
  if (retry === undefined) refresh();
}, REFRESH_MS);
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
