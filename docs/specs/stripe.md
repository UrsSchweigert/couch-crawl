# Payments and invoices through Stripe (#90)

All money and all invoices go through Stripe, on the web only (D16), after the owner has confirmed (D19). Built on 2026-12-25 for Stripe's **test mode only** and switched off until the owner has run `infra/aws/setup_stripe.py`. While it is off everything is as before: our own invoices (`accounts-booking.md`), marked as paid by hand. Code: `services/account/src/stripe/`.

Stripe's documentation site could not be reached while this was built. The shapes come from Stripe's own library (npm `stripe` 23.4.0, read, not used) and from what a search engine quotes. API version: `2026-12-16.endive`, sent with every request and set on the webhook endpoint. **Nothing here has met the real Stripe yet**; the first test booking of the owner does.

## What happens

1. **Confirmed.** If money is due, a *bill* is written down in the same step, and then an invoice is made at Stripe: customer, draft, lines, a check that its total is ours, finalized. The amount is the booking's own; none comes from a page.
2. **Mail.** The lead gets the mail about payment once Stripe's page exists, with the link to it. The account page has "Pay 199 EUR on Stripe's page". No card or bank data comes near us.
3. **Paid.** Stripe tells us by a signed message. The booking counts as paid once, and the link goes out.
4. **Moved, cancelled, lapsed before it is paid.** An invoice that no longer fits (other day in Germany, other amount, nothing due) is voided at Stripe, and if money is still due a new one is made.

Nobody can mark a booking as paid by hand any more, with one exception: a booking that has an invoice of our own from before the switch keeps that and its "Mark as paid". The operator can still grant credits.

## Safe with money

- **Messages** are believed only with a right signature, not older or newer than 5 minutes, and from the test mode. Several secrets are accepted, so that an endpoint can be replaced. A message is only a hint: the state is always fetched from Stripe. So repeats, a wrong order and lost messages do no harm; on an error Stripe is asked to send it again.
- **Every write** has an idempotency key. A step whose answer was lost is asked again with the same key. Failures are tried again after 5 minutes, then ever later, up to 6 hours. Open invoices are looked up every 12 hours, also without a message.
- **Test and live:** the script, the client and the message check each refuse everything of the live mode. There is no setting for live; that needs a change of the code.
- **Without its keys** the service runs on; only payments wait, and the panel says so.

## Refunds and cancellations

The rules are those of `accounts-booking.md`: cancelled in time or by us, a paid session comes back as a credit; later nothing comes back. No money goes back by itself.

- Money back is sent by the owner in Stripe's dashboard. The panel shows it, and the reports count it as a correction on that day. It changes no booking and no credit.
- Paid when the booking had fallen through already: the lead gets a credit and a mail. If the account is gone, or it was paid twice, the panel says to pay it back in Stripe.
- A payment that the bank takes back (dispute) is shown, with a call to answer it in Stripe.

## The invoice

- Stripe writes, numbers and keeps it. It has our name, address and tax number (from "Invoice details" in the panel; without them nothing can be confirmed that costs money), the customer's company, address, VAT ID and order number, the date of service, and the § 19 note in English and German, no VAT.
- With the § 19 switch off, 19% is taken as included in the price.
- **No e-invoice:** Stripe writes a PDF, no XRechnung or ZUGFeRD; ours did. A small business is said to be exempt from issuing them (§ 34a UStDV). The tax adviser has to confirm that before the live mode.
- A paid invoice is not changed when the session moves to another day; the panel points at it. A session paid by a credit gets no new invoice.

## Operator panel

Above the table the sums by month: invoiced, open, paid, gone back, Stripe's fees, what is left. In each line: number, amount, state, dates, how it was paid, fee and rest, links to the PDF and to Stripe. "Fetch again" for all or for one; it says when Stripe was last asked. Links to a PDF expire at Stripe; fetching again renews them. The settings for our own invoicing are hidden, invoices already issued stay readable.

The fee is that of the payment. What Stripe takes for writing invoices is on Stripe's own bill.

## What Stripe takes

As quoted by a search engine from Stripe's German pages, to be checked by the owner in the dashboard: 1.5% + 0.25 EUR for a standard card of the EEA, 1.9% + 0.25 EUR for a premium one, more for others; invoices 0.4% of each paid one. For 199 EUR by standard card that is about 4 EUR. The price of a bank transfer is not known. The test mode is free. AWS: nothing new (two standard parameters).

## Data

A bill stays for good, as tax law asks for records of invoices; its address and company go when the booking goes. Stripe has the lead's address, company and invoice address. The privacy texts and the terms are always there and speak of Stripe as an "if": if the page or a mail sends you there to pay, otherwise it gets nothing; the owner has them checked.

## Trying it

`STRIPE=fake npm run dev:account` starts a stand-in for Stripe beside the service, with a page that "pays". `npm run e2e:operator` goes through it in a browser. The tests need no key and no network.

## Left for later

- Delete our own invoicing (`services/account/src/invoice/`, "Send invoice", its texts) once Stripe is live and the owner says so. Issued invoices stay.
- The live mode: a decision of the owner, a change of the code and a run of the script made for it.
- The list "Invoices" in the reports has only our own; for Stripe's the owner takes the export of the dashboard.
