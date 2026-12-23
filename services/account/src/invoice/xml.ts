/**
 * The invoice as data: UN/CEFACT Cross Industry Invoice in the EN 16931 profile, which is what a
 * ZUGFeRD / Factur-X file carries.
 */
import { EXEMPTION_DE, VAT_PERCENT, amount, totals, type Invoice } from "./model";

export const GUIDELINE = "urn:cen.eu:en16931:2017";

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

type Node = string | false | undefined;

/** An element with escaped text, or with the elements in it; empty ones are left out. */
function el(name: string, content: string | number | Node[], attributes = ""): string {
  const inside = Array.isArray(content)
    ? content.filter(Boolean).join("")
    : String(content).replace(/[&<>"]/g, (c) => ENTITIES[c]!);
  return inside === "" ? "" : `<${name}${attributes}>${inside}</${name}>`;
}

const ram = (name: string, content: string | number | Node[], attributes = ""): string =>
  el(`ram:${name}`, content, attributes);
const date = (name: string, day: string, type = "udt"): string =>
  ram(name, [el(`${type}:DateTimeString`, day.replaceAll("-", ""), ' format="102"')]);

interface Address {
  street: string;
  zip: string;
  city: string;
  country: string;
}

const address = ({ street, zip, city, country }: Address): string =>
  ram("PostalTradeAddress", [
    ram("PostcodeCode", zip),
    ram("LineOne", street),
    ram("CityName", city),
    ram("CountryID", country),
  ]);

const mail = (email: string): string =>
  ram("URIUniversalCommunication", [ram("URIID", email, ' schemeID="EM"')]);

const registration = (id: string, scheme: "VA" | "FC"): Node =>
  id !== "" && ram("SpecifiedTaxRegistration", [ram("ID", id, ` schemeID="${scheme}"`)]);

export function invoiceXml(invoice: Invoice): string {
  const { seller, buyer, lines, smallBusiness, cancels } = invoice;
  const sums = totals(invoice);
  const category = smallBusiness ? "E" : "S";
  const rate = smallBusiness ? 0 : VAT_PERCENT;
  const items = lines.map((line, i) =>
    ram("IncludedSupplyChainTradeLineItem", [
      ram("AssociatedDocumentLineDocument", [ram("LineID", i + 1)]),
      ram("SpecifiedTradeProduct", [ram("Name", line.name)]),
      ram("SpecifiedLineTradeAgreement", [
        ram("NetPriceProductTradePrice", [ram("ChargeAmount", amount(sums.lines[i]!.unit))]),
      ]),
      ram("SpecifiedLineTradeDelivery", [ram("BilledQuantity", line.quantity, ' unitCode="C62"')]),
      ram("SpecifiedLineTradeSettlement", [
        ram("ApplicableTradeTax", [
          ram("TypeCode", "VAT"),
          ram("CategoryCode", category),
          ram("RateApplicablePercent", rate),
        ]),
        ram("SpecifiedTradeSettlementLineMonetarySummation", [
          ram("LineTotalAmount", amount(sums.lines[i]!.total)),
        ]),
      ]),
    ]),
  );
  const notes = [invoice.intro, smallBusiness ? EXEMPTION_DE : "", invoice.footer].map((note) =>
    ram("IncludedNote", [ram("Content", note)]),
  );
  const agreement = ram("ApplicableHeaderTradeAgreement", [
    ram("SellerTradeParty", [
      // Without a VAT ID the buyer's software identifies the seller by the tax number.
      !seller.vatId && ram("ID", seller.taxNumber),
      ram("Name", seller.name),
      address(seller),
      mail(seller.email),
      registration(seller.vatId, "VA"),
      registration(seller.taxNumber, "FC"),
    ]),
    ram("BuyerTradeParty", [
      ram("Name", buyer.company),
      address(buyer),
      mail(buyer.email),
      registration(buyer.vatId ?? "", "VA"),
    ]),
    buyer.po && ram("BuyerOrderReferencedDocument", [ram("IssuerAssignedID", buyer.po)]),
  ]);
  const settlement = ram("ApplicableHeaderTradeSettlement", [
    ram("PaymentReference", invoice.number),
    ram("InvoiceCurrencyCode", "EUR"),
    ram("SpecifiedTradeSettlementPaymentMeans", [
      // A SEPA credit transfer.
      ram("TypeCode", "58"),
      ram("PayeePartyCreditorFinancialAccount", [
        ram("IBANID", seller.iban),
        ram("AccountName", seller.accountHolder),
      ]),
      seller.bic !== "" &&
        ram("PayeeSpecifiedCreditorFinancialInstitution", [ram("BICID", seller.bic)]),
    ]),
    ram("ApplicableTradeTax", [
      ram("CalculatedAmount", amount(sums.tax)),
      ram("TypeCode", "VAT"),
      smallBusiness && ram("ExemptionReason", EXEMPTION_DE),
      ram("BasisAmount", amount(sums.net)),
      ram("CategoryCode", category),
      ram("RateApplicablePercent", rate),
    ]),
    ram("SpecifiedTradePaymentTerms", [
      ram("Description", invoice.payment),
      date("DueDateDateTime", invoice.due),
    ]),
    ram("SpecifiedTradeSettlementHeaderMonetarySummation", [
      ram("LineTotalAmount", amount(sums.net)),
      ram("TaxBasisTotalAmount", amount(sums.net)),
      ram("TaxTotalAmount", amount(sums.tax), ' currencyID="EUR"'),
      sums.rounding !== 0 && ram("RoundingAmount", amount(sums.rounding)),
      ram("GrandTotalAmount", amount(sums.gross)),
      sums.prepaid !== 0 && ram("TotalPrepaidAmount", amount(sums.prepaid)),
      ram("DuePayableAmount", amount(sums.due)),
    ]),
    cancels &&
      ram("InvoiceReferencedDocument", [
        ram("IssuerAssignedID", cancels.number),
        date("FormattedIssueDateTime", cancels.issued, "qdt"),
      ]),
  ]);
  const namespace = (prefix: string, name: string): string =>
    ` xmlns:${prefix}="urn:un:unece:uncefact:data:standard:${name}:100"`;
  const root =
    namespace("rsm", "CrossIndustryInvoice") +
    namespace("ram", "ReusableAggregateBusinessInformationEntity") +
    namespace("udt", "UnqualifiedDataType") +
    namespace("qdt", "QualifiedDataType");
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    el(
      "rsm:CrossIndustryInvoice",
      [
        el("rsm:ExchangedDocumentContext", [
          ram("GuidelineSpecifiedDocumentContextParameter", [ram("ID", GUIDELINE)]),
        ]),
        el("rsm:ExchangedDocument", [
          ram("ID", invoice.number),
          // 380 is an invoice, 384 a correcting one.
          ram("TypeCode", cancels ? "384" : "380"),
          date("IssueDateTime", invoice.issued),
          ...notes,
        ]),
        el("rsm:SupplyChainTradeTransaction", [
          ...items,
          agreement,
          ram("ApplicableHeaderTradeDelivery", [
            ram("ActualDeliverySupplyChainEvent", [date("OccurrenceDateTime", invoice.service)]),
          ]),
          settlement,
        ]),
      ],
      root,
    ) +
    "\n"
  );
}
