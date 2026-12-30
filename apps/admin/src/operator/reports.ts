/**
 * The reports (docs/specs/reports.md): one page for a month or a year, which also prints. Loaded
 * when somebody looks at it, and again only on a tap.
 */
import {
  CASTING_HALL,
  CRASH_FREE_GOAL,
  PRODUCTS,
  SMALL_BUSINESS,
  averageOf,
  correctedOf,
  monthsOf,
  periodBefore,
  periodName,
  requestsOf,
  sessionsOf,
  soldOf,
  totalsOf,
  type CorrectionReason,
  type Report,
  type Totals,
} from "@couch-crawl/protocol";
import { ApiError } from "../account/api";
import { byId, element } from "../account/ui";
import { germanDay } from "../account/words";
import type { Invoice, OperatorApi } from "./api";
import { columnChart, hideTip, meter } from "./charts";
import { download } from "./csv";
import {
  askedTable,
  cellText,
  correctionTable,
  crashFree,
  creditTable,
  eur,
  failureKinds,
  failureTable,
  FLOORS,
  floorTable,
  gapsOf,
  healthTable,
  hoursText,
  hostingTable,
  invoiceTable,
  leadCounts,
  leadNames,
  leadTable,
  limitsOf,
  moneyByMonth,
  moneyTable,
  playedTable,
  plural,
  productTable,
  requestMonths,
  requestTable,
  shareText,
  stayMonths,
  stayVersions,
  waitingTable,
  yearsOf,
  type Table,
} from "./figures";
import type { Panel } from "./panel";
import { shortDay } from "./table";

