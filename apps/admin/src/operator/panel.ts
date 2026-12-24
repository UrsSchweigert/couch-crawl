/** What the parts of the operator panel need of the page. */
export interface Panel {
  /** Runs one thing that was asked for, with its button off and its refusal on the page. */
  act(button: HTMLButtonElement | null, work: () => Promise<void>): Promise<void>;
  /** A line about what was done. */
  say(text: string): void;
  /** Something shows that the bookings' rows depend on. */
  changed(): void;
  /** Asked now and again later: whether nobody has signed out in between. */
  still(): () => boolean;
}
