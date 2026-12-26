/** Invoices, the cancellation invoice and the operator's texts. All values are made up. */
import { priceOf, PRODUCTS } from "@couch-crawl/protocol";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { layout } from "../src/invoice/layout";
import { loadFonts } from "../src/invoice/fonts";
import { totals, type Invoice } from "../src/invoice/model";
import { invoiceXml } from "../src/invoice/xml";
import { DEFINITIONS, problemWith, type TemplateId } from "../src/templates";
import { at, BILLING, DAY, testService } from "./helpers";

const service = testService({ shop: false });
const EMAIL = "lead@example.test";
const SETTINGS = {
  name: "Erika Mustermann Spiele",
  street: "Musterweg 2",
  zip: "00000",
  city: "Musterstadt",
  country: "DE",
  email: "billing@example.test",
  taxNumber: "000/000/00000",
  vatId: "",
  iban: "DE02 1203 0000 0000 2020 51",
  bic: "BYLADEM1001",
  accountHolder: "",
  paymentDays: 14,
  replyTo: "reply@example.test",
  smallBusiness: true,
};

/** A confirmed request for play that awaits payment. */
async function awaiting(more: object = {}) {
  await service.open(3);
  const token = await service.signIn(EMAIL);
  const asked = { kind: "play", start: at(3 * DAY), size: "small", ...more };
  const { body } = await service.confirmed(token, asked);
  return { token, id: body.id as string };
}
const operator = (method: string, path: string, body?: unknown) =>
  service.asOperator(method, `/operator/${path}`, body);
const settings = (more: object = {}) => operator("PUT", "settings", { ...SETTINGS, ...more });
const invoices = async () => (await operator("GET", "invoices")).body.invoices;

/** The XML that is embedded in the PDF. */
function embedded(pdf: Buffer): string {
  const at = pdf.indexOf("/Type /EmbeddedFile");
  const start = pdf.indexOf("stream\n", at) + 7;
  return inflateSync(pdf.subarray(start, pdf.indexOf("\nendstream", start))).toString();
}
const value = (xml: string, name: string): string[] =>
  [...xml.matchAll(new RegExp(`<ram:${name}(?: [^>]*)?>([^<]*)</ram:${name}>`, "g"))].map(
    (found) => found[1]!,
  );