const start = (iso: string): string =>
  `${shortDay(iso)}, ${new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;

/** With a button for its file. `shade`: darker where more. */
function tableOf(table: Table, { none = "", shade = false } = {}): HTMLElement {
  const box = element("div", "", "figures");
  if (table.rows.length === 0) {
    box.append(element("h4", table.title), element("p", none, "none-yet"));
    return box;
  }
  const node = element("table");
  const save = element("button", "CSV", "screen");
  save.type = "button";
  save.title = `Save "${table.title}" as a file for a spreadsheet`;
  save.onclick = () =>
    download(table.id, [table.head, ...table.rows, ...(table.foot ? [table.foot] : [])]);
  const title = element("div", "", "title");
  title.append(element("h4", table.title), save);
  node.setAttribute("aria-label", table.title);
  const line = (cells: Table["rows"][number], tag: "th" | "td"): HTMLTableRowElement => {
    const row = element("tr");
    cells.forEach((cell, index) => {
      // What is not there stands where the numbers would.
      const number = index > 0 && typeof cell !== "string";
      const text = shade && cell === 0 ? "" : cellText(cell);
      const one = element(index === 0 ? "th" : tag, text, number ? "n" : "");
      if (one.tagName === "TH") one.setAttribute("scope", tag === "th" ? "col" : "row");
      row.append(one);
    });
    return row;
  };
  const head = element("thead");
  head.append(line(table.head, "th"));
  // A head stands over its numbers.
  const sample = table.rows[0]!;
  [...head.rows[0]!.cells].forEach((cell, index) => {
    const under = table.rows.find((row) => row[index] !== undefined)?.[index] ?? sample[index];
    if (index > 0 && typeof under !== "string") cell.className = "n";
  });
  const body = element("tbody");
  body.append(...table.rows.map((row) => line(row, "td")));
  if (shade) {
    const most = Math.max(...table.rows.flatMap((row) => row.slice(1, -1) as number[]), 1);
    table.rows.forEach((row, r) => {
      row.slice(1, -1).forEach((n, c) => {
        if (!n) return;
        const step = Math.ceil((4 * (n as number)) / most);
        body.rows[r]!.cells[c + 1]!.classList.add(`heat${step}`);
      });
    });
  }
  node.append(head, body);
  if (table.foot) {
    const foot = element("tfoot");
    foot.append(line(table.foot, "td"));
    node.append(foot);
  }
  const scroll = element("div", "", "scroll");
  scroll.append(node);
  box.append(title, scroll);
  return box;
}

interface Tile {
  label: string;
  value: string;
  note?: string;
}

function tiles(all: Tile[]): HTMLElement {
  const row = element("dl", "", "tiles");
  for (const { label, value, note } of all) {
    const tile = element("div");
    tile.append(element("dt", label), element("dd", value));
    if (note) tile.append(element("dd", note, "about"));
    row.append(tile);
  }
  return row;
}

function section(title: string, about: string, ...parts: HTMLElement[]): HTMLElement {
  const node = element("section");
  node.append(element("h3", title), element("p", about, "about"), ...parts);
  return node;
}

function pair(...parts: HTMLElement[]): HTMLElement {
  const node = element("div", "", "pair");
  node.append(...parts);
  return node;
}

/** The whole page for a period, "2027" or "2027-01". */
export function reportPage(
  report: Report,
  invoices: readonly Invoice[],
  period: string,
): HTMLElement[] {
  const year = period.slice(0, 4);
  const month = period.length > 4 ? period : undefined;
  const chosen = month ? monthsOf(year).indexOf(month) : undefined;
  const totals = totalsOf(report.months, period);
  const before = periodBefore(period);
  const earlier = totalsOf(report.months, before);
  const name = periodName(period);
  const get = (key: keyof Totals): number => totals[key] ?? 0;

  const top = element("header");
  top.append(
    element("h3", `Report for ${name}`),
    element(
      "p",
      `As of ${start(report.now)}. Months, weekdays and hours are those of Germany. ` +
        "Trials cost nothing and are in no amount.",
      "about",
    ),
    ...(report.live
      ? [
          element(
            "p",
            `Payments are real since ${shortDay(report.live)}. What was paid, credited or paid ` +
              "back in the test mode before that is in no amount here.",
            "about",
          ),
        ]
      : []),
  );
  const gaps = gapsOf(report, period, shortDay);
  if (gaps.length > 0) {
    const list = element("ul", "", "gaps about");
    list.append(...gaps.map((gap) => element("li", gap)));
    top.append(list);
  }

  const rows = moneyByMonth(report, year);
  const sold = soldOf(totals);
  const done = soldOf(totals, PRODUCTS, ["done"]).eur;
  const average = averageOf(totals);
  const credits = PRODUCTS.map((product) => report.credits[product]);
  const owed = credits.reduce((sum, { eur: paid }) => sum + paid, 0);
  const unknown = credits.reduce((sum, credit) => sum + credit.unknown, 0);
  const owedInvoices = invoices.filter(({ needsCancellation }) => needsCancellation).length;
  const money = section(
    "Money",
    "Received: what came in, in the month of the day it arrived, as you entered it when you marked " +
      "it as paid, or was paid online (marked before the panel asked for that day: the day you marked it); " +
      "a credit is no new money. Worth of sessions: the price agreed at the request, or what was " +
      "once received for the credit that paid (0 for a gift), in the month of the session. " +
      "Money that you pay back yourself, or marked wrongly, is known only once you enter a " +
      "correction below: that stands beside the money received, which stays as it was.",
    tiles([
      {
        label: "Money received",
        value: eur(get("received.eur")),
        note: `${plural(get("received.n"), "payment")}; ${periodName(before)}: ${eur(earlier["received.eur"] ?? 0)}`,
      },
      ...(get("corrected.n") > 0
        ? [
            {
              label: "Corrections of the money received",
              value: eur(correctedOf(totals)),
              note: `${plural(get("corrected.n"), "correction")}; received with them: ${eur(get("received.eur") + correctedOf(totals))}`,
            },
          ]
        : []),
      {
        label: "Paid sessions, worth",
        value: eur(sold.eur),
        note: `${plural(sessionsOf(totals), "session")}: ${eur(done)} done, ${eur(sold.eur - done)} to come`,
      },
      {
        label: "Average for a session",
        value: average === undefined ? "–" : eur(Math.round(average * 100) / 100),
        note: "Host included, gifts count as 0",
      },
      {
        label: "Confirmed, not paid yet",
        value: eur(get("open.eur")),
        note:
          `${plural(get("open.n"), "session")}; asked for, not confirmed: ` +
          `${plural(get("pending.n"), "session")}, ${eur(get("pending.eur"))}`,
      },
      {
        label: "Kept after cancellation",
        value: eur(get("kept.eur")),
        note: `${plural(get("kept.n"), "session")}, not among the paid ones`,
      },
      {
        label: "Owed as credits, now",
        value: eur(owed),
        note:
          `Paid for and unused${unknown > 0 ? `; ${unknown} more of unknown worth` : ""}. ` +
          `Given back in ${name}: ${eur(get("returned.eur"))}`,
      },
    ]),
    pair(
      columnChart({
        title: `Money received, ${year}, EUR`,
        labels: rows.map(({ label }) => label),
        series: [{ name: "received", color: 1, values: rows.map(({ received }) => received) }],
        show: eur,
        chosen,
        empty: `No money received in ${year}.`,
      }),
      columnChart({
        title: `Worth of sessions by the month they are in, ${year}, EUR`,
        labels: rows.map(({ label }) => label),
        series: [
          { name: "Done", color: 1, values: rows.map((row) => row.done) },
          { name: "Paid, to come", color: 3, values: rows.map((row) => row.ahead) },
          { name: "Not paid yet", color: 2, values: rows.map((row) => row.open) },
        ],
        show: eur,
        chosen,
        empty: `No paid session in ${year}.`,
      }),
    ),
    pair(tableOf(moneyTable(rows, year)), tableOf(productTable(totals, period))),
    ...(get("corrected.n") > 0 ? [tableOf(correctionTable(report, period))] : []),
    pair(
      tableOf(creditTable(report)),
      element(
        "p",
        `Credits you gave in ${name}: ${get("credits.given")}, took back: ${get("credits.taken")}. ` +
          `Came back because a session fell through: ${get("returned.n")}` +
          `${get("returned.unknown") > 0 ? `, ${get("returned.unknown")} of them of unknown worth` : ""}. ` +
          "A credit is not lost by itself, only with the account.",
        "about",
      ),
    ),
  );

  const limits = element("div", "", "limits");
  limits.append(...limitsOf(report).map((limit) => meter(limit, eur)));
  const tax = section(
    "Small business, § 19 UStG",
    `${SMALL_BUSINESS.note} Source: ${SMALL_BUSINESS.source}. All of your businesses count ` +
      "together: add what this service does not know under the figures. Counted here: all money " +
      "received in the calendar year, also what was kept after a cancellation, with your " +
      "corrections.",
    limits,
  );

  const issued = tableOf(invoiceTable(invoices, period), {
    none: `No invoice was issued in ${name}.`,
  });
  const invoicing = section(
    "Invoices, for the tax adviser",
    "By the date on the invoice. An invoice is not a payment: a session paid by credit has one too. " +
      (owedInvoices > 0
        ? `${plural(owedInvoices, "cancellation invoice is", "cancellation invoices are")} still owed: see the settings, "All invoices".`
        : "No cancellation invoice is owed."),
    issued,
  );

  const asked = requestMonths(report, year);
  const trials = get("trials.done");
  const leads = get("customers.new") + get("customers.returning");
  const answered = requestsOf(totals, "confirmed");
  const sales = section(
    "Sales",
    `Requests count in the month in which they were made, whenever the session is. ` +
      "A lead who comes back is known by an earlier paid session that is still kept, which is " +
      "about 90 days; so is a trial that led to a paid session.",
    tiles([
      {
        label: "Requests",
        value: requestsOf(totals, "all").toLocaleString("en-GB"),
        note: `${periodName(before)}: ${requestsOf(earlier, "all")}`,
      },
      { label: "Confirmed", value: shareText(answered, requestsOf(totals, "all")) },
      {
        label: "Trials followed by a paid session",
        value: shareText(get("trials.converted"), trials),
        note: `Of trials that took place in ${name}`,
      },
      {
        label: "Paid sessions of returning leads",
        value: shareText(get("customers.returning"), leads),
        note: `Of paid sessions in ${name}, late cancelled ones included`,
      },
    ]),
    pair(
      columnChart({
        title: `Requests by the month they were made, ${year}`,
        labels: asked.map(({ label }) => label),
        series: [
          { name: "Paid session", color: 1, values: asked.map(({ play }) => play) },
          { name: "Trial", color: 3, values: asked.map(({ trial }) => trial) },
        ],
        show: String,
        chosen,
        empty: `No request in ${year}.`,
      }),
      tableOf(requestTable(totals, period)),
    ),
    pair(
      columnChart({
        title: `Days from the request to the session, ${name}`,
        labels: leadNames,
        series: [{ name: "requests", color: 1, values: leadCounts(totals) }],
        show: String,
        empty: `No request in ${name}.`,
      }),
      tableOf(leadTable(totals, period)),
    ),
    pair(
      requestsOf(totals, "all") > 0
        ? tableOf(askedTable(totals, period), { shade: true })
        : tableOf({ ...askedTable(totals, period), rows: [] }, { none: `No request in ${name}.` }),
      tableOf(waitingTable(report, start), { none: "Nothing waits." }),
    ),
  );

  const { prepareMinutes } = report.settings;
  const hosting = section(
    "Hosting",
    `The host's fee alone, not the price of the session. An hour of yours is the time inside plus ` +
      `${prepareMinutes} minutes to prepare each session; you can change that below.`,
    tableOf(hostingTable(totals, period, prepareMinutes)),
  );

  const reported = get("played.n");
  const took = get("trials.done") + sessionsOf(totals, ["done"]);
  const measured = get("played.measured");
  const nothing = `No session of ${name} was reported as played.`;
  const played = section(
    "Sessions as played",
    "What the game server counted, for all players of a session together, in the month of the " +
      "session; from the first release that counts. Players: the most at the same time. Minutes: " +
      "with the game running, without lobby and pauses. A session of which nothing was reported " +
      "had nobody in it, or the game server could not say.",
    ...(reported === 0
      ? [element("p", nothing, "none-yet")]
      : [
          tiles([
            { label: "Reported, of sessions that took place", value: shareText(reported, took) },
            {
              label: "Players on booked seats",
              value: shareText(get("played.players"), get("played.seats")),
            },
            {
              label: "Played, on average",
              value: hoursText(get("played.minutes") / reported),
              note: `${hoursText(get("played.minutes"))} in all`,
            },
            {
              label: "Sessions won at least once",
              value: shareText(get("played.wonOnce"), reported),
              note: `${plural(get("played.runs"), "run")} begun from the start, ${get("played.won")} won. A retry from a checkpoint is not counted`,
            },
            {
              label: "Loading, on average",
              value:
                measured === 0
                  ? "–"
                  : `${Math.round(get("played.loadSeconds") / measured)} seconds`,
              note: "Until the game could be played",
            },
            {
              label: "Players who came back",
              value: plural(get("played.reconnects"), "time"),
              note: "Connection lost, or page loaded again",
            },
          ]),
          pair(
            columnChart({
              title: `Where parties fell, by floor, ${name}`,
              labels: FLOORS.map((floor) =>
                floor === 0 ? "Surface" : floor === CASTING_HALL ? "Hall" : String(floor),
              ),
              series: [
                {
                  ...{ name: "times", color: 1 },
                  values: FLOORS.map((floor) => totals[`fell.${floor}`] ?? 0),
                },
              ],
              show: String,
              empty: "No party fell.",
            }),
            tableOf(floorTable(totals, period)),
          ),
          pair(
            tableOf(playedTable(report, period, start), {
              none: "None is kept one by one any more: that is so for about 90 days.",
            }),
            tableOf(healthTable(totals, period)),
          ),
        ]),
  );

  const stays = get("stays.n");
  const failures = failureTable(report, period, start);
  const none = "None. The latest hundred are kept.";
  const crashes = section(
    "Crash-free stays",
    "One person's stay in one booked or test session counts once. It is crash-free if no error " +
      "stopped the game, the picture was not lost for good, our server did not restart, and the " +
      "person was not cut off for over a minute because of us. Sessions count once their time is " +
      "over, the latest failures at once. The words of an error are in the game server's log for " +
      "14 days.",
    ...(stays === 0
      ? [element("p", `No stay was counted in ${name}.`, "none-yet"), tableOf(failures, { none })]
      : [
          tiles([
            {
              label: "Crash-free",
              value: `${crashFree(stays, get("stays.failed"))}%`,
              note:
                `Rests on ${plural(stays, "stay")}. Goal: above ${CRASH_FREE_GOAL.percent}%, ` +
                `over at least ${CRASH_FREE_GOAL.stays}`,
            },
            { label: "Stays with a failure", value: String(get("stays.failed")) },
            {
              label: "Sessions cut off by a crash of our server",
              value: String(get("stays.crashes")),
            },
            {
              label: "Our server stood still",
              value: plural(get("stays.stalls"), "time"),
              note: "For 5 seconds or more",
            },
          ]),
          pair(tableOf(stayMonths(report, year)), tableOf(failureKinds(totals, period))),
          pair(
            tableOf(failures, { none }),
            tableOf(stayVersions(totals, period), { none: "Versions are kept for a year." }),
          ),
        ]),
  );
  return [top, money, tax, invoicing, sales, hosting, played, crashes];
}

