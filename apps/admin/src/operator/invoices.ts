/**
 * Invoices in the operator panel: the issuer's details, a preview before anything is sent, the
 * cancellation invoice and the list of what was issued.
 */
import { billingFields } from "../account/billing";
import { byId, confirmer, element } from "../account/ui";
import { bookingName, timeRange } from "../account/words";
import type { Draft, Invoice, OperatorApi, OperatorBooking, Settings } from "./api";
import type { Panel } from "./panel";

const TEXT_SETTINGS = [
  "name",
  "street",
  "zip",
  "city",
  "country",
  "email",
  "replyTo",
  "taxNumber",
  "vatId",
  "iban",
  "bic",
  "accountHolder",
] as const;

/** A PDF as an address that the browser can open; the one before is let go. */
let shown = "";
function pdfUrl(base64: string): string {
  URL.revokeObjectURL(shown);
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  shown = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  return shown;
}

/** What the draft on screen is for: a booking's invoice, or the cancellation of an invoice. */
type Target = { booking: OperatorBooking } | { cancel: string };

export function invoicePanel(api: OperatorApi, panel: Panel) {
  const list = byId("invoices");
  const section = byId("draft");
  const send = byId<HTMLButtonElement>("draft-send");
  const note = byId("settings-note");
  const buyer = billingFields("draft-");
  const confirm = confirmer(() => render());
  let invoices: Invoice[] = [];
  let target: Target | undefined;
  /** What was previewed, so that only that is sent. */
  let previewed = false;

  const field = (name: string): HTMLInputElement => byId(`set-${name}`);

  function close(): void {
    target = undefined;
    section.hidden = true;
    previewed = false;
    confirm.reset();
  }

  async function preview(): Promise<void> {
    if (!target) return;
    const draft: Draft =
      "booking" in target
        ? await api.invoice(target.booking.id, buyer.read(), true)
        : await api.storno(target.cancel, true);
    byId<HTMLAnchorElement>("draft-pdf").href = pdfUrl(draft.pdf);
    byId("draft-subject").textContent = draft.subject;
    byId("draft-body").textContent = draft.body;
    byId("draft-mail").hidden = false;
    byId("draft-missing").textContent = draft.missing.length
      ? `Fill in, in the settings under "Invoice details", before sending: ${draft.missing.join(", ")}.`
      : "";
    previewed = draft.missing.length === 0;
    render();
  }

  function sendButton(): void {
    send.disabled = !previewed;
    if (!target) return;
    const what = "booking" in target ? "Send invoice" : "Send cancellation invoice";
    const of = "booking" in target ? target.booking.id : target.cancel;
    confirm.twice(send, `send:${of}`, what, () => {
      void panel.act(send, async () => {
        const sent =
          "booking" in target!
            ? await api.invoice(target.booking.id, buyer.read(), false)
            : await api.storno(target!.cancel, false);
        close();
        await load();
        panel.say(`${sent.number} sent.`);
      });
    });
  }

  function open(next: Target, title: string): void {
    close();
    target = next;
    section.hidden = false;
    byId("draft-title").textContent = title;
    byId("draft-mail").hidden = true;
    byId("draft-missing").textContent = "";
    const fields = byId<HTMLFieldSetElement>("draft-billing");
    fields.hidden = fields.disabled = !("booking" in next);
    if ("booking" in next) buyer.write(next.booking.billing);
    render();
    section.scrollIntoView({ block: "start" });
    section.focus({ preventScroll: true });
    // A booking without an address yet has to be given one first.
    if (!("booking" in next) || next.booking.billing) void panel.act(null, preview);
  }

  function item(invoice: Invoice): HTMLLIElement {
    const row = element("li");
    const total = `${(invoice.total / 100).toFixed(2)} EUR`;
    row.append(
      element("h3", `${invoice.number}, ${total}`),
      element("p", `${invoice.issued}, ${invoice.company} (${invoice.email})`),
    );
    if (invoice.cancels) row.append(element("p", `Cancels ${invoice.cancels}.`));
    if (invoice.cancelledBy) row.append(element("p", `Cancelled by ${invoice.cancelledBy}.`));
    if (invoice.needsCancellation) {
      row.append(element("p", "What this bills has changed: send a cancellation invoice."));
    }
    if (!invoice.sent) row.append(element("p", "Not sent: the mail failed. Send it again."));
    const acts = element("div", "", "acts line");
    const download = element("button", "Open PDF");
    download.type = "button";
    download.dataset.key = `pdf:${invoice.number}`;
    download.onclick = () => {
      // Opened before the answer: a browser blocks a window that opens later.
      const tab = window.open("", "_blank");
      void panel.act(download, async () => {
        const url = pdfUrl(await api.invoicePdf(invoice.number));
        if (tab) tab.location.href = url;
      });
    };
    const again = element("button");
    again.type = "button";
    again.dataset.key = `again:${invoice.number}`;
    confirm.twice(again, `again:${invoice.number}`, "Send again", () => {
      void panel.act(again, async () => {
        await api.resend(invoice.number);
        await load();
        panel.say(`${invoice.number} sent again.`);
      });
    });
    acts.append(download, again);
    if (!invoice.cancels && !invoice.cancelledBy) {
      const cancel = element("button", "Cancellation invoice");
      cancel.type = "button";
      cancel.dataset.key = `storno:${invoice.number}`;
      cancel.onclick = () => open({ cancel: invoice.number }, `Cancellation of ${invoice.number}`);
      acts.append(cancel);
    }
    row.append(acts);
    return row;
  }

  function render(): void {
    // The lines of the bookings show the same invoices.
    panel.changed();
    list.replaceChildren(...[...invoices].reverse().map(item));
    if (invoices.length === 0) list.append(element("li", "No invoice yet."));
    sendButton();
  }

  async function load(): Promise<void> {
    const found = await api.invoices();
    invoices = found;
    render();
  }

  async function loadSettings(): Promise<void> {
    const settings = await api.settings();
    for (const name of TEXT_SETTINGS) field(name).value = settings[name];
    field("paymentDays").value = String(settings.paymentDays);
    field("smallBusiness").checked = settings.smallBusiness;
  }

  byId<HTMLFormElement>("settings").onsubmit = (event) => {
    event.preventDefault();
    note.textContent = "";
    const settings = {
      ...Object.fromEntries(TEXT_SETTINGS.map((name) => [name, field(name).value])),
      paymentDays: Number(field("paymentDays").value),
      smallBusiness: field("smallBusiness").checked,
    } as unknown as Settings;
    void panel.act(byId<HTMLButtonElement>("save-settings"), async () => {
      await api.saveSettings(settings);
      await loadSettings();
      note.textContent = "Saved.";
    });
  };
  byId<HTMLFormElement>("draft-form").onsubmit = (event) => {
    event.preventDefault();
    void panel.act(byId<HTMLButtonElement>("draft-preview"), preview);
  };
  // What was previewed no longer stands.
  byId("draft-form").oninput = () => {
    previewed = false;
    confirm.reset();
    sendButton();
  };
  byId("draft-close").onclick = close;

  return {
    load: async (): Promise<void> => {
      await loadSettings();
      await load();
    },
    refresh: load,
    /** All that were issued, the oldest first. */
    list: (): readonly Invoice[] => invoices,
    /** The invoice of a booking that still counts. */
    of: (booking: string): Invoice | undefined =>
      invoices.find((i) => i.booking === booking && !i.cancels && !i.cancelledBy),
    /** All of a booking, cancelled ones and cancellations too, the newest first. */
    all: (booking: string): Invoice[] => invoices.filter((i) => i.booking === booking).reverse(),
    item,
    open: (booking: OperatorBooking): void =>
      open({ booking }, `Invoice: ${bookingName(booking)}, ${timeRange(booking)}`),
    forget: (): void => {
      close();
      invoices = [];
      list.replaceChildren();
      URL.revokeObjectURL(shown);
      byId<HTMLFormElement>("settings").reset();
    },
  };
}
