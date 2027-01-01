# Admin app

The team lead's remote control for a session. It is not a game controller.

Built (M1-07): a mobile web page with a placeholder sign-in, creating a session, the invite link, the lobby list, lock, remove, start, pause, restart and end (asked about first, `src/ending.ts`, and undone with "Open it again"). The game has a compact list of the same controls (`src/panel.ts`) as "Host controls" for whoever created the session there with `?online`. `npm run dev` serves it on port 5174.

The server gives the creator of a session an admin key and obeys only connections that show it. The iPhone and Android app (`apps/mobile`) is made from modules of `src/account` and `src/session`; what these say must name no price and link to no web page (D16).

`account.html` (`src/account/`) is the team lead's account: sign-in by mailed code, booking with a fake store, and the controls of a booked session while it runs. It talks to `services/account` (`VITE_ACCOUNT_URL`, default port 8788 of the page's host); start everything with `npm run dev:account`. The placeholder sign-in of the first page stays for sessions made on the spot.

`check.html` (`src/check/`) is the connection test (#124): `docs/specs/connection-test.md`.

`operator.html` (`src/operator/`) is the operator panel, made for a desktop: a table of all bookings with their actions, invoices and mails (`bookings.ts`, order and search in `table.ts`, `mails.ts`, payments in `stripe.ts`), mails to the public address (`talks.ts`), test sessions on the live server (`tests.ts`), and behind the wheel opening times, closed dates, capacity, credits, texts and invoice details. Same sign-in; the account service refuses every address that is not in `OPERATOR_EMAILS`.

`overview.html` (`src/operator/overview/`) is the operator's overview for a phone: what goes on now and each table in short, read-only. Words and sums are in `summary.ts`, without DOM. `docs/specs/accounts-booking.md`, "As built: the overview".

For a running session the page also has "Let a bot play" (for a break) and "Bring to party" for each player, "Divine intervention" against the boss of the place, and the progress of the run against the session's time (`src/progress.ts`; `docs/03-system-design.md`).

"Invite by email" (`src/invitations.ts`, M2-07) sends the link to up to ten players through the server and shows what became of each mail. Whom a mail went to is kept in the lead's browser for the current session, to send the link again per person or to all. It needs the create key where there is one, or the controls of a booked session; a local server sends nothing and the page says so.

## Two areas (#111)

| | Page here | In the app | Modules |
| --- | --- | --- | --- |
| Booking management | `account.html` | its first page | `src/account/`, screens in `pages.ts` |
| Session controls | `index.html`, `account.html?session=<id>` | "Open the session" | `src/session/screens.ts` |
| Controls beside the game | the game's page | none | `src/panel.ts` |

Nothing of one area stands on a screen of the other. What both kinds of session controls do and say is in `src/parts.ts`; `src/look.ts` and `look.css` are the common look, `src/route.ts` the addresses of the screens (after the `#`).

The session has four tabs: **Now** (the situation and its main action, worked out in `src/session/situation.ts`), **Party** (health, connection, and a screen for each player), **Chronicle** (statistics) and **Setup** (link and invitations, lock, quests, reward, pictures, website at the end, decorations, the run, end). The room behind is the party's place; without a run, and in all of the booking area, it is the Crypt. What the pages know of the party comes from the server's `lead` message (`docs/03-system-design.md`, "What the lead sees"). The screens are drawn anew with each message and patched into the page (`src/session/morph.ts`), so that focus and typed text stay.

## On the home screen

`account.html` and `index.html` can be added to a phone's home screen and then fill it, upright, without the browser's bars (`home/manifest.json`, `home/plugin.ts`, icons made by `node apps/admin/home/icons.mjs`). Whichever of them it was added from, the icon opens `account.html`, with nothing after it: no booking, code or key is saved in it. The key of a session is never in an address in any case. As there is no browser button to go back, every screen has a way of its own. A build without the account pages leaves all of this out, and the app's build has none of it. An iPhone keeps the sign-in of a home-screen page apart from Safari's: the lead signs in there once more.

## Built for the web

`VITE_SERVER_URL` (the game server, default port 8787 of the page's host) and `VITE_START_URL` (the function that starts it, default none) are read when the game and this page are built. With either set, this page asks for the create key, starts a stopped server and waits for it, and the invite link points at the site's root: the page is served under `/admin/` of the game's site (`infra/aws/publish.sh`). In the built site, open `/admin/`, with the slash.
