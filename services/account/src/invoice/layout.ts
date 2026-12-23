/** Where everything goes on the page. */
import { EXEMPTION, EXEMPTION_DE, VAT_PERCENT, money, totals, type Invoice } from "./model";
import { textWidth, type Fonts, type Page, type Text } from "./pdf";

const LEFT = 56;
const RIGHT = 539;
const PRICE = 430;
const LINE = 14;

const day = (iso: string): string => iso.split("-").reverse().join(".");

export function layout(invoice: Invoice, fonts: Fonts): Page {
  const { seller, buyer, lines, smallBusiness, cancels } = invoice;
  const sums = totals(invoice);
  const page: Page = { texts: [], rules: [] };
  const write = (x: number, y: number, text: string, more: Partial<Text> = {}): void => {
    if (text) page.texts.push({ x, y, text, ...more });
  };
  /** Wrapped to the width; returns where the next line goes. */
  const paragraph = (y: number, text: string, width = RIGHT - LEFT, size = 10): number => {
    for (const given of text.split("\n")) {
      let line = "";
      // A word longer than the line is cut.
      const words = given.split(" ").flatMap((word) => word.match(/.{1,60}/g) ?? [""]);
      for (const word of words) {
        const longer = line ? `${line} ${word}` : word;
        if (line && textWidth(fonts.regular, longer, size) > width) {
          write(LEFT, y, line, { size });
          y += LINE;
          line = word;
        } else line = longer;
      }
      write(LEFT, y, line, { size });
      y += LINE;
    }
    return y;
  };
  const rule = (y: number): void => void page.rules.push({ x: LEFT, y, to: RIGHT });

  write(LEFT, 60, seller.name, { size: 14, bold: true });
  write(LEFT, 76, [seller.street, `${seller.zip} ${seller.city}`, seller.country].join(", "), {
    size: 9,
    grey: true,
  });
  write(LEFT, 89, seller.email, { size: 9, grey: true });

  let y = 130;
  for (const line of [
    buyer.company,
    buyer.street,
    `${buyer.zip} ${buyer.city}`,
    buyer.country,
    buyer.vatId ? `VAT ID: ${buyer.vatId}` : "",
  ]) {
    write(LEFT, y, line);
    if (line) y += LINE;
  }

  y = 220;
  write(LEFT, y, cancels ? "Cancellation invoice / Stornorechnung" : "Invoice / Rechnung", {
    size: 16,
    bold: true,
  });
  y += 24;
  const facts: [string, string][] = [
    ["Invoice number / Rechnungsnummer", invoice.number],
    ["Date of issue / Rechnungsdatum", day(invoice.issued)],
    ["Date of service / Leistungsdatum", day(invoice.service)],
    ["Purchase order / Bestellnummer", buyer.po ?? ""],
    ["Cancels / Storno zu", cancels ? `${cancels.number}, ${day(cancels.issued)}` : ""],
  ];
  for (const [label, value] of facts) {
    if (!value) continue;
    write(LEFT, y, label, { grey: true });
    write(RIGHT, y, value, { right: true });
    y += LINE;
  }
  y = paragraph(y + 14, invoice.intro) + 8;

  write(LEFT, y, "Description / Leistung", { bold: true });
  write(PRICE, y, smallBusiness ? "Price / Preis" : "Net / Netto", { bold: true, right: true });
  write(RIGHT, y, "Amount / Betrag", { bold: true, right: true });
  rule(y + 6);
  y += LINE + 6;
  lines.forEach((line, i) => {
    write(RIGHT, y, money(sums.lines[i]!.total), { right: true });
    write(PRICE, y, money(sums.lines[i]!.unit), { right: true });
    y = paragraph(y, `${line.quantity} × ${line.name}`, 320);
  });
  rule(y - 6);
  y += 8;

  const total = (label: string, cents: number, bold = false): void => {
    write(PRICE, y, label, { right: true, bold });
    write(RIGHT, y, money(cents), { right: true, bold });
    y += LINE;
  };
  if (!smallBusiness) {
    total("Net total / Nettobetrag", sums.net);
    total(`VAT / USt. ${VAT_PERCENT}%`, sums.tax);
    if (sums.rounding !== 0) total("Rounding / Rundung", sums.rounding);
  }
  const gross = sums.gross + sums.rounding;
  total(smallBusiness ? "Total / Gesamtbetrag" : "Gross total / Bruttobetrag", gross, true);
  if (sums.prepaid !== 0) {
    total("Already paid / Bereits gezahlt", -sums.prepaid);
    total("Amount due / Zahlbetrag", sums.due, true);
  }
  if (smallBusiness) {
    y = paragraph(y + 10, EXEMPTION);
    y = paragraph(y, EXEMPTION_DE);
  }

  y = paragraph(y + 14, invoice.payment) + 8;
  if (sums.due > 0) {
    for (const line of [
      `Account holder / Kontoinhaber: ${seller.accountHolder}`,
      `IBAN: ${seller.iban}`,
      seller.bic ? `BIC: ${seller.bic}` : "",
      `Due date / Zahlbar bis: ${day(invoice.due)}`,
      `Reference / Verwendungszweck: ${invoice.number}`,
    ]) {
      write(LEFT, y, line);
      if (line) y += LINE;
    }
  }
  paragraph(y + 14, invoice.footer);

  rule(790);
  const ids = [
    seller.taxNumber ? `Tax number / Steuernummer: ${seller.taxNumber}` : "",
    seller.vatId ? `VAT ID / USt-IdNr.: ${seller.vatId}` : "",
  ];
  write(LEFT, 806, [seller.name, ...ids].filter(Boolean).join(" · "), { size: 8, grey: true });
  return page;
}
