# The team lead's app for iPhone and Android

The team lead's sessions and their controls on the phone (#89), made with Capacitor 9. Players need no app.

- **Bundle id and package name:** `com.wickwardens.lead`. It can never change once a build is in a store.
- **What it does:** sign in by mailed code, see the sessions, share a link, ask for another time, cancel, control a running session, look at its pictures, delete the account.
- **What it leaves out (D16):** asking for a session, also a free trial; paying; amounts; credits; every link to a web page. It is a page of its own (`index.html`, `src/main.ts`) made from the modules of `apps/admin/src/account` and, for a running session, `apps/admin/src/session` (two areas, see `apps/admin/README.md`), not the account page with parts hidden: something new on that page, such as a payment, cannot turn up in the app by itself. `src/links.ts` lets a tap lead to a mail and to the app's own page only. Tests: `test/`, `e2e/app.spec.ts`.
- **Links:** `https://wickwardens.com/play/?code=...` opens the app where it is installed. The account page is not claimed, as it shows prices.
- **Imprint:** named as text. It could not be checked from the agent's session whether that page leads to prices.
- **Old versions stay in use.** Whoever does not update keeps calling the account service and the game server: do not remove or rename what `src/main.ts` and the modules it uses call, or people with an older app stand before an error.

## Try it

```
npm run dev:account                      # the services
npm run dev -w @couch-crawl/mobile       # the app's page, http://localhost:5175
npm run e2e:app                          # the same in a phone-sized browser, by itself
```

`npm run check` needs neither Android's nor Apple's tools. For the native projects (`android/`, `ios/`) use Node 24:

```
VITE_ACCOUNT_URL=https://... VITE_SERVER_URL=https://... npm run sync -w @couch-crawl/mobile
cd apps/mobile/android && ./gradlew assembleDebug        # JDK 21, Android SDK 37
open apps/mobile/ios/App/App.xcodeproj                   # Xcode 27
```

Pictures: `node apps/mobile/tools/pictures.mjs` draws icons, launch screens and Google's banner from the project's own logo and pictures. `npx tsx tools/media/store.ts` takes the screenshots for both stores from the app as built. `CHROMIUM` names a browser of your own for both.

## Workflows

Both need the repository variable `ACCOUNT_URL`, the account service's address. Without it `app.yml` says so and builds nothing.

| Workflow | Starts | Does |
| --- | --- | --- |
| `app.yml` | by hand, or when the app's files change on `main` | Compiles both; the artifact `wickwardens-android-debug` is an Android app to install and try. No secrets |
| `app-stores.yml` | by hand, from `main` | Signs; TestFlight for the team's own testers; Google Play internal testing as a draft |

`app-stores.yml` sends nothing for review and gives nobody anything. Its secrets are in the GitHub environment `app-stores`, which lets in only `main` and asks the owner before each job. Pull requests and forks cannot start it. The jobs that compile run code of others (npm, Gradle, Swift packages) and have no secrets; the jobs with secrets only sign and upload what comes out, from a clean checkout. Without the secrets of a store, that store's job says so and ends. The iPhone build is marked for internal testers only: Apple refuses such a build for the App Store, so the one for the store needs `INTERNAL_ONLY=false` in `tools/testflight.sh`, a later step on purpose.

## The owner's steps

On your Mac, in an up-to-date clone, after `npm ci`, with Node 22 or later and `gh auth login` done. The menus are described from the stores' documentation and may be named a little differently. The script prints no secret; the keys stay in `~/wickwardens-app-keys`.

**Before everything:** the account service has to let the app in. As in `infra/aws/README.md`, "The app's origins".

### Try it on an Android phone (needs no store)

GitHub, Actions, "App", newest run, artifact `wickwardens-android-debug`: unpack it, send `app-debug.apk` to the phone, open it and allow the installation. Remove it before you install another one or the one from Google Play.

### Google Play

