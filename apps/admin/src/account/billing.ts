/** The fields of whom an invoice goes to, on both pages. */
import { BILLING_COUNTRIES, type Billing } from "@couch-crawl/protocol";
import { byId } from "./ui";

const FIELDS = ["company", "street", "zip", "city", "country", "vatId", "po"] as const;

/** `prefix` tells apart two sets of fields on one page. */
export function billingFields(prefix = "") {
  const field = (name: (typeof FIELDS)[number]): HTMLInputElement | HTMLSelectElement =>
    byId(`${prefix}${name}`);
  const countries = new Intl.DisplayNames(["en"], { type: "region" });
  field("country").replaceChildren(
    ...BILLING_COUNTRIES.map((code) => new Option(countries.of(code), code, code === "DE")),
  );
  return {
    read: (): Billing =>
      Object.fromEntries(
        FIELDS.map((name) => [name, field(name).value.trim()]),
      ) as unknown as Billing,
    write: (billing: Billing | undefined): void => {
      for (const name of FIELDS) {
        field(name).value = billing?.[name] ?? (name === "country" ? "DE" : "");
      }
    },
  };
}
