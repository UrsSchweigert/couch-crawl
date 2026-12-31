/**
 * The host of a kick-off as a ghost of the village: walks with the party and talks, and is nothing to
 * the game. It is not among the heroes, so that no rule can count it, hit it, wait for it or let it
 * set anything off (docs/specs/village.md).
 */
import { HERO_RADIUS, STAIR_ARRIVAL } from "./constants";
import { collide, type Point, type Room } from "./room";
import { moveHero, type HeroInput, type Movable, type World } from "./world";

export type Ghost = Omit<
  Movable,
  "health" | "resource" | "hopTicks" | "stealthTicks" | "strikesHeld" | "speed"
>;

/** Beside where the party arrives, always at the same side: the world's chance is not touched. */
const BESIDE = 30;

function arrival({ room, travel }: World): Point {
  if (room.stage) return room.stage;
  const stairs = travel === -1 ? room.exit : room.up;
  const at = stairs ? { x: stairs.x, y: stairs.y + STAIR_ARRIVAL } : room.spawn;
  return collide(room, at.x + BESIDE, at.y, HERO_RADIUS);
}

/** On the stage where there is one, else beside the party. Does nothing for one that is there. */
export function addGhost(world: World): void {
  world.ghost ??= {
    ...arrival(world),
    facingX: 0,
    facingY: 1,
    dodgeTicks: 0,
    dodgeCooldown: 0,
    dodgeHeld: false,
    invulnTicks: 0,
  };
}

export function removeGhost(world: World): void {
  world.ghost = undefined;
}

/** It comes along to another floor. */
export function bringGhost(world: World): void {
  if (world.ghost) Object.assign(world.ghost, arrival(world));
}

/** One tick: at a hero's pace, through closed doors and not through walls. The client predicts it. */
export function moveGhost(
  ghost: Movable,
  input: Pick<HeroInput, "stickX" | "stickY">,
  room: Room,
): void {
  const { stickX, stickY } = input;
  moveHero(ghost, { stickX, stickY }, { ...room, solid: room.walls as boolean[] });
}
