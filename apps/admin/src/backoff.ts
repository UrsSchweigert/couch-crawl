/** How long to wait before the next try, longer each time: a service that is down is not hammered. */
const FIRST_MS = 5000;
const MOST_MS = 30_000;

export class Backoff {
  private tries = 0;

  next(): number {
    return Math.min(FIRST_MS * 2 ** this.tries++, MOST_MS);
  }

  /** It has answered. */
  reset(): void {
    this.tries = 0;
  }
}
