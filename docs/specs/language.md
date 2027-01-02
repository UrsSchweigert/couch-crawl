# English or German for each player (#131)

Scope by the owner, 2026-12-27: elite and boss names stay English, the interface stays English for both languages; the story, the quests, the villagers and the secrets switch (part 1, built). Upgrade cards, shrines and the merchant with the gear switch as well (part 2, built).

## What switches

| German | English for everybody |
| --- | --- |
| The intro and the pages after it, with their buttons (but not the names of what is on the screen); captions and camp lines of the story, how it ends, what bosses say as they wake and fall | Buttons, menus, help, the guided first minute and its tips, the class guide |
| The quests: lines under the goal, news, lines by a thing, names over things and of key marks, the box after a step | The place and the goal, the panel of a boss fight, signs at stairs |
| Names and lines of the villagers | Messages, errors, the end screen apart from its story, chat, everything the team lead sees |
| Secrets: hints, news, the count, what is still missing before the last hall | Names of places, classes, elites and bosses; the films that introduce a boss |
| All of the camp: upgrade cards ("Gaben"), the merchant's cards, prices, votes and receipt, and as the only place also its buttons, with their keys (owner, 2026-12-27) | All other buttons |
| Shrines: the line beside one and the one while its boon runs | The names of the skills, also inside German cards ("Taunt hält 1 s länger") |
| Gear: its card, and the names and grades in the corner | |
| The key hints at a villager, and the sign at the last stairs, which is half about secrets | All other signs at stairs |

- German says "du" to one and "ihr" to the group, and keeps the English names without their article: "der Lantern King", "auf Ebene 3". Alone, "the King" is "der König". Names of villagers stay, what they are is translated: "Bram, der Wirt".
- One line in the panel of a boss is German: the one about missing secrets while it still sleeps, as it is a secret hint. The name above it stays as it is ("Old Clapper x1.75"); all other German lines have a decimal comma ("x2,5").
- Shrines: Hase, Laterne, Glut, Schildkröte, Kniff. Gear: Waffe, Rüstung, Talisman; einfach, fein, selten, episch, legendär.
- The names of wares carry soft hyphens ("Karren-suppe"), as five cards beside each other leave room for about ten letters.

## The choice

- First by the browser (`navigator.language`): any German is German, everything else English.
- "Story and quest text" on the join screen, beside the name, and among the options of the help (H); the only place in local play. A choice is kept in the browser (`cc.language`); what only follows the browser is not.
- It takes effect at once and without a reload: most texts are looked up anew for each frame. What waits or is being read follows too: news, boxes, gear and receipts keep a function that finds the words, not the words.
- The server knows nothing of it: no message, no field, nothing in `packages/sim`. No sentence of these comes from there, only numbers and kinds. Two players of one session can differ, and see the same marks as pictures.

## Code (`apps/game/src`)

| What | File |
| --- | --- |
| The language of now, `inLanguage(en, de)`, `fill(text, values)` | `language.ts` (no DOM) |
| Browser, storage, the switches, `lang` in the page for screen readers | `languageChoice.ts` |
| English words | `storyText.ts`, `prologueText.ts`, `briefingText.ts`, `welcomeText.ts`, `questWords.ts`, `villageText.ts`, `secretText.ts`, `boonCards.ts`, `shopText.ts`, `gearText.ts`, `shrineText.ts`, `stairs.ts` |
| German words | `german/story.ts`, `german/prologue.ts`, `german/briefing.ts`, `german/welcome.ts`, `german/quests.ts`, `german/village.ts`, `german/secrets.ts`, `german/boons.ts`, `german/shop.ts` (with the gear), `german/shrines.ts`, `german/stairs.ts` |

A text is a whole sentence with braces for what the game puts in, never glued from parts. `Words<T>` makes a missing key or line a type error; `test/language.test.ts` fails on empty texts, texts left in English, braces that differ, texts too long for their box, and numbers on cards, wares, shrines and gear that are not those of the simulation, in both languages. `e2e/language.spec.ts` has a German and an English player in one session.

For more: an English table and a German one of the type `Words<typeof ...>`, and both into the lists at the top of the test.
