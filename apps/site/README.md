# Website for team leads (#48)

A static page without a build step, at the root of `couchcrawl.derschweigert.de`: `infra/aws/publish.sh` copies it there, with the game at `play/` and the lead's pages at `admin/`. A small script in its head sends a root address with a game query (`?code=` and the like) on to `play/`. The owner approved publishing on 2026-12-23.

Look at it with `npx vite apps/site --port 5290`.

- **Owner's answers (2026-12-23):** trials need an account (`docs/specs/accounts-booking.md`); no price on the page for now; a run is 60 to 90 minutes; the imprint is a link to the company's; the IT statements may be made, after re-checking each against code and server settings before publishing.
- **Claims** are what the game does today. When voice chat or online payment are built, change "You play along", the price note and the IT section. The IT section follows `docs/03-system-design.md`.
- **Reader.** The team lead or sponsor of 4 to 10 colleagues, who decides and pays: first what they get, then their part, then the game.
- **Film** (`video/`): recorded from the running game by `tools/media/montage.ts`, which also cuts it; 35 s, no sound. Bots play the dungeon, the phone is the lead's real page in a real local session. Record it again when the game's look or a caption's claim changes. It loads and plays only once in view, and not by itself for readers who want less motion.
- **Pictures of the five steps** (`step-*`): from the running game with bots (`?watch&safe&day=2027-03-10`, the film's clock and names, twice the pixels), cut to 3:2, WebP at quality 82. Seed, floor and tick: explore 5, 1, 803; quest 5, 4, 9163 and puzzle 3, 8, 19793 (both with `&quests=fifty,doors`); fight 6, 5, 3453; boss 6, 9, 31763. When the simulation changes, find new moments. A caption says only what is in its picture.
- **Large scenes** (`team` for the film, `king` for the page): built from the game's own figures by `tools/blender/site.py` and rendered like every asset (`ID=site-team`, `site-king` with `tools/blender/render.py`), then saved here as WebP at quality 84. `phone` is cut from the lead's page that the film's session leaves behind (`running.png`).
- **Colours and fonts** are copied from the game (`docs/specs/interface.md`), the logo from `docs/art/logo/2-window-*`.
- **Phones** (up to 560 px wide) show the film, the steps and the King from edge to edge, the King cut to 5:4. After changing a picture, look at the page at 360 by 740 as well.
