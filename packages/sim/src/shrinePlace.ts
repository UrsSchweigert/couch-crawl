/**
 * Where a floor's shrines stand: after everything else is there and with numbers of its own, so
 * that the rest of the floor is as it would be without them.
 */
import { Rng, shuffled } from "./rng";
import type { Point, ShrineSpot } from "./room";
import { Shrine, SHRINE_SPOTS } from "./shrines";

const SALT = 0x5421e;
/** From a chamber's middle: north first, then south and west. East is where winches stand. */
const PLACES = [
  [0, -100],
  [0, 100],
  [-100, 0],
] as const;

export function placeShrines(
  seed: number,
  chambers: readonly number[],
  centre: (section: number) => Point,
  free: (at: Point) => boolean,
): ShrineSpot[] {
  const rng = new Rng(seed ^ SALT);
  const types = shuffled(rng, Object.values(Shrine).slice(1));
  const open = shuffled(rng, chambers).flatMap((section) => {
    const middle = centre(section);
    const at = PLACES.map(([x, y]) => ({ x: middle.x + x, y: middle.y + y })).find(free);
    return at ? [at] : [];
  });
  const chosen: Point[] = open.splice(0, 1);
  const apart = (p: Point): number =>
    Math.min(...chosen.map((o) => Math.hypot(o.x - p.x, o.y - p.y)));
  // Each next one as far as can be from those there are.
  while (chosen.length < SHRINE_SPOTS && open.length > 0) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (apart(open[i]!) > apart(open[best]!)) best = i;
    chosen.push(...open.splice(best, 1));
  }
  return chosen.map((p, i) => ({ ...p, type: types[i]! }));
}
