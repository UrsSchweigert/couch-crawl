/** The settings of a phone as rows to tap: in the pause, and before a game in the app. */
import { language, LANGUAGES } from "./language";
import { switchLanguage } from "./languageChoice";
import { keptVolume, nextVolume, volumeWords } from "./music";
import { browser, read, write as store } from "./profile";
import { write } from "./onPage";
import {
  HAND_STORE,
  MARKS_STORE,
  MUSIC_STORE,
  MUTED_STORE,
  NUMBERS_STORE,
  SHARP_STORE,
} from "./stores";
import { touchSettings, type TouchSetting } from "./touchSettings";

export interface Row {
  name: string;
  /** "on", "off" or whatever it stands at; empty if it only does something. */
  state: () => string;
  toggle: () => void;
}

export const onOff = (on: boolean): string => (on ? "on" : "off");

const touch = (name: TouchSetting, words: string): Row => ({
  name: words,
  state: () => touchSettings.words(name),
  toggle: () => touchSettings.next(name),
});

/** `hand`: where the game runs, its controls change sides at once. */
export const controlRows = (
  hand: Row = kept("Left-handed", HAND_STORE, "left", "right"),
): Row[] => [
  hand,
  touch("size", "Size of the buttons"),
  touch("place", "Place of the buttons"),
  touch("stick", "Stick"),
  touch("aim", "Automatic aim"),
  touch("vibration", "Vibration"),
];

/** What a page keeps for the game that is not there yet. `usual`: on where nothing is kept. */
function kept(name: string, key: string, on: string, off: string, usual = false): Row {
  const now = (): boolean => (read(browser, key) ?? (usual ? on : off)) === on;
  return {
    name,
    state: () => onOff(now()),
    toggle: () => store(browser, key, now() ? off : on),
  };
}

export const MUSIC_NAME = "Music volume";

/** Before a game; in a game the sound itself holds it (sound.ts). */
const music = (): Row => {
  const now = (): number => keptVolume(read(browser, MUSIC_STORE));
  return {
    name: MUSIC_NAME,
    state: () => volumeWords(now()),
    toggle: () => store(browser, MUSIC_STORE, String(nextVolume(now()))),
  };
};

export const NUMBERS_NAME = "Your damage and healing in numbers";
export const LARGER_TEXT = touch("text", "Text");
export const STORY_LANGUAGE: Row = {
  name: "Story and quest text",
  state: () => LANGUAGES[language()],
  toggle: switchLanguage,
};

/** Before a game: what it will find as it starts. In a game it has rows of its own (main.ts). */
export const pictureRows = (): Row[] => [
  kept("Sound", MUTED_STORE, "0", "1", true),
  music(),
  LARGER_TEXT,
  kept("Attack warnings on the floor", MARKS_STORE, "1", "0", true),
  kept(NUMBERS_NAME, NUMBERS_STORE, "1", "0", true),
  kept("Sharp picture", SHARP_STORE, "1", "0", true),
  STORY_LANGUAGE,
];

/** The rows as buttons; `refresh` writes what they stand at. */
export function rowList(rows: readonly Row[]): { box: HTMLElement; refresh: () => void } {
  const box = document.createElement("div");
  box.className = "rows";
  const made = rows.map((row) => {
    const button = document.createElement("button");
    button.type = "button";
    const [name, state] = [document.createElement("span"), document.createElement("b")];
    name.textContent = row.name;
    button.append(name, state);
    button.onclick = () => {
      row.toggle();
      refresh();
    };
    return { row, button, state };
  });
  const refresh = (): void => {
    for (const { row, button, state } of made) {
      const now = row.state();
      write(state, now);
      const label = row.name + (now && `: ${now}`);
      if (button.ariaLabel !== label) button.ariaLabel = label;
    }
  };
  box.append(...made.map(({ button }) => button));
  refresh();
  return { box, refresh };
}
