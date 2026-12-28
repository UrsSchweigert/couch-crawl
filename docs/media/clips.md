# Trailer and clips for posts (#142)

One trailer of 57 seconds and four clips of 12 to 18, each about one moment. Every one exists wide (1920 by 1080) and upright (1080 by 1920), with English and German words on the picture. The agent posts nothing: the owner looks, listens and posts. Paid advertising is a decision of its own.

## The films

| File | What happens | Music |
| --- | --- | --- |
| `trailer` | The logo fades in over the camp, out of focus; down the stairs together, a fight with everybody in their role, somebody is helped up, the lock for two, the bell, the King, the awards and the reward. The last 7 seconds show the logo and the address, large enough to type it | `finale-2`, cut on its beat |
| `clip-helped-up` | Anna is surrounded and falls, and calls. Jonas runs in and gets her up, the others keep the fiends busy | `boss-1` |
| `clip-lock-for-two` | Anna can read the two locks but has no key; Jonas and Sofia have the keys and see no marks. They sort it out in the chat and turn both at once | `dungeon-3` |
| `clip-under-the-bell` | Old Clapper hangs his bell over Marek. He calls, the others run to him and share the blow, and later the boss falls | `boss-1` |
| `clip-reward` | The King's shield breaks, he gives in, and the end screen shows the awards and what the team lead has promised | `surface-3` |

File names end in `-wide-en`, `-upright-de` and so on. The videos are not in the repository.

## Made by script

```
npm run dev -w @couch-crawl/game
npx tsx tools/media/trailer.ts <folder>
```

- **Everything is the running game.** Bots play whole runs from a seed (`?watch`), and the script names the seed, floor and tick of each scene. Two things are set before the first tick: in the lock scene Jonas and Sofia already have the keys that lie on the floors above, and in the King's hall every secret counts as found. Every scene also runs with `safe`: the last hero standing takes no damage, so that the party cannot be wiped out. When the simulation changes, look at every scene again.
- **What people say** goes through the game's own views: the calls over the heroes are those the keys R and G send, drawn by `signalView.ts`, and the chat is the real panel (`chatView.ts`), enlarged and laid over the picture. The lines in it are written for the film. Bots do not write or call by themselves.
- **Left out of the picture**: health, skills, map and the signs that name a key or the way. The camera stands still where the moment needs it.
- **Language.** What the game says in German is German in the German films (names of villagers, marks, story). Calls, class names, awards and the words around the chat are English in the game for everybody, so they are here.
- **Sound.** The game mixes its own sounds into a file, picture by picture. The music is laid under the cut film, so that it does not jump with the scenes.
- **Checked by the script**, which fails otherwise: length (45 to 60 s, 10 to 20 s), picture size, at most 60 MB for the trailer and 20 MB for a clip, loudness of -14 LUFS give or take 1, peaks at -1 dBTP or lower. `trailer.ts <folder> check` only measures. `sheet.jpg` shows eight frames of each film.
- **Names** are made up (`PLAYERS` in `tools/media/film.ts`). No real team without its written agreement.

## Before posting

- Listen: the agent cannot hear. Is the music right for each clip, are the sounds too much, does the end come too suddenly?
- The licences of the sounds and the music are still to be confirmed for commercial use (`ops/HUMAN_TODO.md`; the READMEs in `apps/game/public/assets/sfx/` and `music/`). A post that sells is commercial use.
- Every claim in the words and texts is one the website makes or the game does. When the website changes, look here too. No prices.

## Texts for the posts

The link goes to `https://wickwardens.com/` in English and `https://wickwardens.com/de/` in German.

### Trailer

**English**

> Your team, one dungeon, and a King who has taken every light in town.
>
> Wickwardens is an online team event for 4 to 10 colleagues, wherever they sit. Part escape room, part cooperative board game, part fantasy adventure. Nobody plays against anybody: the team gets through together, or not at all.
>
> 90 to 120 minutes, in the browser, nothing to install. No gamers needed.
>
> Try it for free: https://wickwardens.com/

