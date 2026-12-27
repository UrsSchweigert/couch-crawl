/**
 * Sessions of which it is not clear whether they failed through our fault (#129), above the table:
 * nothing came back by itself, and the operator says whether it does. The words are functions
 * without DOM, for the tests.
 */
import { FAILED_MINUTES, type Doubt } from "@couch-crawl/protocol";
import { byId, confirmer, element } from "../account/ui";
import { bookingName, timeRange } from "../account/words";
import type { OperatorApi, OperatorBooking } from "./api";
import type { Panel } from "./panel";

type Look = NonNullable<OperatorBooking["look"]>;

const minutes = ([least, most]: [number, number]): string =>
  least === most ? `${least} minutes` : `between ${least} and ${most} minutes`;

const REASONS: Record<Doubt, (look: Look) => string> = {
  maybe: ({ away = [0, 0] }) =>
    `The game server did not answer for ${minutes(away)} of the booked time. From ${FAILED_MINUTES} minutes on a session counts as failed.`,
  unwatched: () =>
    "Nobody looked whether the game server was there: our own watch did not run in that time.",
  gap: () =>
    "For more than 10 minutes in a row nobody looked whether the game server was there: our own watch did not run then.",
  spoke: () =>
    "The game server did not answer us, but we heard from it in that time. The game may have gone on.",
  unseen: ({ away = [0, 0] }) =>
    `The game server did not answer for ${minutes(away)}, but no page with the link asked for the session in that time.`,
  stopped: ({ away = [0, 0] }) =>
    `The game server did not answer for ${minutes(away)}, but nobody had played for a while before. A page left open may have asked for the session.`,
  ended: ({ away = [0, 0] }) =>
    `The game server did not answer for ${minutes(away)}, but the team lead has ended the session.`,
  "unknown-end": () =>
    "The game server has not told us whether the team lead had ended the session by then.",
  given: () =>
    "Since the session began you gave this team lead a credit, or entered money that you paid back. If that was for this session, choose that nothing comes back.",
  "money-back": () => "Money has gone back for this session, or the payer's bank disputes it.",
  "not-opened": () =>
    "A page with the link asked for the session, but it never opened on the game server.",
  "game-failed": ({ hit = [0, 0] }) =>
    `The game failed for ${hit[0]} of ${hit[1]} ${hit[1] === 1 ? "person" : "people"}, and the team did not win.`,
};

/** Why it needs a look, one sentence or two for each reason. */
export function lookLines(look: Look): string[] {
  const { doubts, spent } = look;
  // It may have gone back only after it was judged.
  const all = spent && !doubts.includes("money-back") ? [...doubts, "money-back" as const] : doubts;
  return all.map((why) => REASONS[why](look));
}

/** The first button and what its second tap does; undefined where nothing more may come back. */
export function giveBack({
  kind,
  look,
  discount,
}: Pick<OperatorBooking, "kind" | "look" | "discount">):
  { label: string; outcome: string } | undefined {
  if (!look || look.spent) return undefined;
  // Nothing was paid, so nothing can come back.
  if (kind === "play" && discount?.percent === 100) {
    return {
      label: "Say sorry and invite again",
      outcome: "the team lead gets a mail that invites them to ask for a new session",
    };
  }
  return kind === "trial"
    ? {
        label: "Say sorry and invite again",
        outcome: "the team lead gets a mail that invites them to another free trial",
      }
    : {
        label: "Give it back",
        outcome:
          look.given === undefined
            ? "all that was paid comes back as credit, and the team lead gets a mail"
            : "all that was paid comes back as credit, on top of what you gave already, and the team lead gets a mail",
      };
}

export function lookPanel(api: OperatorApi, panel: Panel, reload: () => Promise<void>) {
  const section = byId("looks");
  const list = section.querySelector("ul")!;
  const confirm = confirmer(() => render());
  let waiting: OperatorBooking[] = [];
  let listed = "";

  function button(booking: OperatorBooking, back: boolean, label: string, outcome: string) {
    const node = element("button", label);
    node.type = "button";
    const work = (): void =>
      void panel.act(node, async () => {
        const still = panel.still();
        await api.settleLook(booking.id, back, booking.look?.given);
        if (!still()) return;
        await reload();
        panel.say(back ? "Done. The team lead got a mail." : "Done. Nothing comes back.");
      });
    // Something given in between: that is another question.
    confirm.twice(node, `${back}:${booking.id}:${booking.look?.given ?? ""}`, label, work, outcome);
    return node;
  }

  function item(booking: OperatorBooking): HTMLLIElement {
    const { email, billing } = booking;
    const node = element("li");
    node.append(
      element("h3", `Look at this: ${[billing?.company, email].filter(Boolean).join(", ")}`),
      element("p", `${bookingName(booking)}. ${timeRange(booking)}`),
      ...lookLines(booking.look!).map((text) => element("p", text)),
    );
    const give = giveBack(booking);
    if (!give) node.append(element("p", "Nothing more can be given back for it here.", "warn"));
    else node.append(button(booking, true, give.label, give.outcome));
    const nothing = "the team lead hears nothing, and this note goes";
    node.append(button(booking, false, "Nothing comes back", nothing));
    return node;
  }

  function render(): void {
    section.hidden = waiting.length === 0;
    const now = JSON.stringify([waiting, confirm.armed]);
    if (now === listed) return;
    listed = now;
    list.replaceChildren(...waiting.map(item));
  }

  return {
    show(bookings: OperatorBooking[]): void {
      waiting = bookings.filter(({ look }) => look);
      render();
    },
    /** Somebody is about to tap a second time. */
    get busy(): boolean {
      return !!confirm.armed;
    },
    forget(): void {
      confirm.reset();
      waiting = [];
      render();
    },
  };
}
