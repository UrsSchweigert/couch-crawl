/**
 * Whether something that went wrong has ended the game for good: an error after which nothing is
 * drawn any more, or a picture that does not come back. No DOM, so it is tested in Node.
 */
export class Broken {
  private cause: { of: unknown } | undefined;
  private seconds = 0;
  private said = false;

  /** `patience`: seconds in a visible tab until it is certain; a hidden one draws nothing anyway. */
  constructor(
    private readonly patience: number,
    private readonly say: (cause: unknown) => void,
  ) {}

  /** The first thing that broke is the cause. */
  broke(cause: unknown): void {
    this.cause ??= { of: cause };
  }

  /** The game goes on. */
  fine(): void {
    this.cause = undefined;
    this.seconds = 0;
  }

  /** Call every second. */
  check(visible: boolean): void {
    if (!this.cause || !visible) return;
    if (++this.seconds >= this.patience) this.end();
  }

  /** The page is being left, most likely because it does nothing any more. */
  leave(): void {
    if (this.cause && this.seconds > 0) this.end();
  }

  private end(): void {
    const { of } = this.cause!;
    this.fine();
    if (this.said) return;
    this.said = true;
    this.say(of);
  }
}
