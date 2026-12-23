/**
 * Puts a floor's secret into a chamber, after everything else is there and with numbers of its
 * own, so that the rest of the floor is as it would be without it.
 */
import { Rng, shuffled } from "./rng";
import type { Container, Point, Secret, SecretKind } from "./room";

const SALT = 0x51de5;
/** Of the chamber's middle from its stones and lamps, each way. */
const OUT = 90;

export interface Chambers {
  /** Middle of a chamber by section. */
  centre(section: number): Point;
  /** Chambers that may hold the secret, the preferred ones first. */
  choices: readonly number[];
  /** Chambers that may hold a chalk barrel: at most so many doorways from the given one. */
  around(section: number): readonly number[];
  /** Whether a point lies in the chamber. */
  inside(section: number, at: Point): boolean;
  /** Takes the furnishings out of the chamber. */
  empty(section: number): void;
  /** Walls off the chamber's north-west corner; `cells` are those that will fall in. */
  corner(section: number): { spot: Point; chest: Point; cells: number[] };
  /** Whether a barrel can stand there. */
  free(at: Point): boolean;
}

export interface Placed {
  secret: Secret;
  /** The floor's containers and traps without those the chamber had. */
  containers: Container[];
  traps: Point[];
}

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

export function placeSecret(
  seed: number,
  kind: SecretKind,
  chambers: Chambers,
  containers: readonly Container[],
  traps: readonly Point[],
): Placed | undefined {
  const rng = new Rng(seed ^ SALT);
  const section = chambers.choices[0];
  if (section === undefined) return undefined;
  chambers.empty(section);
  const kept = containers.filter((c) => !chambers.inside(section, c));
  const chamber = chambers.centre(section);
  const corners = shuffled(rng, CORNERS).map(([x, y]) => ({
    x: chamber.x + x * OUT,
    y: chamber.y + y * OUT,
  }));
  const secret: Secret = { kind, chamber, spots: [], order: [], containers: [] };
  if (kind === "barrels") {
    // One here, two close by; where there is no room for those, it is stones after all.
    const places = [section, ...shuffled(rng, chambers.around(section))];
    const barrels: Point[] = [];
    for (const each of places) {
      const at = chambers.centre(each);
      const spot = shuffled(rng, CORNERS)
        .map(([x, y]) => ({ x: at.x + x * OUT, y: at.y + y * OUT }))
        .find((p) => chambers.free(p));
      if (spot) barrels.push(spot);
      if (barrels.length === 3) break;
    }
    if (barrels.length === 3) {
      secret.containers = barrels.map((_, i) => kept.length + i);
      kept.push(...barrels.map((p): Container => ({ ...p, kind: "barrel", chalk: true })));
    } else secret.kind = "stones";
  }
  if (secret.kind === "wall") {
    const { spot, chest: box, cells } = chambers.corner(section);
    Object.assign(secret, { spots: [spot], chest: box, cells });
  } else if (secret.kind === "stones") {
    secret.spots = corners;
    secret.order = shuffled(rng, [1, 2, 3, 4]);
  } else if (secret.kind === "lamps") secret.spots = corners.slice(0, 3);
  return { secret, containers: kept, traps: traps.filter((t) => !chambers.inside(section, t)) };
}
