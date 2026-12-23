# Admin app

The team lead's remote control for a session. It is not a game controller.

Built (M1-07): a mobile web page with a placeholder sign-in, creating a session, the invite link, the lobby list, lock, remove, start, pause, restart and end. The same controls (`src/panel.ts`) appear as "Host controls" in the game app for whoever created the session there with `?online`. `npm run dev` serves it on port 5174.

The server gives the creator of a session an admin key and obeys only connections that show it. Real team lead accounts, payment and the Capacitor apps come later.

For a running session the page also has "Bring to party" for each player, "Divine intervention" against the boss of the place, and the progress of the run against the session's time (`src/progress.ts`; `docs/03-system-design.md`).

"Invite by email" (`src/invitations.ts`, M2-07) sends the link to up to ten players through the server and shows what became of each mail. Whom a mail went to is kept in the lead's browser for the current session, to send the link again per person or to all. It needs the create key where there is one; a local server sends nothing and the page says so.

## Built for the web

`VITE_SERVER_URL` (the game server, default port 8787 of the page's host) and `VITE_START_URL` (the function that starts it, default none) are read when the game and this page are built. With either set, this page asks for the create key, starts a stopped server and waits for it, and the invite link points at the site's root: the page is served under `/admin/` of the game's site (`infra/aws/publish.sh`). In the built site, open `/admin/`, with the slash.