export function reportPanel(
  api: OperatorApi,
  panel: Panel,
  invoicing: { list(): readonly Invoice[] },
) {
  const page = byId("report");
  const year = byId<HTMLSelectElement>("report-year");
  const month = byId<HTMLSelectElement>("report-month");
  const mail = byId<HTMLInputElement>("report-mail");
  const note = byId("report-note");
  const correctNote = byId("report-correct-note");
  /** What was sent last and is not known to have arrived: the same again keeps its id. */
  let sending: { id: string; what: string } | undefined;
  const number = (id: string): HTMLInputElement => byId(`report-${id}`);
  let report: Report | undefined;
  let loading = false;

  function render(): void {
    if (!report) return;
    hideTip();
    page.replaceChildren(...reportPage(report, invoicing.list(), month.value || year.value));
  }

  const option = (value: string, text: string): HTMLOptionElement => {
    const node = element("option", text);
    node.value = value;
    return node;
  };

  /** The months of the chosen year; `keep`: the same month as before, if there was one. */
  function fillMonths(keep: string): void {
    const months = monthsOf(year.value).map((name) =>
      option(name, periodName(name).split(" ")[0]!),
    );
    month.replaceChildren(option("", "Whole year"), ...months);
    month.value = keep && `${year.value}${keep.slice(4)}`;
  }

  function fillSettings({ settings, now: read, month: now, mailed }: Report): void {
    const running = Number(now.slice(0, 4));
    number("prepare").value = String(settings.prepareMinutes);
    mail.checked = settings.mail;
    for (const [id, of] of [
      ["other-last", running - 1],
      ["other-this", running],
    ] as const) {
      number(id).labels![0]!.textContent = `Other turnover of yours in ${of}, EUR (for § 19)`;
      number(id).value = String(settings.otherTurnover[of] ?? 0);
    }
    const day = number("correct-day");
    day.max = germanDay(Date.parse(read));
    day.min = `${running - 1}-01-01`;
    day.value ||= day.max;
    correctNote.textContent = "";
    note.textContent = mailed?.failed
      ? `The mail for ${periodName(mailed.month)} could not be sent.`
      : "";
  }

  async function load(): Promise<void> {
    const still = panel.still();
    let found: Report;
    try {
      found = await api.reports();
    } catch (error) {
      // The pages can be newer than the service for a moment.
      if (!(error instanceof ApiError) || error.reason !== "not-found") throw error;
      page.replaceChildren(element("p", "The service has no reports yet. Try again in a while."));
      return;
    }
    if (!still()) return;
    const first = !report;
    const was = { year: year.value, month: month.value };
    report = found;
    const years = yearsOf(found);
    year.replaceChildren(...years.map((name) => option(name, name)));
    year.value = first || !years.includes(was.year) ? found.month.slice(0, 4) : was.year;
    fillMonths(first ? found.month : was.month);
    fillSettings(found);
    render();
  }

  function reload(button: HTMLButtonElement | null): void {
    if (loading) return;
    loading = true;
    void panel.act(button, load).finally(() => (loading = false));
  }

  year.onchange = () => {
    fillMonths(month.value);
    render();
  };
  month.onchange = render;
  byId("report-load").onclick = () => reload(byId<HTMLButtonElement>("report-load"));
  byId("report-print").onclick = () => {
    hideTip();
    print();
  };
  byId<HTMLFormElement>("report-correct").onsubmit = (event) => {
    event.preventDefault();
    if (!report) return;
    const correction = {
      day: number("correct-day").value,
      cents: Math.round(Number(number("correct-eur").value) * 100),
      why: byId<HTMLSelectElement>("report-correct-why").value as CorrectionReason,
    };
    if (correction.why === "paid-back" && correction.cents > 0) {
      correctNote.textContent = "Money paid back needs a minus.";
      return;
    }
    void panel.act(byId<HTMLButtonElement>("report-correct-save"), async () => {
      const still = panel.still();
      const what = JSON.stringify(correction);
      if (sending?.what !== what) {
        // Not `randomUUID`, which plain http on another host does not have.
        const id = [...crypto.getRandomValues(new Uint8Array(16))]
          .map((byte) => byte.toString(16).padStart(2, "0"))
          .join("");
        sending = { id, what };
      }
      await api.correct({ id: sending.id, ...correction });
      sending = undefined;
      if (!still()) return;
      number("correct-eur").value = "";
      await load();
      if (still()) correctNote.textContent = "Added.";
    });
  };
  byId<HTMLFormElement>("report-settings").onsubmit = (event) => {
    event.preventDefault();
    if (!report) return;
    const running = Number(report.month.slice(0, 4));
    const settings = {
      prepareMinutes: Number(number("prepare").value),
      mail: mail.checked,
      otherTurnover: {
        ...report.settings.otherTurnover,
        [running - 1]: Number(number("other-last").value),
        [running]: Number(number("other-this").value),
      },
    };
    void panel.act(byId<HTMLButtonElement>("report-save"), async () => {
      const still = panel.still();
      await api.saveReportSettings(settings);
      await load();
      if (still()) note.textContent = "Saved.";
    });
  };

  return {
    /** Somebody looks at them. */
    open: (): void => reload(null),
    forget(): void {
      report = undefined;
      sending = undefined;
      hideTip();
      page.replaceChildren();
      year.replaceChildren();
      month.replaceChildren();
      byId<HTMLFormElement>("report-settings").reset();
      byId<HTMLFormElement>("report-correct").reset();
      correctNote.textContent = "";
      note.textContent = "";
    },
  };
}