describe("sending an invoice", () => {
  it("is refused while settings are missing, and previewed without taking a number", async () => {
    const { id } = await awaiting();
    const draft = await operator("POST", "invoices", { booking: id, preview: true });
    expect(draft.body).toMatchObject({ number: "DRAFT" });
    expect(draft.body.missing).toContain("iban");
    // Nothing is stored yet: a small business, so no VAT (§ 19 UStG).
    expect((await operator("GET", "settings")).body.smallBusiness).toBe(true);
    const xml = embedded(Buffer.from(draft.body.pdf, "base64"));
    expect(value(xml, "TaxTotalAmount")).toEqual(["0.00"]);
    expect(value(xml, "ExemptionReason")[0]).toContain("§ 19 UStG");
    expect(await operator("POST", "invoices", { booking: id })).toEqual({
      status: 409,
      body: { error: "no-settings" },
    });
    expect((await settings({ iban: "DE00 0000" })).status).toBe(400);
    expect((await settings()).status).toBe(204);
    expect((await operator("GET", "settings")).body.iban).toBe("DE02120300000000202051");
    await operator("POST", "invoices", { booking: id, preview: true });
    expect(await invoices()).toEqual([]);
    expect((await operator("POST", "invoices", { booking: id })).body.number).toBe("CC-2027-0001");
  });

  it("mails an e-invoice without VAT under §19 and keeps it as it is", async () => {
    const { id, token } = await awaiting({ host: "kickoff" });
    await settings();
    const before = service.mails.length;
    const sent = (await operator("POST", "invoices", { booking: id })).body;
    const [mail] = service.mails.slice(before);
    expect(mail!.address).toBe(EMAIL);
    expect(mail!.mail.replyTo).toBe("reply@example.test");
    expect(mail!.mail.subject).toContain(sent.number);
    const pdf = mail!.mail.attachments![0]!.data;
    expect(pdf.toString("base64")).toBe(sent.pdf);
    expect(pdf.subarray(0, 8).toString()).toBe("%PDF-1.7");
    const xml = embedded(pdf);
    expect(value(xml, "ID")).toContain("urn:cen.eu:en16931:2017");
    expect(value(xml, "CategoryCode")).toEqual(["E", "E", "E"]);
    expect(value(xml, "ExemptionReason")[0]).toContain("§ 19 UStG");
    expect(value(xml, "GrandTotalAmount")).toEqual(["149.00"]);
    expect(value(xml, "TaxTotalAmount")).toEqual(["0.00"]);
    expect(value(xml, "DuePayableAmount")).toEqual(["149.00"]);
    expect(xml).toContain(BILLING.company);
    expect(xml).toContain("20270107");

    // The same document again, never a new number.
    await settings({ name: "Another name" });
    expect((await operator("POST", "resend", { invoice: sent.number })).status).toBe(200);
    expect(service.mails.at(-1)!.mail.attachments![0]!.data.equals(pdf)).toBe(true);
    expect(await operator("POST", "invoices", { booking: id })).toEqual({
      status: 409,
      body: { error: "already-invoiced" },
    });
    // It stays when the account goes.
    await service.ask("DELETE", "/account", undefined, token);
    expect((await invoices())[0]).toMatchObject({ number: sent.number, email: EMAIL });
    expect((await operator("GET", `invoices/${sent.number}`)).body.pdf).toBe(sent.pdf);
  });

  it("is kept when the mail fails, and can be sent again", async () => {
    const { id } = await awaiting();
    await settings();
    service.mailDown = true;
    expect((await operator("POST", "invoices", { booking: id })).status).toBe(503);
    expect((await invoices())[0]).not.toHaveProperty("sent");
    service.mailDown = false;
    await operator("POST", "resend", { invoice: "CC-2027-0001" });
    expect((await invoices())[0]).toHaveProperty("sent");
  });

  it("takes a corrected buyer and purchase order number", async () => {
    const { id } = await awaiting();
    await settings({ smallBusiness: false, vatId: "DE000000000" });
    const billing = { ...BILLING, vatId: "DE 111 111 111", po: "PO-4711" };
    const sent = (await operator("POST", "invoices", { booking: id, billing })).body;
    const xml = embedded(Buffer.from(sent.pdf, "base64"));
    expect(xml).toContain("PO-4711");
    expect(xml).toContain("DE111111111");
    expect(value(xml, "TaxBasisTotalAmount")).toEqual(["83.19"]);
    expect(value(xml, "TaxTotalAmount")).toEqual(["15.81"]);
    expect(value(xml, "GrandTotalAmount")).toEqual(["99.00"]);
    const bad = { ...billing, company: "" };
    expect((await operator("POST", "invoices", { booking: id, billing: bad })).status).toBe(400);
  });

  it("asks for nothing that was paid before it was issued", async () => {
    const { id } = await awaiting();
    await settings();
    await operator("POST", "paid", { booking: id });
    const sent = (await operator("POST", "invoices", { booking: id })).body;
    const xml = embedded(Buffer.from(sent.pdf, "base64"));
    expect(value(xml, "TotalPrepaidAmount")).toEqual(["99.00"]);
    expect(value(xml, "DuePayableAmount")).toEqual(["0.00"]);
  });

  /** The sums on the invoice of a new request, with a credit on the account. */
  async function withCredit(token: string, more: object = {}) {
    const asked = { kind: "play", start: at(DAY), size: "small", ...more };
    const { body } = await service.confirmed(token, asked);
    await settings();
    const sent = await operator("POST", "invoices", { booking: body.id, preview: true });
    if (sent.status !== 200) return sent;
    const xml = embedded(Buffer.from(sent.body.pdf, "base64"));
    const one = (name: string) => value(xml, name)[0];
    return {
      id: body.id as string,
      name: one("Name"),
      total: one("GrandTotalAmount"),
      paid: one("TotalPrepaidAmount"),
      due: one("DuePayableAmount"),
    };
  }

  it("states what was received for a credit, not today's price", async () => {
    const { id, token } = await awaiting();
    // As if from before prices were kept: a session of 90 EUR.
    await service.database.atomically((tx) => {
      const { prices, ...old } = tx.bookings().find((b) => b.id === id)!;
      expect(prices).toEqual({ small: 99 });
      tx.putBooking(old);
    });
    await operator("POST", "paid", { booking: id });
    await service.ask("DELETE", `/bookings/${id}`, undefined, token);
    const again = await withCredit(token, { host: "kickoff" });
    expect(again).toMatchObject({ total: "140.00", paid: "90.00", due: "50.00" });
    // It keeps its worth through another cancellation, and goes before a gift.
    await service.ask("DELETE", `/bookings/${(again as { id: string }).id}`, undefined, token);
    await service.grant(EMAIL, "small");
    expect(await withCredit(token)).toMatchObject({ total: "90.00", paid: "90.00", due: "0.00" });
    expect(await withCredit(token, { start: at(2 * DAY) })).toMatchObject({ total: "0.00" });
  });

  it("states that a credit given by the operator is free of charge", async () => {
    await service.open(3);
    const token = await service.signIn(EMAIL);
    await service.grant(EMAIL, "small");
    const sent = await withCredit(token, { host: "kickoff" });
    expect(sent).toMatchObject({ total: "50.00", paid: undefined, due: "50.00" });
    expect((sent as { name: string }).name).toContain("free of charge");
  });

  it("is not made for what was paid on a booking that kept no prices", async () => {
    const { id, token } = await awaiting();
    await operator("POST", "paid", { booking: id });
    await service.database.atomically((tx) => {
      const { prices, ...old } = tx.bookings().find((b) => b.id === id)!;
      expect(prices).toEqual({ small: 99 });
      tx.putBooking(old);
    });
    await settings();
    const unknown = { status: 409, body: { error: "unknown-credit" } };
    expect(await operator("POST", "invoices", { booking: id })).toEqual(unknown);
    // A new time, confirmed again, does not make it known, and neither does its credit.
    await service.ask("PUT", `/bookings/${id}`, { start: at(4 * DAY) }, token);
    const again = await operator("POST", "confirm", { booking: id });
    expect(again.body.state).toBe("booked");
    expect(await operator("POST", "invoices", { booking: id })).toEqual(unknown);
    await service.ask("DELETE", `/bookings/${id}`, undefined, token);
    expect(await withCredit(token)).toEqual(unknown);
  });

  it("takes credits for unknown when more was noted than there are", async () => {
    await service.open(3);
    const token = await service.signIn(EMAIL);
    await service.grant(EMAIL, "small", 2);
    // As if a program that does not know of the notes had spent one.
    await service.database.atomically((tx) => {
      const account = tx.account(EMAIL)!;
      tx.putAccount({ ...account, credits: { ...account.credits, small: 1 } });
    });
    expect(await withCredit(token)).toEqual({ status: 409, body: { error: "unknown-credit" } });
  });

  it("is to be cancelled once a credit pays what it asks for", async () => {
    const { id, token } = await awaiting();
    await settings();
    await operator("POST", "invoices", { booking: id });
    await service.ask("PUT", `/bookings/${id}`, { start: at(3 * DAY + 3_600_000) }, token);
    await operator("POST", "confirm", { booking: id });
    // The same day and nothing paid: the invoice still stands.
    expect((await invoices())[0].needsCancellation).toBe(false);
    await service.grant(EMAIL, "small");
    await service.ask("PUT", `/bookings/${id}`, { start: at(3 * DAY) }, token);
    expect((await operator("POST", "confirm", { booking: id })).body.state).toBe("booked");
    expect((await invoices())[0].needsCancellation).toBe(true);
  });

  it("is not made for a credit of which nobody knows what was paid", async () => {
    await service.open(3);
    const token = await service.signIn(EMAIL);
    await service.grant(EMAIL, "small", 2);
    const forget = () =>
      service.database.atomically((tx) => {
        const { worth, ...old } = tx.account(EMAIL)!;
        expect(worth).toBeDefined();
        tx.putAccount(old);
      });
    await forget();
    const unknown = { status: 409, body: { error: "unknown-credit" } };
    expect(await withCredit(token, { start: at(5 * DAY) })).toEqual(unknown);
    // Cancelling does not make it known, and taking back takes such a one first.
    const { bookings } = (await service.ask("GET", "/account", undefined, token)).body;
    expect(bookings[0].state).toBe("booked");
    await service.ask("DELETE", `/bookings/${bookings[0].id}`, undefined, token);
    expect(await withCredit(token)).toEqual(unknown);
    await service.grant(EMAIL, "small");
    await service.grant(EMAIL, "small", -1);
    expect(await withCredit(token, { start: at(2 * DAY) })).toMatchObject({ total: "0.00" });
  });
});

