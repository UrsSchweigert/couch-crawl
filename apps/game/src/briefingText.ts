/**
 * The two pages after the story, in a session of a team (docs/specs/onboarding.md, "The two pages
 * after the intro"): what is on the screen, and how the classes work together. The words, and when
 * they are there. No DOM, so it is tested.
 */
import { BRIEFING_DE } from "./german/briefing";
import { inLanguage } from "./language";

export const BRIEFING = {
  screen: {
    title: "Your screen",
    /** The picture, for who cannot see it. The list beside it says the same. */
    picture: "The game in the middle, your team above it, buttons and chat on the right",
    list: "List at the top",
    map: "Map",
    parts: {
      party: "Your team: everybody's health and calls.",
      map: "The coloured dots are your team.",
      chat: "Write to the others. Esc takes you back to the game.",
      mic: "Talk to the others. Press again to go quiet.",
      here: "Everybody sees on their map where you are. Press again to stop.",
      rescue: "Calls the Clerics, or everybody if there is no Cleric. Press again to stop.",
      help: "All controls, and these two pages again.",
    },
  },
  classes: {
    title: "Nobody does this alone",
    roles: [
      {
        as: "the tank",
        does: "Goes in first and shouts, so the fiends come for you and not for your friends.",
      },
      {
        as: "the healer",
        does: "Stays behind the Warrior and keeps everybody on their feet.",
      },
      {
        as: "from far off",
        does: "Shoots from behind, slows fiends with a net and can scout unseen.",
      },
      {
        as: "against groups",
        does: "Strikes whole groups and marks a boss so everybody hurts it more. Is fragile: stay back.",
      },
      {
        as: "close in",
        does: "Hits harder while a fiend is busy with somebody else.",
      },
    ],
    below: [
      "Let the Warrior go first, then strike.",
      'Hurt? Stay near the Cleric and call "Rescue needed".',
      "A friend is down? Stand by them until they get up. Two of you are quicker.",
    ],
  },
  skip: "Skip",
  back: "Back",
  on: "Go on",
} as const;
export const briefingWords = inLanguage(BRIEFING, BRIEFING_DE);

/** In the order of `roles`; the names are the same in every language. */
export const ROLES = ["Warrior", "Cleric", "Ranger", "Battlemage", "Rogue"] as const;

export type Part = keyof (typeof BRIEFING)["screen"]["parts"];
/** What stands on the buttons, in every language; in braces the keys (keymap.ts). */
export const BUTTONS: Partial<Record<Part, string>> = {
  chat: "Chat ({write})",
  mic: "Microphone ({voice})",
  here: "To me ({here})",
  rescue: "Rescue needed ({rescue})",
  help: "Help ({help})",
};

/** Made by tools/guides/screen.ts, which prints the places too. */
export const PICTURE = { file: "screen.webp", width: 1088, height: 568 };
/** Where the parts are in it, in the order of the list: left, top, width and height in percent. */
export const PLACES: Record<Part, readonly [number, number, number, number]> = {
  party: [0.7, 1.1, 98.6, 5.6],
  map: [51.6, 12.4, 20.8, 19.9],
  chat: [73.5, 22.9, 25.7, 62.6],
  mic: [78.8, 7.9, 12, 5.8],
  here: [73.5, 15.3, 12.5, 6.3],
  rescue: [86.8, 15.3, 12.5, 6.3],
  help: [91.6, 7.9, 7.7, 5.8],
};
export const PARTS = Object.keys(PLACES) as Part[];

export const PAGES = ["screen", "classes"] as const;
export type BriefingPage = (typeof PAGES)[number];

export interface BriefingState {
  /** The same on all floors of a run, another one for every run. */
  run: number;
  level: number;
  /** The run has not been started: the start brings a new one, but it is the same evening. */
  lobby: boolean;
  /** They come by themselves now: the story has been there in this run, and is over. */
  due: boolean;
  /** They cannot be read now. */
  covered: boolean;
  /** The player writes, or chooses a class under them, so they wait with coming. */
  busy: boolean;
}

/** Kept once the player has closed them: in this tab they do not come by themselves any more. */
const CLOSED = "closed";

/** After the story, until the player has closed them once; from the help on any floor. */
export class Briefing {
  private run: number | undefined;
  private level: number | undefined;
  /** This run was seen before its start. */
  private waited = false;
  private now: { page: number; seen: boolean } | undefined;
  /** They were there in the last frame. */
  private visible = false;

  /**
   * `kept`: what `keep` was last given in this tab: that they were closed, or the run in which the
   * party went down while they were there. Else a reload brings them again.
   */
  constructor(
    private kept = "",
    private readonly keep: (kept: string) => void = () => {},
  ) {}

  /** Once per drawn frame, after the story's; no state: the floor is not known, or there are none here. */
  frame(state: BriefingState | undefined): BriefingPage | undefined {
    this.visible = false;
    if (!state) return undefined;
    const { run, level, lobby, due, covered, busy } = state;
    if (run !== this.run) {
      if (!this.waited) this.now = undefined;
      this.waited = false;
      this.run = run;
    }
    if (lobby) this.waited = true;
    // Whoever goes down has gone on without them, but may not have read them: the next run has them.
    if (level !== this.level && this.now) {
      if (!this.done) this.remember(String(run));
      this.now = undefined;
    }
    this.level = level;
    if (due && !this.done) this.now ??= { page: 0, seen: false };
    if (!this.now || covered || (busy && !this.now.seen)) return undefined;
    this.now.seen = this.visible = true;
    return PAGES[this.now.page];
  }

  /** They are there, or wait behind something that covers them. */
  get open(): boolean {
    return this.now !== undefined;
  }

  /** From the help. */
  again(page: BriefingPage): void {
    this.now = { page: PAGES.indexOf(page), seen: true };
  }

  /** The button, or the key that closes what is open; false if they were not there to be seen. */
  next(): boolean {
    if (!this.now || !this.visible) return false;
    if (this.now.page < PAGES.length - 1) this.now.page++;
    else this.skip();
    return true;
  }

  back(): void {
    if (this.now) this.now.page = Math.max(this.now.page - 1, 0);
  }

  /** Both at once. */
  skip(): void {
    if (!this.now) return;
    this.remember(CLOSED);
    this.now = undefined;
  }

  private get done(): boolean {
    return this.kept === CLOSED || this.kept === String(this.run);
  }

  private remember(kept: string): void {
    this.kept = kept;
    this.keep(kept);
  }
}
