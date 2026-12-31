/** The team lead brings somebody who is lost or lies far off back to the others. */
import { noDodge } from "./clear";
import { HERO_RADIUS, TRAP_HALF } from "./constants";
import { collide, lineOfSight, type Point } from "./room";
import type { Hero, World } from "./world";

/** Heroes closer than this to one another, one to the next, are a group. */
export const GROUP_RANGE = 200;
/** How far from one of the group a place is looked for, in steps of a hero's width. */
const RINGS = 4;
const STEPS = 8;

const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The groups, the largest first; of two as large, the one with the lower slot. */
function groups(heroes: readonly Hero[]): Hero[][] {
  const rest = [...heroes];
  const found: Hero[][] = [];
  while (rest.length > 0) {
    const group = rest.splice(0, 1);
    for (const member of group) {
      for (let i = rest.length - 1; i >= 0; i--) {
        if (apart(member, rest[i]!) <= GROUP_RANGE) group.push(...rest.splice(i, 1));
      }
    }
    found.push(group);
  }
  return found.sort((a, b) => b.length - a.length);
}

/** A place beside `anchor`, seen from there, off walls, traps and other heroes. */
function beside(world: World, anchor: Hero, moved: Hero): Point {
  const { room } = world;
  const free = (at: Point): boolean =>
    apart(collide(room, at.x, at.y, HERO_RADIUS), at) < 0.01 &&
    lineOfSight(room, anchor, at) &&
    room.traps.every((trap) => apart(trap, at) > TRAP_HALF + HERO_RADIUS) &&
    world.heroes.every((h) => !h || h === moved || apart(h, at) >= 2 * HERO_RADIUS);
  for (let ring = 1; ring <= RINGS; ring++) {
    for (let step = 0; step < STEPS; step++) {
      const angle = (step * Math.PI * 2) / STEPS;
      const far = ring * 2 * HERO_RADIUS;
      const at = { x: anchor.x + Math.cos(angle) * far, y: anchor.y + Math.sin(angle) * far };
      if (free(at)) return at;
    }
  }
  return { x: anchor.x, y: anchor.y };
}

/**
 * Moves a hero to the largest group of the others on their feet: of those with a player at the
 * controls, if there are any. A downed hero is moved too and stays down, where the others can help
 * them up. False when nobody else stands.
 */
export function bringToParty(world: World, slot: number): boolean {
  const moved = world.heroes[slot];
  if (!moved) return false;
  const standing = world.heroes.filter((h): h is Hero => !!h && h !== moved && h.health > 0);
  const steered = standing.filter((h) => !h.away);
  const group = groups(steered.length > 0 ? steered : standing)[0];
  if (!group) return false;
  const middle = {
    x: group.reduce((sum, h) => sum + h.x, 0) / group.length,
    y: group.reduce((sum, h) => sum + h.y, 0) / group.length,
  };
  // Somebody unseen may stand inside a closed door, so rather not beside them.
  const anchor = [...group].sort(
    (a, b) =>
      Number(a.stealthTicks > 0) - Number(b.stealthTicks > 0) ||
      apart(a, middle) - apart(b, middle),
  )[0]!;
  const at = beside(world, anchor, moved);
  moved.x = at.x;
  moved.y = at.y;
  Object.assign(moved, noDodge());
  moved.reviveTicks = 0;
  moved.ready = false;
  return true;
}
