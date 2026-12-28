/** What team leads wrote after their sessions. The words are functions without DOM. */
import { ApiError } from "../account/api";
import { byId, confirmer, element } from "../account/ui";
import { dayName, germanDay } from "../account/words";
import type { Feedback, OperatorApi } from "./api";
import type { Panel } from "./panel";

/** Who a testimonial is from, as they want it shown. */
export const shownAs = ({ name, role, company }: Feedback): string =>
  [name, role, company].filter(Boolean).join(", ") || "no name given";

/** What has to be known before a testimonial is used anywhere. */
export function useText({ publish, knew }: Feedback): string {
  const may = publish ? "May be published." : "Not to be published: they have not allowed it.";
  const when = knew
    ? "Written after they knew of the discount, from an earlier testimonial."
    : "Written before their account page had told them of a discount.";
  const label = publish
    ? " They were offered a discount for it afterwards: say so beside it if you publish it."
    : "";
  return `${may} ${when}${label}`;
}

export function feedbackPanel(api: OperatorApi, panel: Panel) {
  const section = byId("feedback");
  const note = byId("feedback-note");
  const confirm = confirmer(() => render());
  let entries: Feedback[] = [];

  function item(entry: Feedback): HTMLLIElement {
    const { id, email, at, feedback, testimonial } = entry;
    const row = element("li");
    row.append(element("strong", `${email}, ${dayName(germanDay(Date.parse(at)))}`));
    if (testimonial) {
      row.append(
        element("h4", "Testimonial"),
        element("pre", testimonial),
        element("p", `From: ${shownAs(entry)}`),
        element("p", useText(entry), entry.publish ? "" : "warn"),
      );
    }
    if (feedback) row.append(element("h4", "Feedback, for us only"), element("pre", feedback));
    const remove = element("button");
    remove.type = "button";
    confirm.twice(remove, `feedback:${id}`, "Delete", () => {
      void panel.act(remove, async () => {
        const still = panel.still();
        await api.removeFeedback(id);
        if (!still()) return;
        await load();
        if (still()) note.textContent = "Deleted.";
      });
    });
    const acts = element("div", "", "line");
    acts.append(remove);
    row.append(acts);
    return row;
  }

  function render(): void {
    byId("feedback-none").hidden = entries.length > 0;
    section.querySelector("ul")!.replaceChildren(...entries.map(item));
  }

  async function load(): Promise<void> {
    const still = panel.still();
    let found: Feedback[] | undefined;
    try {
      found = await api.feedback();
    } catch (error) {
      // A service that is older than this page knows of none.
      if (!(error instanceof ApiError) || error.reason !== "not-found") throw error;
    }
    if (!still()) return;
    section.hidden = !found;
    entries = found ?? [];
    render();
  }

  return {
    load,
    forget(): void {
      entries = [];
      note.textContent = "";
      confirm.reset();
      render();
    },
  };
}
