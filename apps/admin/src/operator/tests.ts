/**
 * The operator's own sessions on the live game server: a button in the bar, and a section that is
 * there only while one runs. They are no bookings, so the table knows nothing of them.
 */
import type { TestSession } from "../account/api";
import { byId, confirmer, element } from "../account/ui";
import { timeOfDay } from "../account/words";
import type { OperatorApi } from "./api";
import type { Panel } from "./panel";

/** Opens the controls for whoever is signed in there as the operator; it holds no key. */
export const leadLink = (id: string, page: string): string =>
  new URL(`account.html?session=${encodeURIComponent(id)}`, page).href;

export function testPanel(api: OperatorApi, panel: Panel, reload: () => Promise<void>) {
  const make = byId<HTMLButtonElement>("make-test");
  const section = byId<HTMLDetailsElement>("tests");
  const list = section.querySelector("ul")!;
  const confirm = confirmer(() => render());
  let tests: TestSession[] = [];
  let listed = "";

  function linkRow(name: string, link: string, about: string): HTMLElement {
    const row = element("p", `${name}: `);
    const anchor = element("a", link);
    anchor.href = link;
    anchor.target = "_blank";
    anchor.rel = "noopener";
    const copy = element("button", "Copy");
    copy.type = "button";
    copy.setAttribute("aria-label", `Copy the link: ${name}`);
    copy.onclick = () =>
      void navigator.clipboard.writeText(link).then(
        () => panel.say("Link copied."),
        () => panel.say(`The browser did not let it be copied: ${link}`),
      );
    row.append(anchor, " ", copy, element("small", about));
    return row;
  }

  function item({ id, start, end, link }: TestSession): HTMLLIElement {
    const node = element("li");
    const stop = element("button", "End it");
    stop.type = "button";
    confirm.twice(
      stop,
      id,
      "End it",
      () =>
        void panel.act(stop, async () => {
          const still = panel.still();
          await api.endTest(id);
          if (!still()) return;
          await reload();
          panel.say("The test session is over within half a minute.");
        }),
    );
    node.append(
      element("h3", `Test session, ${timeOfDay(start)} to ${timeOfDay(end)}`),
      linkRow(
        "Team lead",
        leadLink(id, location.href),
        "The controls. Only for you: whoever opens it has to be signed in as the operator.",
      ),
      linkRow("Players", link, "One link for all, up to 10. Whoever has it can join."),
      stop,
    );
    return node;
  }

  function render(): void {
    const showing = JSON.stringify([tests, confirm.armed]);
    if (showing === listed) return;
    listed = showing;
    section.hidden = tests.length === 0;
    if (section.hidden) section.open = false;
    section.querySelector("summary")!.textContent = `Test sessions (${tests.length})`;
    list.replaceChildren(...tests.map(item));
  }

  make.onclick = () =>
    void panel.act(make, async () => {
      const still = panel.still();
      await api.makeTest();
      if (!still()) return;
      await reload();
      if (!still()) return;
      section.open = true;
      panel.say("The test session is there. Its links are above the bookings.");
      scrollTo({ top: 0 });
    });

  return {
    /** Undefined from a service that knows of none: then none can be made either. */
    show(found: TestSession[] | undefined): void {
      make.hidden = !found;
      tests = found ?? [];
      render();
    },
    /** Somebody is about to tap a second time. */
    get busy(): boolean {
      return !!confirm.armed;
    },
    forget(): void {
      confirm.reset();
      tests = [];
      make.hidden = true;
      render();
    },
  };
}
