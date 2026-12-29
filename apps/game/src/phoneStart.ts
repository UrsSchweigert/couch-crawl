/**
 * The start screen for fingers: class, healers and floor, and then the same solo game as /play/, laid
 * out for them (touch.ts). For the phone page (playphone.ts) and the app for gamers (apps/solo).
 */
import { HeroClass } from "@couch-crawl/protocol";
import { guardFreshPanels } from "./freshPanels";
import { pressAtOnce } from "./pressAtOnce";
import { LOOKS } from "./hudState";
import { couldNotStart, loading, watchTheStart } from "./loadingScreen";
import { OPENING } from "./loadingWords";
import { goOnWith } from "./savedRun";
import { offerSavedRun } from "./savedRunView";
import { SOLO_APP } from "./soloApp";
import {
  FLOORS,
  MOST_HEALERS,
  PHONE_CLASSES,
  addressWith,
  choiceIn,
  soloAddress,
  type PhoneChoice,
  type PhoneClass,
} from "./phoneChoice";

const CLASSES = {
  warrior: HeroClass.Warrior,
  cleric: HeroClass.Cleric,
  ranger: HeroClass.Ranger,
} as const satisfies Record<PhoneClass, number>;
const WORDS: Record<PhoneClass, string> = {
  warrior: "Tough, fights up close",
  cleric: "Heals from a distance",
  ranger: "Shoots from afar",
};
const form = document.querySelector<HTMLFormElement>("#phone-start")!;

function choices<T extends string | number>(
  name: string,
  values: readonly T[],
  chosen: T,
  show: (value: T) => (string | Node)[],
): void {
  form.querySelector(`.${name}`)!.replaceChildren(
    ...values.map((value) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      Object.assign(input, { type: "radio", name, value: String(value) });
      input.defaultChecked = value === chosen;
      label.append(input, ...show(value));
      return label;
    }),
  );
}

const upTo = (first: number, last: number): number[] =>
  Array.from({ length: last - first + 1 }, (_, i) => first + i);

/** `before`: what comes between the last tap and the game. */
function play(choice: PhoneChoice, before: () => Promise<void>): void {
  window.history.replaceState(null, "", addressWith(window.location.href, choice));
  loading.say(OPENING);
  watchTheStart();
  void before()
    .then(() => import("./main"))
    .catch(couldNotStart);
}

function showStart(before: () => Promise<void>): void {
  const { heroClass, healers, floor } = choiceIn(window.location.href);
  choices("class", PHONE_CLASSES, heroClass, (name) => {
    const [title, text] = [document.createElement("b"), document.createElement("span")];
    title.textContent = LOOKS[CLASSES[name]].name;
    text.textContent = WORDS[name];
    return [title, text];
  });
  choices("healers", upTo(0, MOST_HEALERS), healers, (n) => [String(n)]);
  choices("floor", upTo(1, FLOORS), floor, (n) => [String(n)]);
  loading.hide();
  form.hidden = false;
  form.onsubmit = (event) => {
    event.preventDefault();
    const chosen = new URL(window.location.href);
    for (const [name, value] of new FormData(form)) chosen.searchParams.set(name, String(value));
    form.hidden = true;
    play(choiceIn(chosen.href), before);
  };
}

/** `able`: false where the page says that it cannot run the game. */
export function startForFingers(before: () => Promise<void>, able: boolean): void {
  document.querySelector("#intro button")!.textContent = "Skip";
  // Before anything else can read it: a code in the address joins nothing here.
  window.history.replaceState(null, "", soloAddress(window.location.href));
  // Safari zooms with two fingers whatever the page says of its size.
  document.addEventListener("gesturestart", (event) => event.preventDefault());
  document.addEventListener("contextmenu", (event) => event.preventDefault());
  guardFreshPanels();
  pressAtOnce();

  if (!able) return;
  if (!SOLO_APP) return showStart(before);
  loading.hide();
  offerSavedRun(
    (run) => {
      goOnWith(run);
      play(run.choice, before);
    },
    () => showStart(before),
  );
}
