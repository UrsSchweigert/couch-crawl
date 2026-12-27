/**
 * Opening times, hosting times, closed dates and capacity: one form, saved as one. And the switch for
 * automatic confirmation, which counts at once.
 */
import { byId, element } from "../account/ui";
import type { Opening, OperatorApi } from "./api";
import { DAY_NAMES, automaticNotes, closedDaySpan, fromRows, toRows, type Row } from "./hours";
import type { Panel } from "./panel";

export function openingPanel(api: OperatorApi, panel: Panel) {
  const hoursNote = byId("hours-note");
  const capacity = byId<HTMLInputElement>("capacity");
  const closedDate = byId<HTMLInputElement>("closed-date");
  /** Today's, see `hours.ts`. */
  const offset = -new Date().getTimezoneOffset();
  /** The opening times as they stand in the form; only loading and saving replace them. */
  let rows: Row[] = [];
  let hosting: Row[] = [];
  let closed: string[] = [];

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

  const renderOpen = (): void =>
    renderWindows("windows", rows, "No window: nothing can be booked.");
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

  const automatic = byId<HTMLInputElement>("automatic");
  const automaticSaid = byId("automatic-said");
  /** As the service has it. */
  let isOn = false;

  function showAutomatic(state: Opening["automatic"]): void {
    byId("automatic-part").hidden = !state;
    if (!state) return;
    automatic.checked = isOn = state.on;
    const { warning, note } = automaticNotes(state);
    byId("automatic-warning").textContent = warning;
    byId("automatic-warning").hidden = !warning;
    byId("automatic-note").textContent = note;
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

  async function load(): Promise<void> {
    const still = panel.still();
    const opening = await api.opening();
    if (!still()) return;
    rows = toRows(opening.windows, offset);
    hosting = toRows(opening.hosting, offset);
    closed = [...opening.closed].sort();
    capacity.value = String(opening.capacity);
    showAutomatic(opening.automatic);
    renderOpen();
    renderHosting();
    renderClosed();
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
  automatic.onchange = () => {
    const on = automatic.checked;
    automaticSaid.textContent = "";
    // Until it is saved it shows what counts.
    automatic.checked = isOn;
    void panel.act(null, async () => {
      const still = panel.still();
      await api.setAutomatic(on);
      if (!still()) return;
      automatic.checked = isOn = on;
      automaticSaid.textContent = on ? "Saved: it is on." : "Saved: it is off.";
    });
  };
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
    void panel.act(byId<HTMLButtonElement>("save-opening"), async () => {
      const still = panel.still();
      await api.setOpening({ windows, hosting: hosted, closed, capacity: sessions });
      if (!still()) return;
      await load();
      if (!still()) return;
      hoursNote.textContent = "Saved.";
    });
  };

  byId("zone-note").textContent =
    "Weekly, in your time zone. An end of 00:00 is midnight; an end before the start runs into " +
    "the next day. The times are kept in UTC: where clocks change, they show an hour later or " +
    "earlier.";
  byId("closed-note").textContent =
    `A closed date shuts that day in UTC: ${closedDaySpan(offset)}.`;

  return {
    load,
    forget: (): void => void (hoursNote.textContent = automaticSaid.textContent = ""),
  };
}
