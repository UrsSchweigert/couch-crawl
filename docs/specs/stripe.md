# Payments and invoices through Stripe (#90)

All money and all invoices go through Stripe, on the web only (D16), after the owner has confirmed (D19). Built on 2026-12-25 for Stripe's test mode, prepared for the live mode on 2026-12-27 (the owner: "prepare the switch to non test stripe"). It is off until the owner runs `infra/aws/setup_stripe.py`, and **takes real money only once they run that with `--live`** (`docs/go-live.md`). While it is off everything is as before: our own invoices (`accounts-booking.md`), marked as paid by hand. Code: `services/account/src/stripe/`.

Stripe's documentation site could not be reached while this was built. The shapes come from Stripe's own library (npm `stripe` 23.4.0, read, not used) and from what a search engine quotes. API version: `2026-12-16.endive`, sent with every request and set on the webhook endpoint. **Nothing here has met the real Stripe yet**; the first test booking of the owner does.

## What happens

1. **Confirmed**, by the operator or automatically (`accounts-booking.md`, "As built: automatic confirmation"; then the invoice is due at that deadline). If money is due, a *bill* is written down in the same step, and then an invoice is made at Stripe: customer, draft, lines, a check that its total is ours, finalized. The amount is the booking's own; none comes from a page.
2. **Mail.** The lead gets the mail about payment once Stripe's page exists, with the link to it. The account page has "Pay 199 EUR on Stripe's page". No card or bank data comes near us.
3. **Paid.** Stripe tells us by a signed message. The booking counts as paid once, and the link goes out.
4. **Moved, cancelled, lapsed before it is paid.** An invoice that no longer fits (other day in Germany, other amount, nothing due) is voided at Stripe, and if money is still due a new one is made. Of a voided one we keep number, dates, amount, state and Stripe's id; the rest, its PDF too, is at Stripe, because the store has room for 390 KB.

Nobody can mark a booking as paid by hand any more, with one exception: a booking that has an invoice of our own from before the switch keeps that and its "Mark as paid", also when it is moved and confirmed again; its mail and the account page then use the old words. If that invoice no longer fits (another day, or a credit pays a part), the panel asks for its cancellation as before. Once that is issued, Stripe's invoice is made and the lead gets the page to pay on; never both at once. The operator can still grant credits.

## Safe with money

- **Messages** are believed only with a right signature, not older or newer than 5 minutes, and from the mode that is switched on. Several secrets are accepted, so that an endpoint can be replaced. A message is only a hint: the state is always fetched from Stripe. So repeats, a wrong order and lost messages do no harm; on an error Stripe is asked to send it again.
- **Every write** has an idempotency key. A step whose answer was lost is asked again with the same key. Failures are tried again after 5 minutes, then ever later, up to 6 hours; at every turn of the timer if a session waits for it to be released. Open invoices are looked up every 12 hours, also without a message.
- **Test and live:** one setting decides, `STRIPE_MODE` (from `/crawl/stripe-mode`): off, `test` or `live`. The script, the client and the message check each refuse everything of the other mode: a key by its beginning before anything is sent, an answer of Stripe and each entry of a list by its `livemode`, a message by its `livemode` even if its signature is right. Keys and webhook secrets lie apart for the two. Any other word is off, and so is `test` once there is real money.
- **Without its keys** the service runs on; only payments wait, and the panel says so.

- **A silent Stripe holds nothing up:** the timer asks it last, after waking the game server, the mails and the monthly report, and stops at the first call without an answer or after about 10 seconds.

## Test data once it is live

Every record about money (booking, account, bill, refund, reports) knows its mode: `mode: "live"`, and one without it is from the test mode (`services/account/src/mode.ts`). The database puts the mark on whatever is written while payments are live, and every transaction begins with setting aside what has none. So no other part can use a test bill, credit or refund by mistake: it does not see them.

What happens at the first transaction in live mode, once for each record:

- **Bills, customers and invoices at Stripe:** kept as a record without address, never shown, never sent to Stripe. A message about one is refused.
- **Credits**, given by the operator too: taken off the account and kept beside it. The panel lists them under "From the test time"; the operator can give new ones.
- **Refunds that were due:** struck. The panel lists them and says that nothing is to be sent. One that no test card paid for (`hand`, marked as paid by hand) may be real: it stays listed, also when booking and account are gone, and says to look whether real money came. Such an entry, with its address, has no end yet.
- **Booked sessions** stay booked: people may have the link. Nothing counts as paid for them any more: cancelling, ours too, or a failure brings nothing back. The panel shows "Not real: test card" and lists them on top; the operator cancels what is not to take place. The lead's page says it too. If the lead asks for a new time, it has to be paid, at its price and conditions of before; if the operator moves it, not.
- **Confirmed, not paid:** requested again. Nobody gets a real invoice without a new "Confirm". One with an open invoice of our own (never at Stripe) stays as it is.
- **Paid by a credit of the test mode:** as above, and it costs the usual price again, not what the credit was worth. So does one whose kept price is 0, from the days when only that told of a gift.
- **Reports:** all amounts, corrections and counts of paid sessions begin anew; numbers of requests, sessions played and failures stay. The report says since when payments are real.

