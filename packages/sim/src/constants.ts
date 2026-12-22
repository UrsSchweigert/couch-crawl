/** Numbers shared by the world and the classes. */

/** Simulation updates per second. Rendering interpolates between ticks. */
export const TICK_RATE = 60;
export const TICK_SECONDS = 1 / TICK_RATE;

/** Size of the open test room in world units. */
export const ARENA_WIDTH = 960;
export const ARENA_HEIGHT = 540;

export const HERO_RADIUS = 12;
/** World units per second at full stick deflection. */
export const HERO_SPEED = 180;
export const HERO_MAX_HEALTH = 100;

export const DODGE_TICKS = 12;
export const DODGE_STEP = 8;
export const DODGE_COOLDOWN = 60;
export const DODGE_INVULNERABLE_TICKS = 18;

/** How close to the exit's centre a hero clears the room. */
export const EXIT_RADIUS = 32;
/** Pause between clearing the room and starting it over, until there are floors. */
export const CLEARED_TICKS = 300;
/** A living hero this close to the middle of a door opens it. */
export const DOOR_REACH = 50;
/** No enemy may be left this close to the exit for it to open. */
export const EXIT_GUARD_RANGE = 400;
/** How far an enemy keeps from a wall, whatever its size: its way leads through cell middles. */
export const ENEMY_WALL_RADIUS = 10;
