/**
 * The mails with a team lead, under the line of a booking. What somebody wrote is a stranger's:
 * it goes in as text, and nothing in it is a link, a picture or a file.
 */
import { element } from "../account/ui";
import { timeRange } from "../account/words";
import type { KeptMail, OperatorApi, OperatorBooking } from "./api";
import type { Panel } from "./panel";
import { shortDay } from "./table";
import { MAILS } from "./talks";

export type MailKind = "sent" | "received";

const SENT_NOTE =
  "Kept for 90 days. Sign-in codes are not kept, and neither were mails from before this list " +
  "existed (December 2026).";
const RECEIVED_NOTE =
  "Kept for 90 days, as text only. Each one goes to your own inbox too: answer there, and open " +
  "files there.";
const NOT_RECEIVING =
  "Receiving is not set up yet: answers go to your own inbox only. " +
  "Run infra/aws/setup_replies.py once to have them here as well.";

export function mailPanel(api: OperatorApi, panel: Panel) {
  /** By booking, with how many there were: more or fewer means asking again. */
  const loaded = new Map<string, { count: string; mails: KeptMail[] }>();
  const loading = new Set<string>();
  /** Mails whose text is shown. */
  const open = new Set<string>();

  const countOf = ({ mails }: OperatorBooking): string => `${mails?.sent},${mails?.received}`;

  function load(booking: OperatorBooking): void {
    const { id } = booking;
    const count = countOf(booking);
    if (loading.has(id) || loaded.get(id)?.count === count) return;
    loading.add(id);
    const still = panel.still();
    void panel.act(null, async () => {
      try {
        const mails = await api.mails(id);
        if (still()) loaded.set(id, { count, mails });
      } catch (error) {
        // Not again by itself: the next change or the next opening asks anew.
        if (still()) loaded.set(id, { count, mails: loaded.get(id)?.mails ?? [] });
        throw error;
      } finally {
        loading.delete(id);
        if (still()) panel.changed();
      }
    });
  }

  function item(mail: KeptMail): HTMLElement {
    const row = element("details", "", "mail");
    row.open = open.has(mail.id);
    row.ontoggle = () => void (row.open ? open.add(mail.id) : open.delete(mail.id));
    const summary = element("summary");
    summary.dataset.key = `mail:${mail.id}`;
    const at = new Date(mail.at);
    const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const subject = element("b", mail.subject || "(no subject)");
    subject.dir = "auto";
    summary.append(element("time", `${shortDay(mail.at)}, ${time}`), subject);
    const notes = [
      mail.outcome === "failed" && "Not sent: the mail service refused it.",
      mail.outcome === "unknown" && "It is not known whether it went out.",
      mail.received && `From ${mail.from || "an unknown address"}.`,
      mail.guessed && "Found by the sender's address: it may be about another booking.",
      mail.doubtful && "Careful: the checks speak against this sender.",
      mail.received && !mail.forwarded && "Not in your own inbox yet.",
      mail.files.length > 0 && `Files: ${mail.files.join(", ")}.`,
    ].filter((note) => typeof note === "string");
    const trouble = mail.outcome || mail.doubtful || (mail.received && !mail.forwarded);
    if (notes.length > 0) summary.append(element("span", notes.join(" "), trouble ? "warn" : ""));
    const text = element("pre", mail.text ?? "The text is not there any more.");
    text.dir = "auto";
    row.append(summary, text);
    if (mail.talk) {
      const answer = element("a", 'Answer it under "Mails"');
      answer.href = `${MAILS}/${mail.talk}`;
      row.append(answer);
    }
    return row;
  }

  function section(booking: OperatorBooking, kind: MailKind, receiving: boolean): HTMLElement {
    const part = element("section", "", "mails");
    const received = kind === "received";
    const title = `Mails ${received ? "received from" : "sent to"} ${booking.email}`;
    part.setAttribute("aria-label", `${title}, ${timeRange(booking)}`);
    part.append(element("h3", title));
    part.append(
      element("p", received ? (receiving ? RECEIVED_NOTE : NOT_RECEIVING) : SENT_NOTE, "about"),
    );
    load(booking);
    const mails = loaded.get(booking.id)?.mails.filter((m) => m.received === received);
    if (!mails) part.append(element("p", "Loading…"));
    else if (mails.length === 0) part.append(element("p", "None."));
    else part.append(...mails.map(item));
    return part;
  }

  return {
    section,
    /** Asks again at the next look, as after a failure. */
    stale: (booking: string): void => void loaded.delete(booking),
    forget(): void {
      loaded.clear();
      loading.clear();
      open.clear();
    },
  };
}
