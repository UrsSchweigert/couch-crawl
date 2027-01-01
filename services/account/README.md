# Account service

Sign-in, accounts, credits, bookings and opening times for team leads (`docs/specs/accounts-booking.md`). Local only so far: it keeps everything in memory, prints mails to the console and takes no money.

```
npm run dev -w @couch-crawl/account    # http://127.0.0.1:8788
```

- The team lead pages are `apps/admin/account.html`. `npm run dev:account` starts this with the game server, the game and the admin app, so that booked links open (`ACCOUNT_KEY` on both sides).
- The sign-in code is in the console. Operator calls, and so the panel `apps/admin/operator.html`, work for the addresses in `OPERATOR_EMAILS` (default `operator@example.test`).
- `ACCOUNT_PORT` changes the port, `SITE_URL` the address in the links (default `http://localhost:5173/`).
- The API is listed at the top of `src/server.ts`. Database, mail, sign-in, store, clock and code generation are interfaces, so that AWS can take their place later.
- Payments through Stripe (`docs/specs/stripe.md`, `src/stripe/`) are off on one computer. On AWS `STRIPE_MODE` says `test` or `live`. `STRIPE=fake npm run dev:account` tries them with a stand-in.
- Pictures of sessions (`docs/specs/pictures.md`, `src/pictures.ts`) are kept in memory here and in a private S3 bucket on AWS.
- Mails with team leads are kept with their booking for 90 days (`src/mails.ts`). Received ones (`src/mime.ts` reads them) come from a private S3 bucket on AWS, once `infra/aws/setup_replies.py` has run; with its `--contact` also those to info@wickwardens.com, which are kept as conversations (`src/talks.ts`) and, after its `--answer`, answered in the panel. Locally none arrive.
- It may log no address and no code; only the console mail of local mode shows them.
