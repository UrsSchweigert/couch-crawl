# Mails about trouble: what they mean and what to do first

For the operator. The account service watches itself and the game server, and mails the operator's address when something is wrong: one mail when it begins, one when it is over. Until then it also stands at the top of the operator panel and of its overview for the phone. Each mail says what to do first; this page says the same, with a little more.

One that keeps coming back is mailed twice in a day at once (six times for the game server), and after that only once 6 hours have passed since the last mail about its beginning. Until then it is only in the panel, which says so.

Try it: operator panel, Settings, "When something breaks", "Send me a sample".

"Whoever looks after the program" is the agent today: start a session and paste the mail.

| Subject begins with | It comes from | When |
| --- | --- | --- |
| "Wickwardens, trouble:" | the account service | within 5 to 10 minutes |
| "Wickwardens, over:" | the account service | once it has been quiet for the time given below |
| "ALARM: "crawl-account-silent"" | Amazon (AWS Notifications) | about 8 to 10 minutes after the last sign of life of the account service |
| "OK: "crawl-account-silent"" | Amazon | a few minutes after it shows signs of life again |

## The game server does not answer

A booked session begins within 20 minutes (players can join 10 minutes before the start) or is running, and the server gives no answer at its public address. It is looked at every 5 minutes, and started again if it is off. If the session was confirmed, paid or moved only just now, the server has 9 minutes to start before you are told.

1. In the panel, look which session it is.
2. Wait for the next try, 5 minutes.
3. Still away: AWS console, EC2, Frankfurt, the machine `crawl-game`: stop it, wait until it is stopped, start it. About 3 minutes.
4. Tell the team lead, and offer another time if it takes longer.

Over: when it has answered for about 10 minutes, or no session needs it any more. A server that has gone to sleep because nobody came is woken without a mail.

## The game server restarted while people played

It went down with people connected and is up again. The party of a booked session goes on from the start of its floor, and the pages come back by themselves.

1. Ask the team lead whether everybody is back; a reload helps whoever is not.
2. If it comes again soon, the program needs a look: log group `/crawl/game`.

Over: after half an hour without another one.

## The account service fails repeatedly

Three calls within a quarter of an hour, or two rounds of its timer in a row.

1. Open the account page and the panel: do they work?
2. A release just before? Put the one before it live again (`infra/aws/README.md`, "Going back"). The deploy asks this service whether a session is running; if it cannot answer, tick `during_session`.
3. Else the program needs a look: log group `/crawl/account`.

Over: after half an hour without a failure.

## The store of the bookings is getting full

All accounts and bookings take more than 300 KB; at 390 KB nothing more fits in. Nothing is broken, and old kept mails are dropped first.

1. Have the program looked at this week.

Over: after an hour below 300 KB.

## The store of the bookings is full

Something could not be saved. Requests, sign-ins and changes may be lost.

1. Have the program looked at at once.
2. Until then write down by hand what team leads ask for, and look after each click in the panel whether it was kept.

Over: after an hour in which everything was saved.

## Mails are refused

Amazon's mail service did not take a mail, or did not answer: a sign-in code, a mail to a team lead or an invitation from a session's controls. A mail that was taken and bounces later is not seen here; for an answer from `info@` the panel says so under "Mails".

1. In the panel, column Mails: write yourself to a team lead whose mail did not go out.
2. One mail only: probably a wrong address. Many: AWS console, SES, Frankfurt, Account dashboard says whether sending is paused.

If the mail to you is refused too, you hear of it through "crawl-account-silent", and get this one later.

Over: after an hour without a refused mail.

## A message from Stripe could not be handled

Stripe sends it again, and the service also asks by itself, so usually nothing is lost. It can also come while `setup_stripe.py` runs, if the message is about an invoice of ours. What strangers send does not count.

1. In the panel, "Payments through Stripe", "Fetch again", and compare with Stripe's dashboard.
2. If it goes on: Stripe's dashboard, Developers, Webhooks says why. After a change of keys run `infra/aws/setup_stripe.py` again, with `--live` if real payments are on.

Over: after six hours without one.

## ALARM: crawl-account-silent

The independent check, by Amazon and not by us. The account service's timer has shown no sign of life for 8 minutes: the service is down, cannot read its table, or cannot mail you. Nobody wakes the game server for a booked session meanwhile.

1. Open the account page. If it does not work and a release went live just before, put the one before it live again.
2. A session soon? Start the game server yourself: AWS console, EC2, Frankfurt, `crawl-game`, start.
3. If the page works, look at SES (as under "Mails are refused").
4. Else the program needs a look: log group `/crawl/account`.

## A wrong write

Something is gone or wrong in the bookings: do not try to repair it in the panel. The table can be looked at as it was at any second of the last 35 days: `infra/aws/README.md`, "Backup of the account table".
