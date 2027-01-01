/**
 * The first screen of the app for gamers (docs/specs/solo-app.md, "Start"): go on with the saved run,
 * begin a new one, and what can be read or set before a game. Each of the latter fills the screen
 * (`#leaf`) and leads back.
 */
import { appPrivacy, FLASHES } from "./appPrivacy";
import { ATTACK_PICTURES } from "./controlIcons";
import { pictureOf } from "./effectsIcons";
import { fullGameRows } from "./fullGame";
import { howToPlay } from "./howToPlay";
import { LOOKS } from "./hudState";
import { language } from "./language";
import { licences } from "./licences";
import { placeName } from "./placeText";
import { savedRun, type SavedRun } from "./savedRun";
import { controlRows, pictureRows, rowList } from "./settingRows";

export interface FromTitle {
  goOn: (run: SavedRun) => void;
  /** A new run is wanted. */
  fresh: () => void;
}

function button(words: string, act: () => void, className = ""): HTMLButtonElement {
  const made = document.createElement("button");
  made.type = "button";
  made.className = className;
  made.textContent = words;
  made.onclick = act;
  return made;
}
function text(tag: string, words: string, className = ""): HTMLElement {
  const made = document.createElement(tag);
  made.textContent = words;
  made.className = className;
  return made;
}

/** One screen of its own over the title; `back` leads where it was opened from. */
function leaf(title: string, inside: readonly Node[], back: () => void): void {
  const panel = document.querySelector<HTMLElement>("#leaf")!;
  const head = panel.querySelector("h1")!;
  head.textContent = panel.ariaLabel = title;
  const body = panel.querySelector<HTMLElement>(".body")!;
  body.replaceChildren(...inside);
  // A keyboard scrolls only what it can reach.
  body.tabIndex = 0;
  panel.querySelector<HTMLButtonElement>(".leads-back")!.onclick = () => {
    panel.hidden = true;
    back();
  };
  // Hidden and shown again it is a panel that has only just opened (freshPanels.ts).
  panel.hidden = true;
  panel.hidden = false;
  // Not before: what is hidden does not scroll, and comes back where the last screen was left.
  body.scrollTop = 0;
  // The button that led here is gone, and whoever hears the screen would be told nothing of this one.
  head.tabIndex = -1;
  head.focus({ preventScroll: true });
}

function showLicences(back: () => void): void {
  leaf(
    "Licences",
    licences.map(({ name, about, file }) => {
      if (!file) {
        const plain = document.createElement("div");
        plain.append(text("b", name), text("p", about));
        return plain;
      }
      const [box, head, words] = [
        document.createElement("details"),
        document.createElement("summary"),
        text("pre", "One moment."),
      ];
      head.append(text("b", name), text("span", about));
      box.append(head, words);
      // Read from the app's own files, once somebody wants to.
      box.addEventListener(
        "toggle",
        () =>
          void fetch(file)
            .then((answer) => answer.text())
            .catch(() => "This text could not be opened.")
            .then((licence) => (words.textContent = licence)),
        { once: true },
      );
      return box;
    }),
    back,
  );
}

/** Apple wants both within the app: what becomes of the data, and how to reach us. */
function showPrivacy(back: () => void): void {
  const { says, controller, links } = appPrivacy();
  const box = document.createElement("div");
  box.lang = language();
  const ways = document.createElement("p");
  ways.className = "links";
  ways.append(
    ...links.map(({ words, to }) => {
      const link = document.createElement("a");
      link.textContent = words;
      link.href = to;
      // Out of the app: Capacitor hands it to the system, which opens the browser or the mail app. Not
      // as a new window: that takes a finger, and a press on the controller (gamepad.ts) is none.
      return link;
    }),
  );
  box.append(...says.map((words) => text("p", words)), text("p", controller), ways);
  leaf("Privacy and contact", [box], back);
}

function showSettings(back: () => void): void {
  const again = (): void => showSettings(back);
  const more = document.createElement("div");
  more.className = "more";
  more.append(
    button("Privacy and contact", () => showPrivacy(again)),
    button("Licences", () => showLicences(again)),
  );
  leaf(
    "Settings",
    [
      text("h2", "Controls"),
      rowList(controlRows()).box,
      text("h2", "Sound and picture"),
      rowList(pictureRows()).box,
      ...fullGameRows(again),
      more,
    ],
    back,
  );
}

export function showTitle(on: FromTitle): void {
  const panel = document.querySelector<HTMLElement>("#title")!;
  const [words, ways] = [panel.querySelector("p")!, panel.querySelector("nav")!];
  const run = savedRun();
  const back = (): void => showTitle(on);
  const leave = (then: () => void) => (): void => {
    panel.hidden = true;
    then();
  };
  const fresh = leave(on.fresh);
  const say = (what: string): void => {
    words.textContent = what;
    words.hidden = what === "";
  };
  const reading = [
    button(
      "Settings",
      leave(() => showSettings(back)),
      "half",
    ),
    button(
      "How to play",
      leave(() => leaf("How to play", [text("p", FLASHES, "flashes"), ...howToPlay()], back)),
      "half",
    ),
  ];
  const offer = (): void => {
    // The class is a new turn of the panel: a second tap at once does not answer (freshPanels.ts).
    panel.classList.remove("asking");
    if (run === "none" || run === "unreadable") {
      say(
        run === "none"
          ? ""
          : "Your saved run cannot go on. It is damaged, or it comes from another version of the game.",
      );
      ways.replaceChildren(button("New run", fresh, "main"), ...reading);
      return;
    }
    const { heroClass } = run.world.heroes[0]!;
    const goOn = button(
      "",
      leave(() => on.goOn(run)),
      "main",
    );
    goOn.append(
      pictureOf(ATTACK_PICTURES[heroClass]),
      text("b", "Continue"),
      text("span", `${LOOKS[heroClass].name}, ${placeName(run.world.room.level ?? 1)}`),
    );
    say("");
    ways.replaceChildren(goOn, button("New run", ask), ...reading);
  };
  const ask = (): void => {
    panel.classList.add("asking");
    say("A new run replaces the saved one, which is then gone for good.");
    ways.replaceChildren(button("Keep it", offer, "main"), button("Replace it", fresh));
  };
  offer();
  panel.hidden = false;
}
