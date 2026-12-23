/**
 * Writes made-up invoices (with and without VAT, and a cancellation) as PDF and XML, for looking at
 * and for `validate.sh`:  npx tsx tools/invoice/sample.ts <folder>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { loadFonts } from "../../services/account/src/invoice/fonts";
import { layout } from "../../services/account/src/invoice/layout";
import type { Invoice } from "../../services/account/src/invoice/model";
import { invoicePdf } from "../../services/account/src/invoice/pdf";
import { invoiceXml } from "../../services/account/src/invoice/xml";

const folder = process.argv[2];
if (!folder) throw new Error("give a folder");
mkdirSync(folder, { recursive: true });
const fonts = loadFonts();

const small: Invoice = {
  number: "CC-2027-0001",
  issued: "2027-01-04",
  service: "2027-01-07",
  due: "2027-01-07",
  seller: {
    name: "Erika Mustermann Spiele",
    street: "Musterweg 2",
    zip: "00000",
    city: "Musterstadt",
    country: "DE",
    email: "billing@example.test",
    taxNumber: "000/000/00000",
    vatId: "",
    iban: "DE02120300000000202051",
    bic: "BYLADEM1001",
    accountHolder: "Erika Mustermann",
  },
  buyer: {
    company: "Müller & Söhne Testfirma GmbH",
    street: "Beispielstraße 1",
    zip: "00000",
    city: "Musterstadt",
    country: "DE",
    po: "PO-4711",
    email: "lead@example.test",
  },
  lines: [
    { name: "Couch Crawl online team session, 4 to 5 players", quantity: 1, price: 9000 },
    { name: "Host for the kick-off", quantity: 1, price: 5000 },
  ],
  smallBusiness: true,
  prepaid: 0,
  intro: "Thank you for your booking.",
  payment: "Please transfer 140.00 EUR by 2027-01-07 with the reference CC-2027-0001.",
  footer: "Thank you for playing Couch Crawl.",
};
const withVat: Invoice = {
  ...small,
  smallBusiness: false,
  seller: { ...small.seller, vatId: "DE000000000" },
  prepaid: 9000,
};
const storno: Invoice = {
  ...small,
  number: "CC-2027-0002",
  lines: small.lines.map((line) => ({ ...line, quantity: -1 })),
  cancels: { number: small.number, issued: small.issued },
  intro: "This cancels invoice CC-2027-0001.",
  payment: "",
};

for (const [name, invoice] of Object.entries({ small, vat: withVat, storno })) {
  const xml = invoiceXml(invoice);
  writeFileSync(`${folder}/${name}.xml`, xml);
  const details = {
    title: `Invoice ${invoice.number}`,
    author: invoice.seller.name,
    created: "2027-01-04T10:00:00Z",
  };
  writeFileSync(`${folder}/${name}.pdf`, invoicePdf(layout(invoice, fonts), xml, fonts, details));
}
