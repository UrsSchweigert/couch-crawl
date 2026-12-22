# Website for team leads (draft, #48)

A static page without a build step. It is **not published**: it has no `package.json`, so `npm run build` leaves it out, and neither GitHub Pages nor `infra/aws/publish.sh` copies it. Publishing needs the owner's approval.

Look at it with `npx vite apps/site --port 5290`.

- **Dashed boxes** are for the owner: how to ask for a trial, imprint, privacy. The page must not go online with them.
- **Claims** are what the game does today. When voice chat, accounts or payment are built, change "You play along", the price note and the IT section. The IT section follows `docs/03-system-design.md`.
- **Pictures** are screenshots of the game on the dev server: the dungeon with `?watch&floor=N` (bots, with made-up names in place of "Bot 1"), the yard and the phone from a real local session.
- **Colours and fonts** are copied from the game (`docs/specs/interface.md`), the logo from `docs/art/logo/2-window-*`.