describe("a cancellation invoice", () => {
  it("is owed once the billed booking falls through, and mirrors the invoice", async () => {
    const { id, token } = await awaiting();
    await settings({ smallBusiness: false, vatId: "DE000000000" });
    const first = (await operator("POST", "invoices", { booking: id })).body;
    expect((await invoices())[0].needsCancellation).toBe(false);
    await service.ask("DELETE", `/bookings/${id}`, undefined, token);
    expect((await invoices())[0].needsCancellation).toBe(true);

    const draft = await operator("POST", "storno", { invoice: first.number, preview: true });
    expect(draft.body.number).toBe("DRAFT");
    const storno = (await operator("POST", "storno", { invoice: first.number })).body;
    expect(storno.number).toBe("CC-2027-0002");
    expect(service.mails.at(-1)!.mail.text).toContain(first.number);
    const xml = embedded(Buffer.from(storno.pdf, "base64"));
    expect(value(xml, "TypeCode")[0]).toBe("384");
    expect(value(xml, "BilledQuantity")).toEqual(["-1"]);
    expect(value(xml, "GrandTotalAmount")).toEqual(["-99.00"]);
    expect(value(xml, "TaxTotalAmount")).toEqual(["-15.81"]);
    expect(value(xml, "IssuerAssignedID")).toContain(first.number);
    const [original, cancellation] = await invoices();
    expect(original).toMatchObject({ cancelledBy: storno.number, needsCancellation: false });
    expect(cancellation).toMatchObject({ cancels: first.number, total: -9900 });
    for (const invoice of [first.number, storno.number]) {
      expect((await operator("POST", "storno", { invoice })).status).toBe(409);
    }
  });

  it("stays owed when the account is deleted before the session", async () => {
    const { id, token } = await awaiting();
    await settings();
    await operator("POST", "invoices", { booking: id });
    await service.ask("DELETE", "/account", undefined, token);
    expect((await invoices())[0].needsCancellation).toBe(true);
  });

  it("is owed when the session moves to another day, and lets a new invoice follow", async () => {
    const { id } = await awaiting();
    await settings();
    await operator("POST", "invoices", { booking: id });
    await operator("PUT", `bookings/${id}`, { start: at(4 * DAY) });
    expect((await invoices())[0].needsCancellation).toBe(true);
    await operator("POST", "storno", { invoice: "CC-2027-0001" });
    expect((await operator("POST", "invoices", { booking: id })).body.number).toBe("CC-2027-0003");
  });
});

