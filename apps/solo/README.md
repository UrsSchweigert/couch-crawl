# Wickwardens for iPhone and iPad

The game for one player as an app, offline (D20). What it is, what it costs and what comes next: `docs/specs/solo-app.md`. The team lead's app is another one, `apps/mobile`.

There is no game in here. The program and the art are those of `apps/game`, so a new level or character reaches the team product and the app from the same files:

- `swaps.ts`: modules of a session, for which `src/instead` has empty ones
- `files.ts`: the few shared files that the app does without
- `index.html`: the parts of the game's page that are not of a session, and the screens before a game
- `src/solo.css`: how those look, and what of the paintings is seen
- `licences`: notices that come in no file of their own
- `ios`: the project for Xcode; `art` and `tools/pictures.mjs`: its icon and launch screen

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

The menus are described from Apple's documentation, as for the team lead's app, and may be named a little differently.

## What only a Mac or a phone shows

- That the project compiles: Swift and Xcode do not run on Linux.
- That the page's policy (`connect-src 'self'`) lets the app read its own files at `capacitor://localhost`, and that the compressed pictures are taken there.
- Frame rate, heat, memory, sound, vibration, a game controller, and whether everything can be reached with the thumbs.
- The status bar and the line at the lower edge being away, the screen staying on, and turning between the two landscape sides.
