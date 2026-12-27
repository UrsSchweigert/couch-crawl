/**
 * Frame times of the last seconds, and the call to make the light cheaper, or give it up, when they
 * are too slow.
 * No Phaser, so it is tested in Node.
 */

/** Slower than this on average (under 45 frames a second) and something is given up (main.ts). */
export const SLOW_FRAME_MS = 22;
export const WINDOW_FRAMES = 120;
/** Loading and the first uploads to the graphics chip do not count. */
export const WARMUP_FRAMES = 180;
/** A longer gap is a tab in the background, not a slow machine. */
const GAP_MS = 250;

export class FrameMeter {
  private readonly times: number[] = [];
  private skip = WARMUP_FRAMES;

  add(ms: number): void {
    if (ms > GAP_MS) {
      this.reset();
      return;
    }
    if (this.skip > 0) {
      this.skip--;
      return;
    }
    this.times.push(ms);
    if (this.times.length > WINDOW_FRAMES) this.times.shift();
  }

  /** Forgets what it has seen, after a change that would falsify the average. */
  reset(): void {
    this.times.length = 0;
    this.skip = WINDOW_FRAMES / 2;
  }

  /** Mean and 95th percentile in milliseconds, once the window is full. */
  stats(): { mean: number; p95: number } | undefined {
    if (this.times.length < WINDOW_FRAMES) return undefined;
    const sorted = [...this.times].sort((a, b) => a - b);
    const mean = sorted.reduce((sum, t) => sum + t, 0) / sorted.length;
    return { mean, p95: sorted[Math.floor(sorted.length * 0.95)]! };
  }

  tooSlow(): boolean {
    return (this.stats()?.mean ?? 0) > SLOW_FRAME_MS;
  }
}
