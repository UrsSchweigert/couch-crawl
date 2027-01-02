/** "How to play" on a phone: in the pause (pauseView.ts), and before a game in the app (titleView.ts). */
import type { HeroClassValue } from "@couch-crawl/protocol";
import { classGuide } from "./classGuide";
import { iconImage } from "./effectsIcons";
import { LOOKS } from "./hudState";
import { prologueParts } from "./prologueView";
import { SOLO_APP } from "./soloApp";
import { welcomeParts } from "./welcomeView";

/** What the choice before a run means (`startDifficulty`); only the app has it. */
const DIFFICULTY = [
  "Normal or Hard",
  "chosen before a run, for all of it. On Normal a potion drinks itself when your health is low. On Hard none does, and fiends hit a third harder",
] as const;

const TOUCHES: readonly (readonly [string, string])[] = [
  ["Your thumb anywhere on the side of the stick", "walk: the stick stands where the thumb lands"],
  [
    "The large button",
    "attack; hold it to go on. It takes the nearest fiend where the stick points",
  ],
  ["A window, tapped", "a skill that aims by itself"],
  ["A window, held", "slide to aim and let go; back onto the window, and nothing happens"],
  ["The round window with the bright rim", "your ultimate: strong, but it takes long to come back"],
  [
    "The boot",
    "dodge the way the stick points; it costs 20 of your coloured bar, with less it is only a hop",
  ],
  ["The flask", "drink a potion; its number says how many you have, and every camp fills them up"],
  ...(SOLO_APP ? [DIFFICULTY] : []),
  [
    "The button with words",
    "stairs, shrines and doors, when you stand at one; a tap on them works too",
  ],
  [
    "Mend (Cleric)",
    "tap: whoever is hurt most; hold: slide to a healer's face. Or tap their face at the upper left",
  ],
  ["The map", "tap it to see it in large; the game waits meanwhile"],
  ["Stand beside a fallen friend", "help them up; your healers do it for you"],
  ["Stand beside a friend with burrs or no light", "take it off them"],
  ["A golden bell over somebody", "get under it with them, all together"],
  [
    "A game controller",
    "left stick or cross: walk. A: attack. B: dodge. X, Y, R1, L2: skills. Right stick pressed: ultimate. L1: potion. R2: stairs and doors. Menu: pause",
  ],
];

export const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** What the class can do, in words for people who do not play games. */
function abilities(heroClass: HeroClassValue): HTMLElement {
  const list = document.createElement("dl");
  list.className = "abilities";
  for (const { icon, name, text } of classGuide(heroClass)) {
    const [term, what] = [document.createElement("dt"), document.createElement("dd")];
    if (icon) term.append(iconImage(icon));
    term.append(capital(name));
    what.textContent = text;
    list.append(term, what);
  }
  return list;
}

/** `heroClass`: whoever plays now, whose abilities come first. */
export function howToPlay(heroClass?: HeroClassValue): HTMLElement[] {
  const heading = (text: string): HTMLElement => {
    const made = document.createElement("h3");
    made.textContent = text;
    return made;
  };
  const touches = document.createElement("dl");
  for (const [what, does] of TOUCHES) {
    const [term, text] = [document.createElement("dt"), document.createElement("dd")];
    term.textContent = what;
    text.textContent = does;
    touches.append(term, text);
  }
  const goal = welcomeParts("h3");
  if (heroClass === undefined)
    return [...goal, heading("Your fingers"), touches, ...prologueParts("h3")];
  return [
    ...goal,
    heading(`What a ${LOOKS[heroClass].name} can do`),
    abilities(heroClass),
    heading("Your fingers"),
    touches,
    ...prologueParts("h3"),
  ];
}