A payment marked by hand before that counts as a test too, because nothing on record tells which one was real; that is why the panel names these apart.

**Ways back.** `--off`: everything stays as it is, real money stays real, new payments are marked by hand. Back to `test` works only while there is no real money (a live bill that is not void, a payment, a credit given or a refund since then); credits and struck refunds of the test mode are then there again, but sessions that were set aside stay so. After that the service refuses the test mode, or made-up cards would buy what others have paid for.

## Cards only

Every invoice says itself that it can be paid by card only, whatever is switched on in the dashboard. **Bank transfer must not be switched on before this is built:** a transfer takes days. If the invoice is voided meanwhile (the session is moved, then confirmed again), the money lies as a cash balance with that invoice's customer at Stripe. The new invoice stays unpaid, the booking lapses, and nobody is told. Missing:

- one customer at Stripe for each account, not for each invoice, or moving the balance over
- listening to the events about cash balances, and showing money that belongs to no invoice in the panel
- using such money for the new invoice, or sending it back
- not letting a booking lapse, or voiding its invoice, while money is on its way; and a part payment
- trying it in Stripe's test mode

The same holds for every other way to pay that takes days, such as direct debit. In the dashboard nobody should add one to a single invoice by hand.

## Refunds and cancellations

The rules are those of `accounts-booking.md`: depending on when a paid session is cancelled, the lead chooses money or credit, gets a credit, or gets nothing (#115). No money goes back by itself.

- Money back is sent by the owner in Stripe's dashboard. The panel says under "Money to pay back" how much, to whom, for which invoice and by when, with a link to the invoice there. That note goes once Stripe reports the amount as sent back, and comes back if the refund fails. The reports count it as a correction on that day. For the 20% that we keep, the owner can make a credit note in Stripe.
- Paid when the booking had fallen through already: the lead gets a credit and a mail. If the account is gone, or it was paid twice, the panel says to pay it back in Stripe.
- A payment that the bank takes back (dispute) is shown, with a call to answer it in Stripe.
- Money went back or is disputed, and the session is still booked: the panel warns, because cancelling it may give a credit as well. The same if money went back and a credit was given. That credit is taken back under "Credits".

## The invoice

- Stripe writes, numbers and keeps it. It has our name, address and tax number (from "Invoice details" in the panel; without them nothing can be confirmed that costs money), the customer's company, address, VAT ID and order number, the date of service, and the § 19 note in English and German, no VAT.
- With the § 19 switch off, 19% is taken as included in the price.
- **No e-invoice:** Stripe writes a PDF, no XRechnung or ZUGFeRD; ours did. A small business is said to be exempt from issuing them (§ 34a UStDV). The tax adviser has to confirm that before the live mode (`docs/go-live.md`).
- A paid invoice is not changed when the session moves to another day; the panel points at it. A session paid by a credit gets no new invoice.
- **A discount** (`pricing.md`) is in the amount of each line, not a line of its own with a minus: the line and the description say "20% discount on the normal price of 199.00 EUR". Nothing is billed at 100%.

## Operator panel

Beside the title "Test mode: no real money" or "Live: real money". Above the table the sums by month: invoiced, open, paid, gone back, Stripe's fees, what is left. In each line: number, amount, state, dates, how it was paid, fee and rest, links to the PDF and to Stripe. "Fetch again" for all or for one; it says when Stripe was last asked. Links to a PDF expire at Stripe; fetching again renews them. The settings for our own invoicing are hidden, invoices already issued stay readable.

The fee is that of the payment. What Stripe takes for writing invoices is on Stripe's own bill.

## What Stripe takes

As quoted by a search engine from Stripe's German pages, to be checked by the owner in the dashboard: 1.5% + 0.25 EUR for a standard card of the EEA, 1.9% + 0.25 EUR for a premium one, more for others; invoices 0.4% of each paid one. For 199 EUR by standard card that is about 4 EUR. The test mode is free. AWS: nothing new (two standard parameters).

## Data

A bill stays for good, as tax law asks for records of invoices; its address and company go when the booking goes. Stripe has the lead's address, company and invoice address. The privacy texts and the terms are always there and speak of Stripe as an "if": if the page or a mail sends you there to pay, otherwise it gets nothing; the owner has them checked.

## Trying it

`STRIPE=fake npm run dev:account` starts a stand-in for Stripe beside the service, with a page that "pays". `npm run e2e:operator` goes through it in a browser, also through the change to the live mode. The stand-in can play either mode (`mode` in `fake.ts`); its money is made up in both. The tests need no key and no network.

## Left for later

- Delete our own invoicing (`services/account/src/invoice/`, "Send invoice", its texts) once Stripe is live and the owner says so. Issued invoices stay.
- Going live itself: the owner's run of `setup_stripe.py --live`. Only then does this code meet the live Stripe.
- The list "Invoices" in the reports has only our own; for Stripe's the owner takes the export of the dashboard.
