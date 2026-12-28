import { Button } from "@couch-crawl/protocol";
import { STAIR_RADIUS, wayUp, type HeroInput, type Point, type Room } from "@couch-crawl/sim";

/**
 * What a hero does, without using anything beside the stairs up: for the first floor on a phone,
 * from which a run does not go back to the surface. A use meant for something else there would
 * count for the stairs too.
 */
export function notUp(input: HeroInput, room: Room, hero: Point): HeroInput {
  const up = wayUp(room);
  if (!up || Math.hypot(hero.x - up.x, hero.y - up.y) > STAIR_RADIUS) return input;
  return { ...input, buttons: input.buttons & ~Button.Use };
}