1. `node apps/mobile/tools/setup-stores.mjs android` makes the upload key and stores it as a secret. Put a copy of `~/wickwardens-app-keys` into your password manager.
2. GitHub, Actions, "App to the test tracks", Run workflow: version `0.1.0`, Android on, iPhone off. Allow it when GitHub asks. Download the artifact `wickwardens-android-signed`.
3. [Play Console](https://play.google.com/console), Create app: name Wickwardens Lead, English, App, Free. Then Testing, Internal testing, Create new release: accept Play App Signing, upload `wickwardens.aab` by hand (Google wants the first one so), and add yourself as a tester.
4. Play Console, App integrity, Play app signing, **App signing key certificate** (not the upload key), SHA-256: `node apps/mobile/tools/setup-stores.mjs fingerprint <value>`.
5. For later uploads by GitHub: in the [Google Cloud console](https://console.cloud.google.com) make a project, enable "Google Play Android Developer API", then IAM, Service accounts, Create, without any role; Keys, Add key, JSON. In the Play Console under Users and permissions invite the account's address, for this app only, with only "View app information" and "Release apps to testing tracks". Then `node apps/mobile/tools/setup-stores.mjs google <file.json>` and delete the file.

From then on step 2 uploads by itself, and you release the draft in the Play Console. If a run says that Google does not hold changes back: nothing was changed; upload the artifact by hand as in step 3.

### Apple: Xcode Cloud

The owner's choice (2026-12-26): Apple builds from `main`, signs with certificates it keeps itself, and hands the build to TestFlight. No API keys and no certificate to export. `ios/App/ci_scripts/ci_post_clone.sh` builds the app's pages on Apple's machine. The menus are described from Apple's documentation and may be named a little differently.

Once, on your Mac, with Xcode 27 and Node 24:

1. In the clone: `npm ci`, then `VITE_ACCOUNT_URL=$(gh variable get ACCOUNT_URL) VITE_SERVER_URL=https://game.couchcrawl.derschweigert.de npm run sync -w @couch-crawl/mobile`, then `open apps/mobile/ios/App/App.xcodeproj`.
2. Target "Wickwardens Lead", Signing & Capabilities: "Automatically manage signing", choose your team, and see that "Associated Domains" is listed without an error. Run it in the simulator once.
3. The scheme "Wickwardens Lead" is in git as a shared one, as Xcode Cloud needs it: nothing to tick.
4. Commit what Xcode made and ship it: the team in `project.pbxproj`, what is new in `App.xcodeproj/xcshareddata` and `App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved` (Xcode Cloud does not look for package versions itself). Put the Team ID into `links.json`.
5. Product, Xcode Cloud, Create Workflow. Let Apple's GitHub app see this repository only. Apple offers to create the app in App Store Connect: bundle id `com.wickwardens.lead`, name Wickwardens Lead.
6. In the workflow: Environment, two variables, `VITE_ACCOUNT_URL` (`gh variable get ACCOUNT_URL`) and `VITE_SERVER_URL` (`https://game.couchcrawl.derschweigert.de`). Start condition: branch `main`, only when files in `apps/mobile`, `apps/admin` or `packages/protocol` change, so that not every push builds. Action: Archive, iOS, "TestFlight (Internal Testing Only)". Post-action: TestFlight Internal Testing, with a group you are in.

Each build then starts by itself from `main`, or by hand with "Start Build". Apple includes some hours of building each month with the membership; App Store Connect shows how many are left. Internal testers are users of your App Store Connect team. A build for the public needs the distribution "TestFlight and App Store" instead.

`app-stores.yml` can still sign and upload the iPhone app from GitHub (`setup-stores.mjs apple`); with Xcode Cloud it is not needed, and it is started with "iPhone" off.

### Links that open the app

Commit `apps/mobile/links.json` (the Team ID and the fingerprint are public) and make a release: `infra/aws/publish.sh` then puts `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` on the website. Until then links open in the browser as before. Phones look at these files when the app is installed, so install it again afterwards.

## Before a release to the public

Texts, pictures and answers for both stores are in `store/`. Open: the points in `ops/HUMAN_TODO.md`, "App stores".