describe("totals", () => {
  const invoice = (
    names: readonly (typeof PRODUCTS)[number][],
    smallBusiness: boolean,
  ): Invoice => ({
    number: "CC-2027-0001",
    issued: "2027-01-04",
    service: "2027-01-07",
    due: "2027-01-07",
    seller: { ...SETTINGS, accountHolder: SETTINGS.name },
    buyer: { ...BILLING, email: EMAIL },
    lines: names.map((name) => ({ name, quantity: 1, price: priceOf(name) * 100 })),
    smallBusiness,
    prepaid: 0,
    intro: "",
    payment: "",
    footer: "",
  });

  it("come to the price for every product and pair, with and without VAT", () => {
    for (const size of ["small", "medium", "full"] as const) {
      for (const host of [undefined, "host-kickoff", "host-session"] as const) {
        const names = host ? ([size, host] as const) : ([size] as const);
        const price = names.reduce((sum, name) => sum + priceOf(name) * 100, 0);
        for (const small of [true, false]) {
          const sums = totals(invoice(names, small));
          expect(sums.net + sums.tax).toBe(sums.gross);
          expect(sums.gross + sums.rounding).toBe(price);
          expect(sums.due).toBe(price);
          expect(Math.abs(sums.rounding)).toBeLessThanOrEqual(1);
          expect(invoiceXml(invoice(names, small))).toContain("<ram:LineTotalAmount>");
        }
      }
    }
  });

  it("fit on the page with the longest texts", () => {
    const long = (max: number): string => "Wort ".repeat(max / 5).trim();
    const full = invoice(["full", "host-session"], false);
    const wide = "W".repeat(60);
    const page = layout(
      {
        ...full,
        buyer: { ...full.buyer, company: wide, vatId: "DE000000000", po: "P".repeat(40) },
        cancels: { number: "CC-2027-0000", issued: "2027-01-01" },
        prepaid: 100,
        intro: long(250),
        payment: long(300),
        footer: long(250),
      },
      loadFonts(),
    );
    expect(Math.max(...page.texts.map((t) => t.y).filter((y) => y < 800))).toBeLessThan(790);
  });
});