**Deutsch**

> Ihr Team, ein Dungeon und ein König, der alle Lichter der Stadt mitgenommen hat.
>
> Wickwardens ist ein Online-Teamevent für 4 bis 10 Leute, wo immer sie sitzen. Teils Escape-Room, teils kooperatives Brettspiel, teils Fantasy-Abenteuer. Niemand spielt gegen einen anderen: Das Team schafft es gemeinsam oder gar nicht.
>
> 90 bis 120 Minuten, im Browser, nichts zu installieren. Spielerfahrung ist nicht nötig.
>
> Kostenlos testen: https://wickwardens.com/de/

### Somebody is helped up (`clip-helped-up`)

**English**

> Anna went ahead. That was brave, and it was one fiend too many.
>
> In Wickwardens a colleague who stands by you gets you back up, while the others keep the fiends busy. Somebody has to go over there, and somebody has to say so.
>
> An online team event for 4 to 10 colleagues: https://wickwardens.com/

**Deutsch**

> Anna ist vorausgelaufen. Das war mutig, und es war ein Biest zu viel.
>
> In Wickwardens hilft einem wieder auf, wer sich danebenstellt, während die anderen die Biester in Schach halten. Jemand muss also hingehen, und jemand muss es ansagen.
>
> Ein Online-Teamevent für 4 bis 10 Leute: https://wickwardens.com/de/

### A lock that takes two (`clip-lock-for-two`)

**English**

> One of you can read the lock. Two others have the keys, and cannot see which one fits.
>
> So people talk. That is the whole trick.
>
> Voice chat and text chat are built in, so you need no call beside the game: https://wickwardens.com/

**Deutsch**

> Eine kann das Schloss lesen. Zwei andere haben die Schlüssel und sehen nicht, welcher wohin gehört.
>
> Also wird geredet. Das ist der ganze Trick.
>
> Sprachchat und Textchat sind eingebaut, Sie brauchen also keinen Anruf neben dem Spiel: https://wickwardens.com/de/

### Under the bell (`clip-under-the-bell`)

**English**

> Old Clapper waits on floor 3. He is a walking bell, and now and then he picks one of you.
>
> The first instinct is to run away from whoever has the bell over them. The right answer is to run to them: shared, it hurts far less. The quickest way to find that out is to talk.
>
> An online team event for 4 to 10 colleagues, 90 to 120 minutes: https://wickwardens.com/

**Deutsch**

> Auf Ebene 3 wartet Old Clapper. Er ist eine wandelnde Glocke, und ab und zu sucht er sich jemanden aus.
>
> Der erste Reflex: weg von dem, über dem die Glocke hängt. Richtig ist das Gegenteil: alle hin. Geteilt tut sie viel weniger weh. Darauf kommt man am besten, indem man miteinander redet.
>
> Ein Online-Teamevent für 4 bis 10 Leute, 90 bis 120 Minuten: https://wickwardens.com/de/

### The reward (`clip-reward`)

**English**

> What would your team walk through nine floors and past one very cross King for?
>
> In Wickwardens the team lead writes the reward before the start. If the team beats the King, it is there on the screen, next to a friendly award for every player. An award, not a rank.
>
> Friday off at noon is only a suggestion: https://wickwardens.com/

**Deutsch**

> Wofür würde Ihr Team neun Ebenen tief hinabsteigen, vorbei an einem sehr verärgerten König?
>
> In Wickwardens schreibt die Teamleitung vor dem Start eine Belohnung. Besiegt das Team den König, steht sie auf dem Bildschirm, neben einer freundlichen Auszeichnung für alle. Eine Rangliste gibt es nicht.
>
> „Freitag ab 12 Uhr frei“ ist nur ein Vorschlag: https://wickwardens.com/de/
