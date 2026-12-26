/**
 * Trouble that is going on (docs/operator-alerts.md), above everything else in the panel, and the
 * button for a sample of the mails about it.
 */
import { byId, element } from "../account/ui";
import { momentText } from "../account/words";
import type { Alert, OperatorApi } from "./api";
import type { Panel } from "./panel";

export function alertPanel(api: OperatorApi, panel: Panel) {
  const section = byId("alerts");
  const list = section.querySelector("ul")!;
  const sample = byId<HTMLButtonElement>("alert-sample");
  let listed = "";

  function item({ title, what, first, since, told, held }: Alert): HTMLLIElement {
    const node = element("li");
    const steps = element("ol");
    steps.append(...first.map((step) => element("li", step)));
    const mailed = told
      ? "You got a mail about it."
      : held
        ? "No mail for now: you had several about it in the last hours."
        : "The mail about it has not gone out yet.";
    node.append(
      element("h3", title),
      element("p", `Since ${momentText(since)}. ${mailed}`),
      element("p", what),
      steps,
    );
    return node;
  }

  sample.onclick = () => {
    const still = panel.still();
    void panel.act(sample, async () => {
      await api.alertSample();
      if (still()) panel.say("A sample is on its way to your address.");
    });
  };

  /** Undefined from a service that watches nothing yet, or cannot say. */
  function show(alerts: Alert[] = []): void {
    const showing = JSON.stringify(alerts);
    if (showing === listed) return;
    listed = showing;
    section.hidden = alerts.length === 0;
    list.replaceChildren(...alerts.map(item));
  }

  return { show, forget: () => show([]) };
}
