/**
 * Who an invoice goes to, asked with a request for a paid session. The characters are those the
 * invoice's font has: Latin, Greek and Cyrillic.
 */
export interface Billing {
  company: string;
  street: string;
  zip: string;
  city: string;
  /** ISO 3166, two letters. */
  country: string;
  vatId?: string;
  /** The buyer's purchase order number. */
  po?: string;
}

export const BILLING_COUNTRIES = [
  "DE", "AT", "CH", "BE", "BG", "CY", "CZ", "DK", "EE", "ES", "FI", "FR", "GB", "GR", "HR", "HU",
  "IE", "IT", "LI", "LT", "LU", "LV", "MT", "NL", "NO", "PL", "PT", "RO", "SE", "SI", "SK", "US",
] as const; // prettier-ignore

export const BILLING_LENGTHS = {
  company: 100,
  street: 100,
  zip: 12,
  city: 60,
  vatId: 14,
  po: 40,
} as const;

/** What can be written on an invoice, on one line. */
export const PRINTABLE = /^[\x20-\x7e\u00a0-\u024f\u0391-\u03a1\u03a3-\u03c9\u0400-\u045f\u2013\u2014\u2018\u2019\u201a\u201c\u201d\u201e\u20ac]*$/; // prettier-ignore

function line(value: unknown, max: number): string | undefined {
  if (typeof value !== "string" || value.length > 2 * max) return undefined;
  const text = value.normalize("NFC").trim().replace(/ +/g, " ");
  return text.length <= max && PRINTABLE.test(text) ? text : undefined;
}

/** Undefined unless everything needed is there and nothing is wrong. */
export function decodeBilling(value: unknown): Billing | undefined {
  const given = (value ?? {}) as Record<string, unknown>;
  const company = line(given.company, BILLING_LENGTHS.company);
  const street = line(given.street, BILLING_LENGTHS.street);
  const zip = line(given.zip, BILLING_LENGTHS.zip);
  const city = line(given.city, BILLING_LENGTHS.city);
  const country = String(given.country ?? "DE");
  const vatId = line(given.vatId ?? "", 2 * BILLING_LENGTHS.vatId)
    ?.replace(/ /g, "")
    .toUpperCase();
  const po = line(given.po ?? "", BILLING_LENGTHS.po);
  if (!company || !street || !zip || !city || vatId === undefined || po === undefined) {
    return undefined;
  }
  if (!(BILLING_COUNTRIES as readonly string[]).includes(country)) return undefined;
  if (vatId && !/^[A-Z]{2}[A-Z0-9]{2,12}$/.test(vatId)) return undefined;
  return {
    company,
    street,
    zip,
    city,
    country,
    ...(vatId ? { vatId } : {}),
    ...(po ? { po } : {}),
  };
}
