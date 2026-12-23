/**
 * What is on an invoice, and its arithmetic. Amounts are whole cents. A cancellation invoice
 * (Storno) has the same lines with negative quantities.
 */
import type { Billing } from "@couch-crawl/protocol";

/** The operator's details, kept in the database only. */
export interface Seller {
  name: string;
  street: string;
  zip: string;
  city: string;
  country: string;
  taxNumber: string;
  vatId: string;
  iban: string;
  bic: string;
  accountHolder: string;
  email: string;
}

export interface Line {
  name: string;
  /** 1, or -1 on a cancellation invoice. */
  quantity: number;
  /** What one costs, as billed: without tax under §19, else still with it. */
  price: number;
}

export interface Invoice {
  number: string;
  /** `2027-01-04`, as are the other dates. */
  issued: string;
  /** The day of the session: the date of the service. */
  service: string;
  due: string;
  seller: Seller;
  buyer: Billing & { email: string };
  lines: Line[];
  /** §19 UStG: no VAT is charged or shown. */
  smallBusiness: boolean;
  /** Paid before the invoice, by the credit of an earlier payment. */
  prepaid: number;
  /** The invoice that this one cancels. */
  cancels?: { number: string; issued: string };
  /** The operator's words. */
  intro: string;
  payment: string;
  footer: string;
}

export const VAT_PERCENT = 19;
export const EXEMPTION = "No VAT is charged: small business under § 19 UStG.";
export const EXEMPTION_DE =
  "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmerregelung).";

export interface Totals {
  /** Without tax, one per line. */
  lines: { unit: number; total: number }[];
  net: number;
  tax: number;
  /** What the prices as billed differ by from net and tax added up (BT-114). */
  rounding: number;
  gross: number;
  prepaid: number;
  due: number;
}

export function totals({ lines, smallBusiness, prepaid }: Invoice): Totals {
  const rate = smallBusiness ? 0 : VAT_PERCENT;
  const without = lines.map(({ price, quantity }) => {
    const unit = Math.round((price * 100) / (100 + rate));
    return { unit, total: unit * quantity };
  });
  const billed = lines.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
  const net = without.reduce((sum, { total }) => sum + total, 0);
  // Half a cent goes away from zero, so that a cancellation is the exact mirror.
  const tax = Math.sign(net) * Math.round((Math.abs(net) * rate) / 100);
  const gross = net + tax;
  return {
    lines: without,
    net,
    tax,
    rounding: billed - gross,
    gross,
    prepaid,
    due: billed - prepaid,
  };
}

/** `1234` as `12.34`. */
export const amount = (cents: number): string => (cents / 100).toFixed(2);

/** As it is written for people. */
export const money = (cents: number): string => `${amount(cents)} EUR`;
