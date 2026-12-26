/**
 * What the frame times of a floor say, and the words for it: for the page that measures (`?measure`)
 * and the figures shown in a session (`&figures`). No DOM, so it is tested in Node.
 */

/** What counts as 60 frames a second over a floor (docs/specs/limits.md, "Frame rate"). */
export const SIXTY = { mean: 17.5, p95: 25 };

/** Frame times are kept as counts by tenths of a millisecond, however long somebody plays. */
const STEPS_PER_MS = 10;
const LONGEST_MS = 1000;

export class Frames {
  count = 0;
  /** The longest, in ms. */
  worst = 0;
  /** All of them together, in ms. */
  total = 0;
  private readonly counts = new Uint32Array(LONGEST_MS * STEPS_PER_MS + 1);

  add(ms: number): void {
    this.count++;
    this.total += ms;
    this.worst = Math.max(this.worst, ms);
    this.counts[Math.min(Math.round(ms * STEPS_PER_MS), this.counts.length - 1)]!++;
  }

  get mean(): number {
    return this.count ? this.total / this.count : 0;
  }

  /** 19 of 20 frames are no slower than this. */
  get p95(): number {
    let left = Math.ceil(this.count * 0.95);
    const step = this.counts.findIndex((n) => (left -= n) <= 0);
    return step === this.counts.length - 1 ? this.worst : Math.max(step, 0) / STEPS_PER_MS;
  }

  get sixty(): boolean {
    return this.count > 0 && this.mean <= SIXTY.mean && this.p95 <= SIXTY.p95;
  }
}

/** A floor with one setting of the picture. */
export interface Stretch {
  floor: number;
  lit: boolean;
  /** Drawn with as many pixels as the screen shows. A slow computer gives that up first. */
  sharp: boolean;
  frames: Frames;
}

/** The computer, as far as the browser tells. Shown on the page and sent nowhere. */
export interface Machine {
  loadSeconds: number;
  downloadedMB: number;
  chip: string;
  compressed: boolean;
  /** "1536 x 730". */
  window: string;
  drawn: string;
  browser: string;
  power: string;
  /** Ms between two pictures of an empty page: what browser and screen can show at most. */
  pace?: number;
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i;
/** The processor does the work of the graphics chip. */
export const drawsWithoutChip = (chip: string): boolean => SOFTWARE.test(chip);

/** Browser or screen show fewer than 60 pictures a second, whatever the game does. */
export const cannotShowSixty = ({ pace }: Machine): boolean =>
  pace !== undefined && pace > SIXTY.mean;

/** The answer in one line. */
export function verdict(stretches: readonly Stretch[], machine: Machine): string {
  if (cannotShowSixty(machine)) return "60 frames a second: cannot be told here";
  const holds = (lit: boolean): boolean => {
    const those = stretches.filter((s) => s.lit === lit);
    return those.length > 0 && those.every(({ frames }) => frames.sixty);
  };
  if (holds(true)) return "60 frames a second: yes";
  return `60 frames a second: ${holds(false) ? "only without the lights" : "no"}`;
}

/** What somebody has to know to read the figures right. */
export function remarks(machine: Machine, interruptions = 0): string[] {
  const found: string[] = [];
  if (drawsWithoutChip(machine.chip)) {
    found.push(
      "This browser draws without the graphics chip: hardware acceleration is switched off or blocked.",
    );
  }
  if (cannotShowSixty(machine)) {
    found.push(
      `Browser or screen show only ${Math.round(1000 / machine.pace!)} pictures a second here, whatever the game does. An energy saver does that.`,
    );
  }
  if (machine.pace === undefined) {
    found.push(
      "A session cannot tell whether browser or screen show fewer than 60 pictures a second by themselves, as with an energy saver. Before a no counts against the game, check that on the same computer with ?measure.",
    );
  }
  if (interruptions > 0) {
    found.push("The window was out of sight for a while. That part was measured again.");
  }
  return found;
}

const ms = (value: number): string => value.toFixed(1);

export const lightsOf = ({ lit, sharp }: Stretch): string =>
  `${lit ? "on" : "off"}${sharp ? "" : ", less sharp"}`;

/** Floor, lights, mean, p95, slowest, 60 or not. */
export const cells = (stretch: Stretch): string[] => {
  const { floor, frames } = stretch;
  return [
    String(floor),
    lightsOf(stretch),
    `${ms(frames.mean)} ms`,
    `${ms(frames.p95)} ms`,
    `${ms(frames.worst)} ms`,
    frames.sixty ? "yes" : "no",
  ];
};

export const stretchLine = (stretch: Stretch): string => {
  const [floor, lights, mean, p95, worst, sixty] = cells(stretch);
  return `Floor ${floor}, lights ${lights}: mean ${mean}, p95 ${p95}, slowest ${worst}, 60 a second: ${sixty}`;
};

/** Name and value of each line about the computer. */
export function machineLines(machine: Machine): [string, string][] {
  const lines: [string, string][] = [
    ["Loading", `${ms(machine.loadSeconds)} s, ${ms(machine.downloadedMB)} MB downloaded`],
    ["Graphics chip", machine.chip],
    ["Compressed art", machine.compressed ? "yes" : "no"],
    ["Window", `${machine.window}, game drawn at ${machine.drawn}`],
    ["Browser", machine.browser],
    ["Power", machine.power],
  ];
  if (machine.pace) {
    lines.push(["Browser and screen show", `${Math.round(1000 / machine.pace)} pictures a second`]);
  }
  return lines;
}

/** All of it as plain text, to be copied. */
export const report = (
  title: string,
  stretches: readonly Stretch[],
  machine: Machine,
  notes: readonly string[],
): string =>
  [
    title,
    `(60 means: mean at most ${SIXTY.mean} ms and p95 at most ${SIXTY.p95} ms)`,
    "",
    ...stretches.map(stretchLine),
    "",
    ...machineLines(machine).map(([name, value]) => `${name}: ${value}`),
    ...notes,
  ].join("\n");

/** "Edge 143 on Windows", from the user agent; the order matters, since most name others too. */
export function browserName(userAgent: string): string {
  const [, name, version] =
    (
      [
        [/Edg\/(\d+)/, "Edge"],
        [/OPR\/(\d+)/, "Opera"],
        [/Firefox\/(\d+)/, "Firefox"],
        [/Chrome\/(\d+)/, "Chrome"],
        [/Version\/(\d+).*Safari/, "Safari"],
      ] as const
    )
      .map(([pattern, called]) => [pattern, called, pattern.exec(userAgent)?.[1]] as const)
      .find(([, , found]) => found) ?? [];
  const system =
    (
      [
        [/Windows/, "Windows"],
        [/CrOS/, "ChromeOS"],
        [/Mac OS X/, "macOS"],
        [/Linux/, "Linux"],
      ] as const
    ).find(([pattern]) => pattern.test(userAgent))?.[1] ?? "another system";
  return `${name ? `${name} ${version}` : "Another browser"} on ${system}`;
}
