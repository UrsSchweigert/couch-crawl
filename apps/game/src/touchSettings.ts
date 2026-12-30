/**
 * How somebody wants the controls of a phone (docs/specs/solo-app.md, "Settings"): kept on the device
 * and heard at once by whoever follows them (thumbView.ts, the style sheet). The left hand is in
 * thumbView.ts, which had it first. Tested in Node.
 */
import { browser, read, write } from "./profile";

const STORE = "cc.touch";

const STEPS = {
  /** Of all that is under a finger during play. */
  size: ["usual", "large", "small"],
  place: ["in the corners", "further in", "higher up"],
  /** Whether the stick comes to where the thumb lands. */
  stick: ["where the thumb lands", "stays in its place"],
  /** Attacks and tapped skills find a fiend; else they go where the hero looks. */
  aim: ["on", "off"],
  vibration: ["on", "off"],
  text: ["usual", "larger"],
} as const;
export type TouchSetting = keyof typeof STEPS;
/** For each the step it is at, 0 being what everybody begins with. */
type Values = Record<TouchSetting, number>;
const NAMES = Object.keys(STEPS) as TouchSetting[];

/** What is kept, as far as it still means something. */
export function settingsIn(text: string | undefined): Values {
  let kept: unknown;
  try {
    kept = JSON.parse(text ?? "null");
  } catch {
    kept = null;
  }
  const of = (name: TouchSetting): number => {
    const step = (kept as Partial<Values> | null)?.[name];
    return typeof step === "number" && step in STEPS[name] ? step : 0;
  };
  return Object.fromEntries(NAMES.map((name) => [name, of(name)])) as Values;
}

export class TouchSettings {
  private values: Values;
  private readonly followers: (() => void)[] = [];

  constructor(private readonly storage: () => Storage = browser) {
    this.values = settingsIn(read(storage, STORE));
  }

  /** At its usual step. */
  usual(name: TouchSetting): boolean {
    return this.values[name] === 0;
  }

  /** In words, as the setting shows it. */
  words(name: TouchSetting): string {
    return STEPS[name][this.values[name]]!;
  }

  next(name: TouchSetting): void {
    this.values = { ...this.values, [name]: (this.values[name] + 1) % STEPS[name].length };
    write(this.storage, STORE, JSON.stringify(this.values));
    for (const follower of this.followers) follower();
  }

  /** Now and after every change. */
  follow(then: () => void): void {
    this.followers.push(then);
    then();
  }
}

export const touchSettings = new TouchSettings();

/** The style sheet goes by these (theme/playphone.css). */
export function dressPage(settings: TouchSettings, page: { dataset: DOMStringMap }): void {
  settings.follow(() => {
    for (const name of ["size", "place", "text"] as const)
      page.dataset[name] = settings.words(name).replaceAll(" ", "-");
  });
}
