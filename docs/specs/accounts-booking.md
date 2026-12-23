# Accounts and booking

Owner's wish of 2026-12-23: whoever asks for a session needs an account; an operator panel manages trial and play slots and their times; session keys and links reach the team lead through the account and by email, and can be viewed and changed in the account and in the app. Built now with a fake store (D7). Players still need no account (D17).

## Roles

| Who | Signs in | Can |
| --- | --- | --- |
| Team lead | Email address and a one-time code | Request a trial, buy (fake) and book sessions, see the link, move or cancel, send invitations, delete the account |
| Operator (the owner) | The same sign-in, for addresses in the server's operator list | Set opening times and how many sessions run at once, see and change every booking, grant or take back credits |
| Player | Nobody | Join by link with a name |

## Rules

- **Trial:** once per account, 1 hour, 2 players (D15). **Play:** one credit, 4 hours from the start, 10 players. The game server enforces both.
- **Opening times** are weekly windows plus closed dates. Times are stored in UTC and shown in the viewer's time zone.
- **Capacity:** sessions that may run at the same time, 1 by default. A play booking holds 4 hours, a trial 1 hour.
- **Booking:** pick a free start, at least 15 minutes ahead and at most 90 days. Move or cancel until the start; a cancelled play booking returns the credit, a cancelled trial can be booked again.
- **Link:** made when the booking is made, the same after a move, dead after a cancellation or when the time is over. The team lead's controls open only for the signed-in team lead.
- **Before the start** the link shows when the session begins. The server is woken 10 minutes ahead.
- **Mails:** sign-in code; booking confirmation with link and time; change; cancellation. Sent from the address invitations use.

## Parts

- `services/account`: sign-in, accounts, credits, bookings, opening times. Storage, mail and sign-in sit behind interfaces, so all of it runs and is tested on one computer with a memory store and codes printed to the console.
- Team lead pages: account, bookings and booking form, in `apps/admin` (the same pages become the app in Beta).
- Operator panel: opening times, capacity, bookings, credits.
- On AWS: Lambda and DynamoDB, sign-in by Cognito email code, a scheduler to wake the server. **Nothing is created before the owner has confirmed the cost.**

## Data

Email address, credits, bookings (time, kind, state), sign-in records. No player names or addresses (invitations stay as they are). Deleting an account removes all of it; invoices, once there is payment, are kept as the law asks. The website's privacy text and IT section are updated when accounts go live.

## Not now

Real payment and invoices, app store packaging, more than one team lead per account, reminders, calendar files.

## Order

1. `services/account` with tests (M1-22).
2. Team lead pages and mails, locally (M1-23).
3. Operator panel (M1-24).
4. AWS, after the cost is confirmed (M1-25).
