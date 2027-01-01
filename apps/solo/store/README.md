# For the store page of "Wickwardens: Dungeon Run"

Nothing here is submitted by a workflow. The texts are in `en.md` and `de.md`, one block for each field; `apps/solo/test/store.test.ts` holds them to Apple's lengths, to what the app is, and to naming no price (the store shows it beside the button). The team lead's app has its own, in `apps/mobile/store`.

**State (2027-01-01):** drafts. The owner has not read them, a lawyer neither. The pictures are missing, see below.

## Before it is pasted

| Line | When |
| --- | --- |
| "Battlemage" and "Rogue" in both descriptions | Take both lines out if the build that is submitted does not have the two classes (#168). Nothing else in the texts counts or names them |
| "(full game)" in the captions | Stays: Apple wants pictures to say what has to be bought (2.3.2) |

## The same in all languages

| Field | Entry |
| --- | --- |
| Bundle id | `com.wickwardens.game` |
| Primary language | English (U.S.); add German |
| Category | Games: Role-Playing, second Action |
| Price of the app | Free; the purchase is in `../README.md`, "The purchase" |
| Copyright | `2027 DerSchweigert`; the owner says whether the full name belongs there |
| Made for Kids | No |
| Content of others | Yes, with the rights to it: fonts and libraries, listed in the app under "Licences". Open points: `docs/specs/solo-app.md`, "Licences" |
| Encryption | None (`ITSAppUsesNonExemptEncryption` is set, so Apple does not ask) |
| Contact for players | `info@wickwardens.com`, on the help page behind the support address and in the app. It has to receive mail before anything is submitted (`ops/HUMAN_TODO.md`) |
| Sign-in for the review | Not needed |
| What's new | Not asked for with the first version |

The store lists the app's languages by what the build declares, which is English alone. That fits the menus; the description says what is in German.

## App Privacy

**"No, we do not collect data from this app."** Apple counts as collected what leaves the device. The app may connect to nothing but itself (`connect-src 'self'`), and what Apple collects itself is not ours to declare. The same is in `ios/App/App/PrivacyInfo.xcprivacy`. Tracking: no. A mail from a player comes from outside the app and is in the privacy text.

## Age rating

What comes out should be **13+**, from the fights alone. Apple's questions as read on 2027-01-01:

| Question | Answer | Why |
| --- | --- | --- |
| Parental controls, age assurance | No | There are none. "Ask to Buy" is Apple's |
| Unrestricted web access | No | Two fixed links, opened in the browser |
| User-generated content, social media, messaging, shared location, advertising | No | None is in the app |
| Profanity or crude humor | None | No such words in the story, in either language |
| Horror or fear themes | Infrequent | A dungeon with menacing fiends. In the story nobody is evil and nobody dies |
| Alcohol, tobacco, drugs | None | The only inn has no drinks in its lines |
| Dating; medical; wellness; sexuality; nudity | None | |
| Cartoon or fantasy violence | **Frequent** | Fighting fiends is the game. No blood |
| Realistic violence, graphic violence | None | |
| Guns or other weapons | **Frequent** | Swords, bows and daggers the whole time. No guns |
| Gambling, simulated gambling, contests | None | |
| Loot boxes | No | Chests are found, never bought, and gold cannot be bought either |

Look at the two "None" about realistic violence and the "Infrequent" about fear once with your own eyes: they are judgements, and the owner answers for them.

## Accessibility

Voluntary for now. Apple lets one tick only what carries through everything: first start, settings, purchase and the game itself.

| Feature | Answer | Why |
| --- | --- | --- |
| Dark interface | Yes | Everything is dark, always |
| Reduced motion | Only after a look on a device | With the system's setting nothing shakes, lights do not flicker and a boss comes with a still picture. Figures and the short flashes of hits stay (`docs/specs/access.md`) |
| VoiceOver, Voice Control | No | The game is a picture |
| Larger text | No | 1.15 times, Apple asks for twice |
| Differentiate without colour, sufficient contrast | Not yet | Not looked through |
| Captions, audio descriptions | No | Nobody speaks; sounds have no captions |

## For the reviewers

```text
This is a complete game for one player. It works offline; no account and no sign-in are needed.

The purchase: on the title screen open "Settings", then "Unlock the full game". "Restore purchase" is beside it. In the game it is offered on the stairs from floor 2 to floor 3: floors 1 and 2 are free. The single non-consumable product is com.wickwardens.game.full.

Privacy policy and contact are in the app too: "Settings", then "Privacy and contact". The address info@wickwardens.com there opens the mail app, the two links open in the browser.

"Wickwardens Lead", if you find it under our account, is a different product: a remote control for team sessions that a company has booked. It contains no game, and this app has nothing of it.

The game is played with the device held sideways. Game controllers are supported.
```

## Pictures

**Not taken yet:** they wait for the two new classes. Apple wants them sideways, as PNG or JPEG without transparency, 1 to 10 for each size and language:

| Device | Size |
| --- | --- |
| iPhone 6.9 inch | 2868 x 1320 |
| iPad 13 inch | 2752 x 2064 |

From the running app, not from a browser's frame, and without a price. Proposed, in this order; the captions are in `en.md` and `de.md`:

| | Shows | Floor |
| --- | --- | --- |
| 1 | The title with the painting | |
| 2 | "Who goes down?" with all classes | |
| 3 | A fight with the thumb controls in view | 1 |
| 4 | Three upgrade cards in a camp | 2 |
| 5 | A quest: a cage with its winch | 2 |
| 6 | Old Clapper | 3, full game |
| 7 | The Lantern King with his plates | 10, full game |
| 8 | The pause with map, gear and what has been learned | 1 |
