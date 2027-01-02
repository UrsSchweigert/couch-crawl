# Keys of one's own, and taking part with less

Colleagues with another keyboard, one hand or weak sight should be able to take part in a team event (#134).

## Keys

- **Where:** help panel (H), "Change the keys". A click on a key, or Enter on it, asks for the next one; Esc leaves it as it is.
- **What:** every action of `ACTIONS` in `apps/game/src/keymap.ts`, 23 in a session and 22 in local play. A chosen key takes the place of all the action had before, so W and the up arrow both go when another key is chosen for walking up.
- **Refused, with the reason:** a key that does something else here already; Ctrl, Alt, Cmd, Esc, Tab, Caps Lock and the F keys, which belong to the browser or the computer. What is only there in the other kind of play (the microphone in a session, bots alone) cannot be changed here, so it gives its key up, and the line under the row says so.
- **Kept** in the browser as `cc.keys`. "Bring the default keys back" undoes all of it.
- **Not changed:** the numbers on the cards of a camp, since they are written on the cards; Esc; Ctrl or Cmd with a click.
- **Named:** a text says `{use}` and `keymap.ts` puts the key in, by what is printed on it. Chrome and Edge tell the page the layout (Z Q S D on a French keyboard); elsewhere a key is called by its place on an English keyboard until it is pressed. When Q turns up where A was, the other one is taken to be A, so that no two are called the same.
- The printed how-to guide for players (`tools/guides/player.html`) shows the defaults.

## Mouse alone, keyboard alone

- **Mouse alone:** the skills, the potion and the dodge below the game can be clicked. A skill then finds its own aim. The right button does not change with what was used last: it has the first skill until the player gives it another (#170). Auto-attack, on unless switched off in the help panel, saves holding the button. Each button can be given a skill of its own (help panel, "Left mouse button on a fiend" and "Right mouse button"): with the left one the click on a fiend uses the skill first and then attacks. Typing a name or a message needs keys.
- **Keyboard alone:** Tab goes to every button, with a gold line around it, and Enter or Space presses it; Esc goes back to the game, from a button or a field, and shuts the help. A button that was clicked gives the keys back at once (`apps/game/src/focus.ts`), and so does a key once it is chosen. In a camp the number keys work the cards; "For whom?" at the merchant's then has the focus. Aiming freely and choosing whom to heal need the mouse: with the keys, attacks and skills go to the nearest fiend ahead, or straight ahead if there is none, and a Cleric heals whom the game chooses.
- **Tried** with `tools/playtest/hands.ts`, which plays the real page with key presses or mouse clicks only; results below.

| 2026-12-27, seed 7, Warrior, Chromium, local play | Companions | From the yard to the end of the first boss | Used |
| --- | --- | --- | --- |
| Keyboard alone | three bots, added with B | 31 minutes, beaten | ways, Space, 1, 2, Shift, E; 1 and 0 in the camps |
| Mouse alone | three healing bots | 36 minutes, beaten | held to walk, clicks on fiends, doors and stairs, two skills and the dodge below the game, cards and "done" in the camps |

One run each. A brain that knows the map decided what to do, and only the hands were those of a player: this shows that every step can be done, not that it is comfortable or quick enough for a person. Neither run needed the potion, the third skill or the merchant's "For whom?"; a browser test clicks the dodge only. A first run with the mouse stood still at a door, because its script held the button on after clicking the door; people press again, and now the script does.

## Less motion

With "reduce motion" of the system the screen does not shake, the fires' light, shrines, plates, bowls, fireflies and halos do not pulse or flicker, the intro stands still and is scrolled by hand, a boss is introduced by a still picture, and where a Battlemage's moonlight falls only the circle on the floor is lit. Nobody sees that light, which covers much of the view, at full brightness or from one frame to the next: it swells and is violet, not white. What moves on: figures, the small flames, the tell of a fiend before it strikes, arrows to the next step, and the short flashes of hits. Not tested for people with photosensitive epilepsy.

## Pages

`e2e/access.ts` checks with axe-core (WCAG 2.2, A and AA, as far as a program can) and walks with Tab: the join form, the game page and its help, the website, the controls, and every screen the account, operator and connection test specs come by.

Found and repaired: the sixteen colours of the hero panel were 22 px high and the operator's link to the PDF preview 17 px (24 are asked for). Named and left: in a small window the colours stay smaller than that, since the panel lies over the game there. No page lacked a label, contrast or a visible focus.

**Other browsers** (workflow "Browsers", 2026-12-27). In WebKit the fields for a day or a time had no gold line, since there a part of the field has the focus; `theme.css` now draws it for them too, still to be confirmed by the next run. After the last control the test builds of Firefox and WebKit do not come in at the top again with the next Tab, so the walk is put there. **Safari on a Mac is not covered by this:** WebKit for Linux goes to every control, while Safari as it is delivered goes with Tab to text fields and menus only. Buttons, links and the choice of a class take Option+Tab, or the setting "Press Tab to highlight each item on a webpage". The game leaves keys pressed with Option alone. Nobody has tried the game with the keyboard alone in Safari or Firefox.

What a program cannot judge: whether the words make sense when they are read out, the order of things, and the game itself, which is a picture.

## Not possible

- Playing without seeing the screen: the game is a picture, and a screen reader learns only the texts around it.
- Playing with a gamepad, by voice or with a single switch, as far as that does not act as mouse or keyboard.
- A slower game, or larger words inside the picture; the zoom of the browser enlarges the panels only.
- Captions for the voice chat. The text chat does the same job.
