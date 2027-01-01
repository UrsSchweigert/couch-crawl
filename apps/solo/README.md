# Wickwardens for iPhone and iPad

The game for one player as an app, offline (D20). What it is, what it costs and what comes next: `docs/specs/solo-app.md`. The team lead's app is another one, `apps/mobile`.

There is no game in here. The program and the art are those of `apps/game`, so a new level or character reaches the team product and the app from the same files:

- `swaps.ts`: modules of a session, for which `src/instead` has empty ones
- `src/instead/fullGame.ts`: how many floors are free (`FREE_FLOORS`), and the purchase of the rest; `ios/App/App/FullGamePlugin.swift` is its way to Apple's store
- `files.ts`: the few shared files that the app does without
- `index.html`: the parts of the game's page that are not of a session, and the screens before a game
- `src/solo.css`: how those look, and what of the paintings is seen
- `licences`: notices that come in no file of their own
- `store`: the texts for the App Store and the answers to Apple's questions
- `ios`: the project for Xcode; `tools/pictures.mjs`: its icon and launch screen

## Commands

```
npm run dev -w @couch-crawl/solo         the app's page in a browser, http://localhost:5176
npx vitest run apps/solo                 builds it and searches what comes out
python3 tools/art/compress.py etc2       the pictures at half the size (pip install etcpak pillow)
npm run e2e:solo                         builds it for a phone and plays it without a network
```

Into Xcode, on a Mac with Node 24, after `compress.py`:

```
npm run build:app -w @couch-crawl/solo
cd apps/solo && npx cap sync ios && open ios/App/App.xcodeproj
```

`.github/workflows/solo.yml` does the same for the simulator, without signing.

## The owner's steps

1. In [App Store Connect](https://appstoreconnect.apple.com): if the team lead's app is there under the name "Wickwardens", rename it to "Wickwardens Lead" first. Names are taken once in the whole store.
2. Agree to the bundle id `com.wickwardens.game`. After the first upload it can never change.
3. On your Mac, in the clone: the commands under "Into Xcode" above. Target "Wickwardens Dungeon Run", Signing & Capabilities: "Automatically manage signing", choose your team. Run it in the simulator once.
4. The scheme "Wickwardens Dungeon Run" is in git as a shared one. Commit what Xcode made (the team in `project.pbxproj`, `xcshareddata/swiftpm/Package.resolved`) and ship it: Xcode Cloud looks for none of the three itself.
5. Product, Xcode Cloud, Create Workflow. Apple offers to create the app in App Store Connect: bundle id `com.wickwardens.game`, name in the store "Wickwardens: Dungeon Run" ("Wickwardens" alone is taken). No environment variables. Start condition: by hand, or branch `main` when files in `apps/solo` change. Action: Archive, iOS, "TestFlight (Internal Testing Only)". Post-action: TestFlight Internal Testing, with a group you are in.
6. Start a build, then install it from the TestFlight app on your iPhone and iPad.

### The purchase

In App Store Connect, once:

1. Business: sign the **Paid Apps Agreement** and fill in bank and tax data until it says "Active". Before that Apple hands out no product, also not in TestFlight, and the app says that the store does not have it for sale.
2. The app, Monetization, In-App Purchases, "+": type **Non-Consumable**, reference name "Full game", product id `com.wickwardens.game.full`. The id can never be changed or used again.
3. Price: 4.99 EUR (6.99 later, `docs/specs/solo-app.md`), all countries. The app shows whatever stands here.
4. Localizations: English "Full game", "All floors, bosses and the end of the story"; German "Ganzes Spiel", "Alle Ebenen, alle Bosse und das Finale" (45 characters at most). Family Sharing stays off: it cannot be switched off again.
5. Review information: a screenshot of the purchase screen, and the note "Settings on the title screen, Unlock the full game". Then it says "Ready to Submit", which is enough for TestFlight; it may take an hour to arrive there.
6. With the first release: choose the purchase on the page of the app's version, so that both go to review together.

To test it:

- **In Xcode,** without App Store Connect: the scheme uses `FullGame.storekit`, a made-up store with a made-up price. Run the app; Debug, StoreKit, Manage Transactions there refunds, approves and deletes purchases, and the file's Editor menu switches on "Ask to Buy" and failures. If the scheme does not show the file under Run, Options, StoreKit Configuration, choose it there.
- **In TestFlight:** a purchase there is free, with your own Apple Account. Go down from the last free floor, cancel once, buy, close the app, switch on flight mode, "Continue". To begin anew: a Sandbox tester (Users and Access, Sandbox) can clear its purchases.
- "Restore purchase": delete the app, install it again. It should be unlocked at the start already; if not, the button does it.

The menus are described from Apple's documentation, as for the team lead's app, and may be named a little differently.

### The store page

The texts for App Store Connect, the answers to Apple's questions and the note for the reviewers are in `store/`, to be pasted by hand; `store/README.md` says what is still open. The support and the privacy address work once a release of the website has the two pages.

## What only a Mac or a phone shows

- That the project compiles: Swift and Xcode do not run on Linux.
- A purchase, its approval, a refund and "Restore purchase" at Apple. The tests here answer in the store's place.
- That the page's policy (`connect-src 'self'`) lets the app read its own files at `capacitor://localhost`, and that the compressed pictures are taken there.
- Frame rate, heat, memory, sound, vibration, a game controller, and whether everything can be reached with the thumbs.
- The status bar and the line at the lower edge being away, the screen staying on, and turning between the two landscape sides.
