/**
 * Money that is due to team leads after they cancelled (#115), above the table: how much, to whom,
 * for which invoice and until when. The page sends none. The words are functions without DOM, for
 * the tests.
 */
import { byId, confirmer, element } from "../account/ui";
import { centsText, dayName, germanDay, momentText } from "../account/words";
import type { OperatorApi, Refund } from "./api";
import type { Panel } from "./panel";

/** What is left to be sent of it. */
export const leftOf = ({ cents, sent = 0 }: Refund): number => Math.max(cents - sent, 0);

export const isOverdue = ({ by }: Refund, now: number): boolean => germanDay(now) > by;

/** Everything about one that is still to be sent, the most important first. */
export function refundLines(refund: Refund, now: number): string[] {
  const { percent, sent, since, by, number, byHand, disputed, company, email } = refund;
  const left = centsText(leftOf(refund));
  const words = [
    `To ${[company, email].filter(Boolean).join(", ")}.`,
    `${isOverdue(refund, now) ? "Overdue: it had to be there" : "It has to be there"} by ${dayName(by)}.`,
    `${percent}% of what was paid with money, cancelled on ${dayName(germanDay(Date.parse(since)))}.`,
  ];
  if (sent) words.push(`${centsText(sent)} of ${centsText(refund.cents)} have gone back already.`);
  words.push(
    byHand
      ? `It was not paid through Stripe: send ${left} yourself, the way it came, then mark it as sent.`
      : `Open invoice ${number ?? "of this booking"} in Stripe, go to its payment, choose "Refund" and ` +
          `enter ${left}. This note goes by itself once Stripe says that it was sent.`,
  );
  if (disputed) {
    words.push("The payer's bank disputes the payment. Send nothing before that is decided.");
  }
  return words;
}

export function refundPanel(api: OperatorApi, panel: Panel, reload: () => Promise<void>) {
  const section = byId("refunds");
  const list = section.querySelector("ul")!;
  const confirm = confirmer(() => render());
  let refunds: Refund[] = [];
  let listed = "";

  function item(refund: Refund): HTMLLIElement {
    const { booking, start, dashboard, byHand } = refund;
    const node = element("li");
    const [to, due, ...more] = refundLines(refund, Date.now());
    node.append(
      element("h3", `Pay back ${centsText(leftOf(refund))}`),
      element("p", to),
      element("p", due, isOverdue(refund, Date.now()) ? "warn" : ""),
      ...more.map((text) => element("p", text)),
      element("p", `Session: ${momentText(start)}`),
    );
    if (dashboard) {
      const anchor = element("a", "Open the invoice in Stripe");
      anchor.href = dashboard;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      node.append(anchor);
    }
    if (byHand) {
      const mark = element("button", "Mark as sent");
      mark.type = "button";
      const work = (): void =>
        void panel.act(mark, async () => {
          const still = panel.still();
          await api.markSent(booking);
          if (!still()) return;
          await reload();
          panel.say("Marked as sent, and taken off the money received in the reports.");
        });
      confirm.twice(mark, booking, "Mark as sent", work);
      node.append(mark);
    }
    return node;
  }

  function render(): void {
    const due = refunds.filter(({ done }) => !done);
    section.hidden = due.length === 0;
    const now = JSON.stringify([due, confirm.armed, germanDay(Date.now())]);
    if (now === listed) return;
    listed = now;
    list.replaceChildren(...due.map(item));
  }

  return {
    show(found: Refund[] = []): void {
      refunds = found;
      render();
    },
    /** Somebody is about to tap a second time. */
    get busy(): boolean {
      return !!confirm.armed;
    },
    forget(): void {
      confirm.reset();
      refunds = [];
      render();
    },
  };
}
