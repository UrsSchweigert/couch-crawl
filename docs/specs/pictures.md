# Pictures of a session

Issue #66. The best scenes of a booked session, from the players' own screens, for the team lead: to look at, to leave out, and as attachments of a thank-you mail. The limits come from the exception to D17 in `docs/decisions.md`; do not widen them without the owner.

## Which scenes

The game server looks at the world four times a second while a run is on (`services/game/src/scenes.ts`, pure and tested), once for every connected player, and counts only what lies well inside that player's view:

| What | Points |
|---|---|
| A boss who is awake; one who strikes or casts | 40; 50 |
| Each fiend, up to 12; each elite, up to 2; each one falling | 3; 8; 2 |
| Each hero; one who uses an ability | 4; 8 |
| A hero who is down; one being helped up | 4; 15 |
| Each bolt, shot and circle, up to 12 | 1 |

Nothing counts without a fiend, in a camp, in a boss's introduction, on the way to another floor, after the run, or for a player who is down or hidden.

- A scene below 30 points is none.
- At most ten pictures, and at most 2 of the same fight. A boss is one fight, however often the party tries. Other fights end with ten quiet seconds or a new floor.
- Once there are ten (or two of the fight), a new scene has to be 15% better than the weakest, which goes.
- At most one request every 20 seconds, and one a minute to the same player.

## Taking one

1. The server sends `picture` with a ticket to the player whose view scored best: 128 random bits, good for one try within 15 seconds. The score decides before the picture is there; it shows the scene a moment later.
2. The browser hides every text and everything that lies over the scene (map, calls, pointer) for one frame and copies that frame with `createImageBitmap`. Chat, party list and skill bar are page elements and not in the frame at all. A worker scales the copy to 1280 by 720 and packs it as a JPEG, so the game does not wait. A browser that cannot do that sends nothing.
3. It posts the JPEG with the ticket to the game server, which reads at most 400 KB, for at most 15 seconds, and only with a good ticket.
4. The server keeps from the file only what is needed to draw it (`cleanJpeg` in `packages/protocol`): no metadata, no comments, nothing after the end. Another type or another size is refused.
5. It hands the picture to the account service at once and keeps only its number and score.

What this cannot stop: a player who changes the program can send another picture of the right size when asked. That is why a person looks at every picture before it goes into a mail.

## Keeping them

- The account service writes each picture to a private S3 bucket of its own (`crawl-photos-couchcrawl`), as `<booking>/<number>.jpg`, and its number, time and score to the booking. The bucket deletes after 30 days by itself; the service stops showing them and deletes them then too.
- What has to go is written down before it is deleted, and stays written down until the bucket has confirmed it; the timer tries again every 5 minutes. A picture is written down as "to be deleted" before it is stored, too, so that one whose call ends halfway does not stay. "Off" and the deletion of an account delete everything under `<booking>/`, not only what the booking lists.
- The game server cannot read the bucket. Browsers get a picture through the service only, never by an address of its own.
- Without the bucket (a service that has not been set up for it) nothing is taken, and nothing is shown.
- A session without a booking has nobody to show pictures to: none are taken.

## The team lead's page

On the account page, on the screen of a booking with pictures: "Look at the pictures", each with "Save" and "Delete". A deleted one is gone for the operator too. Pictures of a session that is over stay until they are 30 days old.

## The switch

On by default, one switch per booking, on the account page (until the session is over; after that each picture can be deleted) and in the controls of the running session (Setup, Pictures). Off stops at once and deletes. A picture that was on its way at that moment is not kept, also if the switch goes on again at once.

A game server that cannot reach the account service takes no more pictures and tries again every 30 seconds, also after the end of the session, until the service has deleted them or says that there is no such booking. It remembers this only in its memory: if it stops or restarts before that, also because it was idle, this "off" is lost. The pictures already kept then stay, visible to the team lead and the operator, until one of them deletes them or the team lead switches them off on the account page, at the latest until they are 30 days old; and if the session is still running, it goes on with the switch as the account service knows it, which is on. The account page shows what the service knows.

## Who is told

- Players: in the form before they join, for 20 seconds in the game when they come in and at every change, and in the help (H).
- The team lead: on the account page and in the controls.

## The mail

In the operator panel, under a booking with pictures: the pictures with a tick each, and the mail to be edited. It thanks, says that the pictures are attached, asks for feedback with a link to the account page (`accounts-booking.md`, "As built: feedback and testimonials"), and says that nothing is quoted without a written yes. It goes to the address of the booking only, once, and only on "Send". It can be sent again only if a picture could not be read or the mail service has refused the mail. If the mail service does not answer, the mail may have gone out: the panel says that this is not known, and it is not sent again. Replies go to the reply address of the invoice settings; without one it cannot be sent, because it asks for a reply. The default words are in `templates.ts` and can be changed like every mail.
