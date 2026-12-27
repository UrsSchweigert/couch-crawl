# Going live with real payments

For the owner. Until you do step 3, everything runs in Stripe's test mode as before. What happens to the test data: `specs/stripe.md`, "Test data once it is live". What the program could not check is marked with "check".

## 1. Before: at Stripe

In Stripe's dashboard, live mode. Names of menus may differ a little.

- [ ] Activate the account: business details, identity, bank account for payouts. The script stops if Stripe does not let you take payments yet
- [ ] Settings, Business: your name or business name, address and support address, as customers are to see them; the name on card statements
- [ ] Settings, Billing, Invoices: what stands at the top of an invoice (name, address, logo), and invoice numbers one after another **for the whole account**, not for each customer. The test mode has settings of its own: they do not come along
- [ ] No tax there: leave Stripe Tax and default tax rates off. The § 19 note, your address and tax number come from us, in the footer of each invoice (operator panel, wheel, "Invoice details"). Do not add a second note at Stripe
- [ ] Settings, Payment methods: cards on. Leave bank transfer and direct debit off (`specs/stripe.md`, "Cards only")
- [ ] Settings, Customer emails: decide whether Stripe mails receipts for payments and refunds. We mail the lead ourselves; Stripe's come on top
- [ ] Developers, API keys, live mode: a restricted key with "Write" for Customers and Invoices and "Read" for Payment Intents, Charges, Disputes and Balance. Keep the secret key at hand too. Never put either into a chat, a mail or a file of the project

## 2. Before: law, tax and your own data

- [ ] Tax adviser, with a sample of Stripe's test invoice: is it complete with the § 19 note; no e-invoice (Stripe writes only a PDF; § 34a UStDV is said to exempt small businesses, check); what is needed when a paid session moves to another day, when money goes back, when 20% is kept, and when a credit pays; how long to keep what
- [ ] Lawyer: the texts under "Texts that need your word", below
- [ ] Operator panel: "Invoice details" are right. Look at "Money to pay back" and at the sessions to come. **Everything from before counts as a test from step 3 on, also what you marked as paid by hand.** If a real customer has paid you, write down who and what
- [ ] Write down **every** entry under "Money to pay back": who, how much, until when. After the switch none of them is there any more. Those that no test card paid for are listed under "From the test time", also if the account is gone, but without a date and without a reminder
- [ ] Choose a quiet moment, with no session about to start

## 3. Going live

After the release that contains this, in an admin session on your computer or in AWS CloudShell, with the project's files:

```
python3 -I infra/aws/setup_stripe.py --check      # "listens to Stripe", "switched on: test"
python3 -I infra/aws/setup_stripe.py --live       # asks for two live keys, hidden, then for: take real money
python3 -I infra/aws/setup_stripe.py --check      # "switched on: live, REAL money"
```

It charges nothing and mails nobody. To try the keys it makes a customer and an empty draft of an invoice and deletes both. If the service does not understand Stripe's messages, it goes back to the test mode by itself; test payments may count as nothing by then. **If it ends with "PAYMENTS ARE LIVE NOW"**, they are: do what it says next (`--off`, or `--live` again) and do not run `create.py` before that.

## 4. Right after

- [ ] Operator panel: "Live: real money" stands beside "Payments through Stripe", and the warning beside "Automatic confirmation" is gone
- [ ] Go through "From the test time" above the table. Cancel booked sessions that are not to take place: they open for free otherwise. Confirm or decline those that wait again. Give credits again that you want to honour
- [ ] Stripe's dashboard, **test mode**: delete the webhook endpoint of the account service. Delete test customers too if real people tried it: their names and addresses are there
- [ ] One real payment, with an address and a card of your own: request the smallest session without a host, more than 48 hours ahead, pay it, and look at the invoice (name, number, § 19 note, no VAT), at the mails and at the line in the panel. It is a real invoice: tell your tax adviser that it was a test
- [ ] Its refund: cancel it on the account page "for the money", do in Stripe what "Money to pay back" says, and wait until that note goes by itself. Stripe is said to keep its fee (check)
- [ ] The first payout has arrived in your bank account, some days later

From now on "Money to pay back" is a promise with a date: 14 days. Nothing goes back by itself.

## 5. Going back

- **Stop taking payments:** void the open invoices in Stripe's dashboard and write down what is under "Money to pay back". Then `python3 -I infra/aws/setup_stripe.py --off`. Paid sessions and real credits stay. You then send invoices and mark payments by hand, as before Stripe. `--live` goes on where it was.
- **Never go back to an older release of the account function.** After going live, do not roll it back to one from before the live mode was built (2026-12-27): it does not know which money is real. Use `--off` instead.
- **Only new sessions are the problem:** untick "Automatic confirmation" in the panel, and nothing is confirmed without you. That needs no script.
- **Back to the test mode** works only as long as no real money has come in: `--off`, then the script without `--live`. After your first real payment the service refuses it for good. Try things out on your own computer then (`STRIPE=fake npm run dev:account`).
- **A key got into wrong hands:** roll it in Stripe's dashboard at once, then run the script with `--live` again.

## Texts that need your word

Looked at on 2026-12-27: website (terms, privacy), account page, mails. Nothing in them becomes false by going live: the paragraphs about Stripe say "if we send you to Stripe to pay". Nothing was rewritten. For you and the lawyer:

1. **Automatic confirmation.** The website says "We confirm it before anything is paid", the account page "payment starts only after we confirm". That stays true, but nobody says that the confirmation can come at once and without a person, and that the contract then stands.
2. **Time to pay.** The terms do not say that an automatically confirmed session lapses if it is not paid within 5 days, or by 24 hours before the start. Mail and account page do.
3. **Card only.** Neither website nor terms say it before the request. A company that pays only by bank transfer finds out on Stripe's page.
4. **Price and VAT.** Website and account page show the price per session and "No VAT is charged (§ 19 UStG)" (the website since 2026-12-27). Is that how it has to be said?
5. **Companies only?** No text says that only businesses may book. If consumers can, more is needed: among other things a button that says plainly that it costs money (§ 312j BGB; ours says "Request a play session, ...: 199 EUR").
6. **Terms of sale.** There are only the paragraphs on the website; nobody ticks that they agree. Is that enough for the cancellation fee, and for "valid until the end of the third year"?
7. **Credits of the test time.** The texts promise that a credit is valid for years. Those from the test mode end on going live. If somebody outside your own circle has one, give it again.
8. **Privacy.** Named are Stripe, what it gets and that it keeps invoices "as long as the law asks". Not named: that we keep number, dates and amount of each invoice for good; anything about the test phase, in which data of whoever tried it went to Stripe too.
9. **Flat-rate fee.** Since 2026-12-27, on your word, the website no longer says that a lower loss may be shown; account page and cancellation mails still do. Without that offer a flat fee in standard terms is likely void (§ 309 Nr. 5 b BGB).
10. **Imprint** is the one of derschweigert.de. Does it name the business that writes the invoices?
