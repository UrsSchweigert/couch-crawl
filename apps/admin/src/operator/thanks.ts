/**
 * The thank-you mail with the pictures of a session: the operator looks at them, leaves some out,
 * changes the words and sends it. Nothing is sent without that.
 */
import { ApiError, type Booking } from "../account/api";
import { gallery } from "../account/gallery";
import { byId, confirmer } from "../account/ui";
import { bookingName, timeRange } from "../account/words";
import type { OperatorApi, OperatorBooking } from "./api";
import type { Panel } from "./panel";

export function thanksPanel(api: OperatorApi, panel: Panel, reload: () => Promise<void>) {
  const section = byId("thanks");
  const subject = byId<HTMLInputElement>("thanks-subject");
  const body = byId<HTMLTextAreaElement>("thanks-body");
  const note = byId("thanks-note");
  const send = byId<HTMLButtonElement>("thanks-send");
  const confirm = confirmer(() => sendButton());
  let email = "";
  let thanked = false;
  let unsure = false;
  /** The words are the operator's own by now: they are not replaced. */
  let edited = false;
  /** Only the answer to the newest question counts. */
  let asked = 0;

  const pictures = gallery({
    api,
    list: byId("thanks-pictures"),
    act: panel.act,
    changed: reload,
    ticked: () => {
      confirm.reset();
      void panel.act(null, words);
    },
  });

  async function words(): Promise<void> {
    const question = ++asked;
    const { booking } = pictures;
    const chosen = pictures.chosen();
    const count = chosen.length === 1 ? "1 picture" : `${chosen.length} pictures`;
    note.textContent = thanked
      ? unsure
        ? "It is not known whether this mail went out. It is not sent again."
        : "This mail has been sent. It goes only once."
      : chosen.length === 0
        ? "Tick at least one picture."
        : `To ${email}, with ${count}.${edited ? " Check that your text still fits." : ""}`;
    sendButton();
    if (!booking || thanked || edited || chosen.length === 0) return;
    const draft = await api.thank({ booking: booking.id, pictures: chosen, preview: true });
    if (question !== asked || edited) return;
    subject.value = draft.subject;
    body.value = draft.body;
    sendButton();
  }

  function sendButton(): void {
    const { booking } = pictures;
    const ready = subject.value.trim() !== "" && body.value.trim() !== "";
    send.disabled = !booking || thanked || !ready || pictures.chosen().length === 0;
    confirm.twice(send, `thanks:${booking?.id}`, "Send the mail", () => {
      void panel.act(send, async () => {
        try {
          await api.thank({
            booking: booking!.id,
            pictures: pictures.chosen(),
            subject: subject.value,
            body: body.value,
          });
        } catch (error) {
          if (error instanceof ApiError && error.reason === "mail-unknown") {
            close();
            await reload();
          }
          throw error;
        }
        const to = email;
        close();
        await reload();
        panel.say(`The thank-you mail to ${to} is sent.`);
      });
    });
  }

  function close(): void {
    asked++;
    section.hidden = true;
    confirm.reset();
    pictures.close();
    subject.value = body.value = note.textContent = "";
    email = "";
  }

  for (const field of [subject, body]) {
    field.oninput = () => {
      edited = true;
      confirm.reset();
      sendButton();
    };
  }
  byId("thanks-close").onclick = close;

  return {
    open(booking: OperatorBooking): void {
      close();
      email = booking.email;
      thanked = !!booking.pictures?.thanked;
      unsure = !!booking.pictures?.unsure;
      edited = false;
      byId("thanks-title").textContent = `Pictures: ${bookingName(booking)}, ${timeRange(booking)}`;
      byId("thanks-mail").hidden = thanked;
      section.hidden = false;
      pictures.open(booking);
      section.scrollIntoView({ block: "start" });
      section.focus({ preventScroll: true });
      void panel.act(null, words);
    },
    follow(bookings: readonly Booking[]): void {
      const before = pictures.chosen().join();
      pictures.follow(bookings);
      if (!pictures.booking?.pictures?.list.length) {
        if (!section.hidden) close();
      } else if (pictures.chosen().join() !== before) void panel.act(null, words);
    },
    forget: close,
  };
}
