/**
 * Doors open for a living hero who comes near, and stay open. A hero can shut one again (Use);
 * it then stays shut until the heroes have left, one walks into it, or it is used again.
 * Enemies cannot open doors.
 */
import { DOOR_REACH, HERO_RADIUS } from "./constants";
import type { Door, Point, Room } from "./room";
import type { Hero, World } from "./world";

export function openDoor(room: Room, open: boolean[], index: number): void {
  setDoor(room, open, index, true);
}

export function setDoor(room: Room, open: boolean[], index: number, to: boolean): void {
  const door = room.doors[index];
  if (!door) return;
  open[index] = to;
  for (const cell of door.cells) room.solid[cell] = !to;
}

/** How far a point is from the nearest cell of a door. */
function gap(room: Room, door: Door, at: Point): number {
  return Math.min(
    ...door.cells.map((cell) => {
      const left = (cell % room.columns) * room.tile;
      const top = Math.floor(cell / room.columns) * room.tile;
      const dx = Math.max(left - at.x, 0, at.x - left - room.tile);
      const dy = Math.max(top - at.y, 0, at.y - top - room.tile);
      return Math.hypot(dx, dy);
    }),
  );
}

const near = (door: Door, hero: Point): boolean =>
  Math.hypot(hero.x - door.x, hero.y - door.y) <= DOOR_REACH;

/** The hero pressed Use: the door at hand opens, or shuts if nobody stands in it. */
export function useDoor(world: World, hero: Hero): void {
  const { room, doorsOpen, doorsHeld } = world;
  let best = -1;
  room.doors.forEach((door, i) => {
    if (!near(door, hero)) return;
    const other = room.doors[best];
    if (
      !other ||
      Math.hypot(hero.x - door.x, hero.y - door.y) < Math.hypot(hero.x - other.x, hero.y - other.y)
    ) {
      best = i;
    }
  });
  const door = room.doors[best];
  if (!door) return;
  if (doorsOpen[best]) {
    const bodies = [...world.heroes.filter((h) => h !== undefined), ...world.enemies];
    const blocked = bodies.some(
      (b) => gap(room, door, b) < ("radius" in b ? b.radius : HERO_RADIUS),
    );
    if (blocked) return;
  }
  doorsHeld[best] = doorsOpen[best]!;
  setDoor(room, doorsOpen, best, !doorsOpen[best]);
}

/** Once per tick, after the heroes have moved. `pushes`: whether a hero walks towards a point. */
export function stepDoors(world: World, pushes: (hero: Hero, to: Point) => boolean): void {
  const { room, doorsOpen, doorsHeld } = world;
  // Somebody in Stealth slips through and leaves them shut.
  const living = world.heroes.filter(
    (h): h is Hero => h !== undefined && h.health > 0 && h.stealthTicks === 0,
  );
  room.doors.forEach((door, i) => {
    if (doorsOpen[i]) return;
    const close = living.filter((h) => near(door, h));
    if (close.length === 0) doorsHeld[i] = false;
    else if (
      !doorsHeld[i] ||
      close.some((h) => gap(room, door, h) <= HERO_RADIUS + 2 && pushes(h, door))
    ) {
      doorsHeld[i] = false;
      setDoor(room, doorsOpen, i, true);
    }
  });
}
