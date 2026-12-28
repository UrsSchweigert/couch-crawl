/** The list of addresses whose requests get a discount. The words are functions without DOM. */
import { ApiError } from "../account/api";
import { byId, confirmer, element } from "../account/ui";
import { dayName, germanDay } from "../account/words";
import type { Discount, OperatorApi } from "./api";
import type { Panel } from "./panel";

/** "20% off, until 31 Jan 2027" */
export function discountLine({ percent, until, ended, thanks }: Discount): string {
  const less = percent === 100 ? "100% off: free of charge" : `${percent}% off`;
  const off = thanks ? `Thank-you for a testimonial: ${less}` : less;
  if (!until) return `${off}, no end date`;
  return ended ? `${off}, ended after ${dayName(until)}` : `${off}, until ${dayName(until)}`;
}

export function discountPanel(api: OperatorApi, panel: Panel) {
  const section = byId("discounts");
  const list = section.querySelector("ul")!;
  const form = byId<HTMLFormElement>("discount-form");
  const email = byId<HTMLInputElement>("discount-email");
  const percent = byId<HTMLInputElement>("discount-percent");
  const until = byId<HTMLInputElement>("discount-until");
  const save = byId<HTMLButtonElement>("discount-save");
  const stop = byId<HTMLButtonElement>("discount-stop");
  const note = byId("discount-note");
  const confirm = confirmer(() => render());
  let discounts: Discount[] = [];
  /** The address whose entry is in the form. */
  let editing: string | undefined;

  function edit(entry: Discount | undefined): void {
    editing = entry?.email;
    email.value = entry?.email ?? "";
    // The address is what it is kept under: another one is another entry.
    email.readOnly = !!entry;
    percent.value = entry ? String(entry.percent) : "";
    until.value = entry?.until ?? "";
    until.min = germanDay(Date.now());
    save.textContent = entry ? "Save the change" : "Add the discount";
    stop.hidden = !entry;
  }

  function item(entry: Discount): HTMLLIElement {
    const { email: address, ended, thanks } = entry;
    const change = element("button", "Edit");
    change.type = "button";
    change.setAttribute("aria-label", `Edit the discount of ${address}`);
    change.onclick = () => {
      note.textContent = "";
      edit(entry);
      percent.focus();
    };
    const remove = element("button");
    remove.type = "button";
    confirm.twice(remove, `remove:${thanks ? "thanks:" : ""}${address}`, "Remove", () => {
      void panel.act(remove, async () => {
        const still = panel.still();
        await api.removeDiscount(address, thanks);
        if (!still()) return;
        if (editing === address && !thanks) edit(undefined);
        await load();
        if (still()) note.textContent = `Removed: ${address}. Bookings already requested keep it.`;
      });
    });
    const acts = element("div", "", "line");
    // What a team lead gave is as it is: another one of ours can be entered beside it.
    acts.append(...(thanks ? [] : [change]), remove);
    const row = element("li");
    row.append(
      element("strong", address),
      element("p", discountLine(entry), ended ? "warn" : ""),
      acts,
    );
    return row;
  }

  function render(): void {
    byId("discount-none").hidden = discounts.length > 0;
    list.replaceChildren(...discounts.map(item));
  }

  async function load(): Promise<void> {
    const still = panel.still();
    let found: Discount[] | undefined;
    try {
      found = await api.discounts();
    } catch (error) {
      // A service that is older than this page knows of none.
      if (!(error instanceof ApiError) || error.reason !== "not-found") throw error;
    }
    if (!still()) return;
    section.hidden = !found;
    discounts = found ?? [];
    render();
  }

  form.onsubmit = (event) => {
    event.preventDefault();
    note.textContent = "";
    const address = email.value.trim();
    const last = until.value;
    void panel.act(save, async () => {
      const still = panel.still();
      await api.putDiscount({
        ...{ email: address, percent: Number(percent.value) },
        ...(last ? { until: last } : {}),
      });
      if (!still()) return;
      edit(undefined);
      await load();
      if (still()) note.textContent = `Saved: ${address}. It counts for requests from now on.`;
    });
  };
  stop.onclick = () => {
    note.textContent = "";
    edit(undefined);
  };
  edit(undefined);

  return {
    load,
    forget(): void {
      discounts = [];
      note.textContent = "";
      confirm.reset();
      edit(undefined);
      render();
    },
  };
}