describe("the operator's texts", () => {
  it("have defaults that pass their own rules", () => {
    for (const [id, { subject, body }] of Object.entries(DEFINITIONS)) {
      expect(problemWith(id as TemplateId, { subject, body })).toBeUndefined();
    }
  });

  it("have one order for customers: greeting, why it comes, what to do, thanks, signature", () => {
    for (const [id, { hasSubject, body }] of Object.entries(DEFINITIONS)) {
      // The invoice's own words, and the operator's mails.
      if (!hasSubject || id.startsWith("operator_")) continue;
      const start = /^Hello( \{name\})?,\n\n(You receive this mail because|\{from\} invites you) /;
      expect(body, id).toMatch(start);
      expect(body, id).toMatch(/\n\nThank you[^\n]*\n\nWickwardens team$/);
    }
  });

  it("are checked, previewed, used and reset", async () => {
    await service.open();
    const save = (id: string, subject: string, body: string) =>
      operator("PUT", "templates", { id, subject, body });
    const error = (word: string) => ({ status: 400, body: { error: word } });
    expect(await save("signin", "Code", "No code here")).toEqual(error("missing-placeholder"));
    expect(await save("signin", "Code", "{code} {secret}")).toEqual(error("unknown-placeholder"));
    expect(await save("signin", "Code\nBcc: x", "{code}")).toEqual(error("bad-template"));
    expect(await save("invitation", "Hi", "{link} http://else.example")).toEqual(
      error("bad-template"),
    );
    const preview = await operator("POST", "preview", {
      id: "signin",
      subject: "Hallo",
      body: "Code: {code}",
    });
    expect(preview.body).toEqual({ subject: "Hallo", body: "Code: 123456" });
    expect((await save("signin", "Hallo", "Your code: {code}")).status).toBe(204);
    await service.signIn(EMAIL);
    expect(service.mails.at(-1)!.mail.subject).toBe("Hallo");
    await operator("PUT", "templates", { id: "signin", reset: true });
    await service.signIn(EMAIL);
    expect(service.mails.at(-1)!.mail.subject).toContain("sign-in code");
    const listed = (await operator("GET", "templates")).body.templates;
    expect(listed.map((t: { id: string }) => t.id)).toEqual(Object.keys(DEFINITIONS));
  });

  it("include the mail about a lapsed request", async () => {
    const { token } = await awaiting();
    service.time = Date.parse(at(3 * DAY));
    await service.ask("GET", "/account", undefined, token);
    expect(service.mails.at(-1)!.mail.subject).toContain("lapsed");
  });
});
