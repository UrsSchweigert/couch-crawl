# Admin app

The team lead's remote control for a session. It is not a game controller.

Built (M1-07): a mobile web page with a placeholder sign-in, creating a session, the invite link, the lobby list, lock, remove, start, pause, restart and end. The same controls (`src/panel.ts`) appear as "Host controls" in the game app for whoever created the session there with `?online`. `npm run dev` serves it on port 5174.

The server gives the creator of a session an admin key and obeys only connections that show it. Real team lead accounts, payment and the Capacitor apps come later.
