# For the store pages

Nothing here is submitted by a workflow. No text names a price or says where to buy (D16).

Pictures: `icon-512.png` and `play-banner.png` (1024x500) for Google, `ios/` (1320x2868, 6.9 inch) and `android/` (1080x1920). All are drawn from the project's own art or taken from the real page with made-up names. Apple takes its icon from the app. `npx tsx tools/media/store.ts` takes the screenshots of both sizes again; do that when the lead's screens change, and `node apps/mobile/tools/pictures.mjs` when the logo or the website's `hero` does. Shown: sign-in, bookings while a session runs (before that the list also says what comes back on cancelling, and no picture shall mention payment; owner, 2026-12-27), the session's first screen, another time, the party.

## Texts

| Field | Text |
| --- | --- |
| Name | Wickwardens Lead |
| Subtitle (Apple, 30) | For the team lead |
| Short description (Google, 80) | Run your team's Wickwardens session from your phone: invite, start, pause, help. |
| Keywords (Apple, 100) | team,building,session,remote,control,co-op,colleagues,host,game,lead |
| Category | Apple: Business. Google: Business |
| Support address | the address for replies in the operator panel |
| Website, support URL | https://wickwardens.com |
| Privacy policy | https://wickwardens.com/#privacy |

Description, for both:

> Wickwardens is a co-op dungeon game that a team plays together in the browser, each on their own computer. This app is for the team lead who has a session: it is the remote control.
>
> - See your sessions and share the link with your team
> - Ask for another time, or cancel
> - During the session: see who is in, start, pause and end the run, choose the quests
> - Help out: let a bot take over for somebody, bring a player back to the party, mute or remove one
> - Give a small push when a boss is too hard
> - Look at the pictures of the session afterwards
>
> You sign in with the email address of your session; we mail you a code, and there is no password. Your team needs neither the app nor an account. This app does not contain the game itself.

What is new: `The first version.`

## Privacy answers

What the app sends goes to our own servers, for the app to work. No advertising, no tracking, no analytics, nothing sold or shared.

| | Apple (App Privacy) | Google (Data safety) |
| --- | --- | --- |
| Email address, the lead's and those of invited people | Contact Info, Email Address; linked; App Functionality | Personal info, Email address; collected; required |
| Names typed for invitations | Contact Info, Name; linked; App Functionality | Personal info, Name; collected; optional |
| The words of a special reward | User Content, Other; linked; App Functionality | App activity, Other user-generated content; collected; optional |
| Tracking | No | No data shared |
| Encrypted on the way | | Yes |
| Deletion | in the app, "Delete account" | in the app, "Delete account"; web address for it: the account page |

The lists follow `ios/App/App/PrivacyInfo.xcprivacy`. Google asks for a web address where an account can be deleted; that is https://wickwardens.com/admin/account.html, given in the form only and not in the app.

Other answers: no ads; not for children, target age 18 and over (it is for work); age rating questions about violence all "none", as the app shows no game scenes except still pictures of a session, which show cartoon fantasy fights: answer "infrequent or mild cartoon or fantasy violence". Encryption: only the system's https, which is exempt.

## Notes for the reviewers

> This app is a free companion to a service for companies: a team lead controls a session that the company has arranged. Nothing can be bought in the app, and it neither shows prices nor leads to a purchase.
>
> Sign-in is by a code sent by email. To review it, use the address and mailbox below: [to be filled in by the owner]. The account has a session that is open during the review.

The mailbox and a session that is open during the review do not exist yet.
