# Questions for the owner

The agent never waits on these. Each has a default that is used until the owner answers. To answer, open an issue with the label `answer` (or just write the answer in an issue; the agent reads the owner's issues at the start of every run).

## Open

| ID | Question | Default in use | Answer |
| --- | --- | --- | --- |
| Q7 | Which browsers and phones to support? | Current Chrome, Edge, Firefox, Safari on desktop; admin controls on iOS 17 and Android 10 or newer. What was really tried: `docs/specs/limits.md`, "Browsers" | |
| Q9 | How often should the agent run, and what monthly spend is acceptable for model usage? | Three scheduled runs a day, 90 minutes and 250 turns each at most | |
| Q19 | Is the fal.ai cap of 20 EUR per month still right, now that images, sound, music and speech come from it? (PixelLab is answered: start with the smallest subscription) | Unchanged; content is generated in monthly batches | Partly: PixelLab smallest subscription |
| Q21 | How long is a kick-off with a host? | 20 minutes (`KICKOFF_MINUTES`) | |
| Q22 | A host who joins by link takes a seat of the team. Should a hosted session have one seat more? A full team has no room for an 11th hero | No extra seat: the size's seats include the host if they play along | |
| Q23 | A host can be booked 15 minutes ahead, like any session, wherever you marked hosting times. Do you need more notice, and a mail when somebody books you? | Same 15 minutes, no mail to you; the operator panel shows it | |
| Q24 | May a team lead add or drop the host, or change the size, on an existing booking? | No: cancel (until 24 hours before the start a paid session can come back as credits of its size and host) and request anew | |
| Q25 | pricing.md says an upgrade costs the difference. Since the request flow (D19) there is no upgrade in the app. Do you want it back before real payments? | No: settle a difference by hand (grant or take back credits) | |
| Q26 | A request can be made up to 15 minutes ahead and lapses at its start. Do you want more notice for confirming and payment? | Same 15 minutes; a late request just lapses | |
| Q20 | Does the smallest PixelLab subscription include API access, or is the API billed separately? Not verified | Assume it does; if not, stop and open a `needs-human` issue | |
| Q15 | Details of the offer: how often is the trial free, how long is a paid session valid, what happens when a session fails on our side? | Paid session valid 4 hours from its start; a failed session returns the credit | Partly, 2026-12-24: more than one free trial per person (#86) |
| Q27 | When is a stay crash-free (#127)? The unit, a person in a session, is answered | No uncaught error stopped the game, the picture was not lost for good, the server did not restart while they were connected (a release counts too), and they were not out for more than 60 seconds because of us. A server that stood still is counted but fails no stay | |
| Q28 | A page keeps a failure in its tab until it can say it. Does the law on terminal equipment (§ 25 TDDDG) allow that without asking? Not verified; for whoever checks the privacy texts | Yes: nothing but the failure itself, gone with the tab | |
| Q29 | When has a session failed through our fault, so that everything comes back by itself (#129)? | The issue's proposal: the game server away for 30 minutes of the booked time in all, and the team did not win. Built stricter where money is concerned: only what our own watch has seen counts, a page with the link must have asked for the session in that time, play must not have stopped before, and the lead must not have ended it; everything else goes to the operator as "Look at this" (`docs/specs/accounts-booking.md`). The mail's words are the agent's proposal | 2026-12-27: as built, also when a team lost the first 45 minutes and then played for hours |
| Q16 | Is the price of 150 EUR including or excluding VAT? Companies usually compare net prices | No VAT is charged | Answered 2026-12-24: small business under § 19 UStG, no VAT |
| Q17 | Players keep no progress between sessions; the team lead's account keeps a team record instead. Is that right? | Yes | |
| Q18 | Which AWS region runs the servers? It decides the delay for each player | One region in central Europe | |

## Closed on 2026-12-21

| ID | Question | Answer |
| --- | --- | --- |
| Q3 | Built-in voice chat? | Voice chat is built in; no video (D9) |
| Q4 | Remote play? | The game is online (D4) |
| Q5 | Browser or Android controllers? | No controllers; admin controls as web page and as app for iPhone and Android (D2) |
| Q6 | App Clip? | Dropped with the controllers |
| Q8 | In-App Purchase only, or also web payment? | Web payment only, by card or invoice (D16, changed by the owner on 2026-12-24) |
| Q10 | Can a session be hosted without the admin app? | Yes, the browser also works (D2) |
| Q11 | Accounts? | Team lead only (D17) |
| Q12 | Cosmetic packs and other products? | Nothing else is sold (D15) |
| Q13 | Where does the simulation run? | On a server on AWS (D8) |
| Q14 | Price and model? | 99, 149 or 199 EUR per session by group size, no VAT (2026-12-24, #91); trial of 1 hour for 2 people is free (D15) |

Closed on 2026-12-24: Q1 (final name). The game is called Wickwardens wherever people outside the project see it; internal names stay (#88).

Closed on 2026-12-22: Q2 (pixel art tile size and palette) no longer applies, the look is not pixel art (D6).

- 2026-12-22, floor secrets (#43): the first factors (bosses 4x, King 10x) made runs too long. **Answered by the owner on 2026-12-23:** half the extra toughness, see the entry of that day below.

- 2026-12-22, invitation mails (#52): AWS expects senders to write only to people who asked for it and to handle bounces, usually with its suppression list. That list keeps addresses, which D17 rules out. Default: no list, small limits, and the request to AWS says so openly. If AWS declines, the owner decides whether bounced addresses may be kept.
- 2026-12-23: deleting an account. **Answered by the owner:** keep a keyed hash of the address saying only "trial used", named in the privacy text. **Changed by the owner on 2026-12-24:** more than one free trial per person, so nothing is kept (#86).

- 2026-12-23, invoices: without § 19 every buyer is charged 19% German VAT. A business in another EU country would normally get a reverse-charge invoice without VAT; that case is not built. It matters only once the small business exemption is given up.
- 2026-12-23, invoices: a team lead cannot change the billing address after the request; the operator corrects it in the preview before issuing, or cancels the invoice and issues a new one.
- 2026-12-23, run length (#43, `docs/playtests/m1-balance.md`): with half the extra toughness (bosses 2.5x, King 5.5x with none found) six bots need 107 minutes with no secret found (126 before), 87 with all counted as found and 94 when they fetch all nine; the goal is 60 to 90, and people are slower. Is that short enough? Default: leave it until people have played. If it is too long, the levers are the base healths of the bosses, or a smaller share for each missing secret. **Answered 2026-12-24:** a run takes 90 to 120 minutes, the story quests included.

## Answered by the owner on 2026-12-26 (plan for Alpha, Beta and Launch)

1. The content is complete for 1.0 as it is (`docs/01-game-brief.md`, "Scope for version 1.0").
2. The M4 gate's payment "by invoice" is a bank transfer on a Stripe invoice, so #90 adds transfers first. **Changed by the owner on 2026-12-28** ("yes, change the wording to by card"): the gate asks for a payment by card only, and no transfers are added.
3. "99% crash-free sessions" is counted by person and session, over at least 100 (#127).
4. People: one evening with 8 to 10 testers (#126), not the pilot teams (#136). The M4 gate's 100 stays need sessions that the owner cannot promise yet.
5. Gate of Launch: see `ops/BACKLOG.md`, M5 (#137).
