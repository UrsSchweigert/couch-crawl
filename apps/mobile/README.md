# The team lead's app for iPhone and Android

The team lead's sessions and their controls on the phone (#89), made with Capacitor 9. Players need no app.

- **Bundle id and package name:** `com.wickwardens.lead`. It can never change once a build is in a store.
- **What it does:** sign in by mailed code, see the sessions, share a link, ask for another time, cancel, control a running session, look at its pictures, delete the account.
- **What it leaves out (D16):** asking for a session, also a free trial; paying; amounts; credits; every link to a web page. It is a page of its own (`index.html`, `src/main.ts`) made from the modules of `apps/admin/src/account`, not the account page with parts hidden: something new on that page, such as a payment, cannot turn up in the app by itself. `src/links.ts` lets a tap lead to a mail and to the app's own page only. Tests: `test/`, `e2e/app.spec.ts`.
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

Pictures: `node apps/mobile/tools/pictures.mjs` draws icons, launch screens and Google's banner from the project's own logo and pictures. `SIZE=440x956@3 SHOTS=$PWD/apps/mobile/store/ios npm run e2e:app` makes the iPhone screenshots, `SIZE=360x640@3` with `store/android` Android's.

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
3. [Play Console](https://play.google.com/console), Create app: name Wickwardens, English, App, Free. Then Testing, Internal testing, Create new release: accept Play App Signing, upload `wickwardens.aab` by hand (Google wants the first one so), and add yourself as a tester.
4. Play Console, App integrity, Play app signing, **App signing key certificate** (not the upload key), SHA-256: `node apps/mobile/tools/setup-stores.mjs fingerprint <value>`.
5. For later uploads by GitHub: in the [Google Cloud console](https://console.cloud.google.com) make a project, enable "Google Play Android Developer API", then IAM, Service accounts, Create, without any role; Keys, Add key, JSON. In the Play Console under Users and permissions invite the account's address, for this app only, with only "View app information" and "Release apps to testing tracks". Then `node apps/mobile/tools/setup-stores.mjs google <file.json>` and delete the file.

From then on step 2 uploads by itself, and you release the draft in the Play Console. If a run says that Google does not hold changes back: nothing was changed; upload the artifact by hand as in step 3.

### Apple

1. [App Store Connect](https://appstoreconnect.apple.com), Users and Access, Integrations, App Store Connect API: note the **Issuer ID** and make two team keys. One with the role **Admin**, for the script only; one with the role **Developer**, for GitHub. Download both files (`AuthKey_....p8`; Apple gives each only once) and keep their names.
2. `node apps/mobile/tools/setup-stores.mjs apple --issuer <Issuer ID> --admin <AuthKey_ADMIN.p8> --upload <AuthKey_DEVELOPER.p8>` registers the bundle id with its links, makes the certificate and the profile, stores six secrets and writes the Team ID into `links.json`.
3. Revoke the Admin key and delete both files.
4. App Store Connect, Apps, New App: iOS, Wickwardens, English, bundle id `com.wickwardens.lead`, SKU `wickwardens-lead`. If the name is taken, the store's name can differ from the one under the icon.
5. GitHub, Actions, "App to the test tracks": version `0.1.0`, iPhone on. Then App Store Connect, TestFlight, Internal Testing: make a group with yourself in it and install the app through TestFlight.

Certificate and profile are valid for a year; then steps 1 to 3 again. If Apple refuses the upload for lack of rights, make the second key with the role App Manager and repeat step 2.

### Links that open the app

Commit `apps/mobile/links.json` (the Team ID and the fingerprint are public) and make a release: `infra/aws/publish.sh` then puts `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` on the website. Until then links open in the browser as before. Phones look at these files when the app is installed, so install it again afterwards.

## Before a release to the public

Texts, pictures and answers for both stores are in `store/`. Open: the points in `ops/HUMAN_TODO.md`, "App stores".
