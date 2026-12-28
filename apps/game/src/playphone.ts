/**
 * The start of the phone page (playphone.html, docs/specs/phone.md): a small screen to choose class,
 * healers and floor, and then the same solo game as /play/, laid out for fingers (touch.ts).
 */
import { HeroClass } from "@couch-crawl/protocol";
import { guardFreshPanels } from "./freshPanels";
import { LOOKS } from "./hudState";
import { couldNotStart, loading, watchTheStart } from "./loadingScreen";
import { OPENING } from "./loadingWords";
import {
  FLOORS,
  MOST_HEALERS,
  PHONE_CLASSES,
  addressWith,
  choiceIn,
  soloAddress,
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
/** The window has its new size this soon after the browser's bars are gone. */
const FULL_SCREEN_MS = 400;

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

/** Where the browser lets a page do it: iPhones do not, there only from the home screen. */
async function fillTheScreen(): Promise<void> {
  try {
    if (document.fullscreenElement) return;
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await (screen.orientation as { lock?: (way: string) => Promise<void> }).lock?.("landscape");
  } catch {
    // Then with the browser's bars, and whichever way the phone is held.
  }
  await new Promise((r) => setTimeout(r, FULL_SCREEN_MS));
}

function showStart(): void {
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
    const choice = choiceIn(chosen.href);
    window.history.replaceState(null, "", addressWith(window.location.href, choice));
    // How many rows the party's list has: what stands below it goes by that (playphone.css).
    document.documentElement.style.setProperty("--bots", String(choice.healers));
    form.hidden = true;
    loading.say(OPENING);
    watchTheStart();
    void fillTheScreen()
      .then(() => import("./main"))
      .catch(couldNotStart);
  };
}

document.querySelector("#intro button")!.textContent = "Skip";
// Before anything else can read it: a code in the address joins nothing here.
window.history.replaceState(null, "", soloAddress(window.location.href));
// Safari zooms with two fingers whatever the page says of its size.
document.addEventListener("gesturestart", (event) => event.preventDefault());
document.addEventListener("contextmenu", (event) => event.preventDefault());
guardFreshPanels();

if (document.querySelector<HTMLElement>("#unable")!.hidden) showStart();
