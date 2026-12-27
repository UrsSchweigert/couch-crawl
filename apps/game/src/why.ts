/**
 * `?measure=why`: what the time of a frame goes on. The heaviest floor again and again, each time
 * with one thing switched off that is suspected of taking long. This is what is switched off, and
 * the words for the result; whyProbe.ts does it. No DOM and no Phaser, so it is tested in Node.
 */
import { drawsWithoutChip, machineLines, type Machine, type Stretch } from "./frames";
import type { Part, Times } from "./measure";

/** The floor that took longest on the first real computer (docs/specs/limits.md). */
const FLOOR = 9;

export type Cut =
  | "to1080"
  | "to720"
  | "fewLights"
  | "shadows"
  | "glows"
  | "effects"
  | "air"
  | "fiends"
  | "panels"
  | "uploads"
  | "singly"
  | "smallLight"
  | "edges";

export interface WhyPart extends Part {
  name: string;
  cuts: readonly Cut[];
}

/** Pixels per unit of the layout, for the parts that are drawn smaller. */
export const SMALLER = { to1080: 1.5, to720: 1 } as const;
export const FEW_LIGHTS = 4;

/** So that all parts take four minutes and a half at most, a minute of loading included. */
export const WHY_TIMES: Times = { settle: 2000, count: 8000, after: 1500 };

/** What could be made cheaper at a small cost to the picture. For the owner to decide; off in the game. */
function trials(part: (name: string, cuts: readonly Cut[]) => WhyPart, scale: number): WhyPart[] {
  const small = part("Trial: light at a quarter of the size", ["smallLight"]);
  if (scale <= SMALLER.to1080) return [small];
  return [small, part("Trial: the same, all at 1920 x 1080", ["smallLight", "to1080"])];
}

/** `scale`: how many pixels per unit it is drawn with here. A part that changes nothing is left out. */
export function whyParts(lights: boolean, scale: number): WhyPart[] {
  const part = (name: string, cuts: readonly Cut[] = [], lit = lights): WhyPart => ({
    floor: FLOOR,
    lit,
    name,
    cuts,
  });
  const smaller: WhyPart[] = [];
  if (scale > SMALLER.to1080) smaller.push(part("Drawn at 1920 x 1080", ["to1080"]));
  if (scale > SMALLER.to720) smaller.push(part("Drawn at 1280 x 720", ["to720"]));
  return [
    part("Nothing changed"),
    ...smaller,
    ...(lights
      ? [
          part("Lights off", [], false),
          part(`${FEW_LIGHTS} lights at most`, ["fewLights"]),
          part("Handed over singly, as before", ["singly"]),
        ]
      : []),
    ...(lights ? trials(part, scale) : []),
    part("No shadows", ["shadows"]),
    part("No rings, halos and auras", ["glows"]),
    part("No sparks, blows and shots", ["effects"]),
    part("No fog and dust", ["air"]),
    part("No fiends", ["fiends"]),
    part("No words and panels", ["panels"]),
    part("Edges not smoothed", ["edges"]),
    part(
      "All of it but the fiends",
      ["to720", "shadows", "glows", "effects", "air", "panels", "uploads", "edges"],
      false,
    ),
    part("Nothing changed, once more"),
  ];
}

/** What a part has cost beside the time between its frames. */
export class Costs {
  private frames = 0;
  private fight = 0;
  private prepare = 0;
  private hand = 0;
  private readonly waits: number[] = [];
  /** The slowest frame: the page's own time in it, and what was new. */
  private worst = { ms: 0, work: 0, shaders: 0, pictures: 0 };

  /** The page's own time in one frame, in ms: the simulation, the drawing's plan, handing it over. */
  work(fight: number, prepare: number, hand: number): void {
    this.frames++;
    this.fight += fight;
    this.prepare += prepare;
    this.hand += hand;
  }

  frame(ms: number, work: number, shaders: number, pictures: number): void {
    if (ms > this.worst.ms) this.worst = { ms, work, shaders, pictures };
  }

  /** So long the page then waited until the picture was done. */
  wait(ms: number): void {
    this.waits.push(ms);
  }

  get perFrame(): { work: number; fight: number; prepare: number; hand: number } {
    const n = Math.max(this.frames, 1);
    const [fight, prepare, hand] = [this.fight / n, this.prepare / n, this.hand / n];
    return { work: fight + prepare + hand, fight, prepare, hand };
  }

  /** The middle one: the first still has to wait for the frames before it. */
  get chip(): number | undefined {
    return [...this.waits].sort((a, b) => a - b)[Math.floor(this.waits.length / 2)];
  }

  get slowest(): string {
    const { work, shaders, pictures } = this.worst;
    return `page ${ms(work)}, ${shaders} new shaders, ${pictures} new pictures`;
  }
}

const ms = (value: number | undefined): string => (value === undefined ? "-" : value.toFixed(1));

export type WhyStretch = WhyPart & Stretch;
export const WHY_HEAD = ["Changed", "Mean", "19 of 20 within", "Slowest", "Page", "Chip"];

export function whyCells({ name, frames }: WhyStretch, costs: Costs): string[] {
  return [
    name,
    ms(frames.mean),
    ms(frames.p95),
    ms(frames.worst),
    ms(costs.perFrame.work),
    ms(costs.chip),
  ];
}

export const WHY_NOTE =
  "All in ms, on floor 9. Page: what the page itself works on a frame. Chip: how long it then waits " +
  "for the picture, measured apart, with the browser's own work on it. The two overlap in the game, " +
  "so they need not add up to the mean.";

const whyLine = (stretch: WhyStretch, costs: Costs): string => {
  const [name, mean, p95, worst, work, chip] = whyCells(stretch, costs);
  const { fight, prepare, hand } = costs.perFrame;
  return (
    `${name}: mean ${mean}, p95 ${p95}, slowest ${worst} (${costs.slowest}); ` +
    `page ${work} (fight ${ms(fight)}, planning ${ms(prepare)}, handing over ${ms(hand)}); chip ${chip}`
  );
};

/** The remarks of the other measurement speak of 60 frames; here only what bends the figures. */
export function whyRemarks(machine: Machine, interruptions: number): string[] {
  const found: string[] = [];
  if (drawsWithoutChip(machine.chip)) {
    found.push(
      "This browser draws without the graphics chip, so this says nothing about the chip.",
    );
  }
  if (interruptions > 0) {
    found.push("The window was out of sight for a while. That part was measured again.");
  }
  return found;
}

export const whyReport = (
  title: string,
  done: readonly WhyStretch[],
  costs: readonly Costs[],
  machine: Machine,
  notes: readonly string[],
): string =>
  [
    title,
    WHY_NOTE,
    "",
    ...done.map((stretch, i) => whyLine(stretch, costs[i]!)),
    "",
    ...machineLines(machine).map(([name, value]) => `${name}: ${value}`),
    ...notes,
  ].join("\n");
