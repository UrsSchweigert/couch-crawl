/** Numbers shared by the world and the classes. */

/** Simulation updates per second. Rendering interpolates between ticks. */
export const TICK_RATE = 60;
export const TICK_SECONDS = 1 / TICK_RATE;

/** Size of the open test room in world units. */
export const ARENA_WIDTH = 960;
export const ARENA_HEIGHT = 540;

export const HERO_RADIUS = 12;
/** World units per second at full stick deflection, for the Warrior; `ClassKit.speed` is on top. */
export const HERO_SPEED = 82;

export const DODGE_TICKS = 12;
export const DODGE_STEP = 8;
export const DODGE_COOLDOWN = 60;
export const DODGE_INVULNERABLE_TICKS = 18;
/** What a dodge that protects takes of the class resource. */
export const DODGE_COST = 20;
/**
 * With less than that there is only a hop, which protects from nothing: first so many ticks at so many
 * times the walking pace, then landing on the spot. In all it covers just the ground that walking
 * would, so that it makes nobody quicker.
 */
export const HOP_TICKS = 18;
export const HOP_LEAP_TICKS = 6;
export const HOP_PACE = HOP_TICKS / HOP_LEAP_TICKS;

/** How close to the exit's centre a hero clears the room. */
export const EXIT_RADIUS = 32;
/** Pause between clearing the room and starting it over, until there are floors. */
export const CLEARED_TICKS = 300;
/** Pause on the stairs when the party leaves floor 0 or goes back up. */
export const STAIR_TICKS = 90;
/** The stairs to the last hall: from the first hero who takes them until the whole party goes. */
export const DEPART_TICKS = 30 * TICK_RATE;
/** The last hall waits so long, from arriving, for players whose computers are still loading it. */
export const LOAD_TICKS = 30 * TICK_RATE;
/** And at least so long after the camp there, however long that has taken. */
export const LOAD_LEAST_TICKS = 10 * TICK_RATE;
/** Heroes arrive this far in front of a staircase, so arriving does not use it. */
export const STAIR_ARRIVAL = 60;
/** This close to a staircase a hero can say they want to take it, and stays counted. */
export const STAIR_RADIUS = 48;
/** The party leaves only when everybody is within this of the stairs. */
export const STAIR_GATHER = 110;
/** A living hero this close to the middle of a door opens it. */
export const DOOR_REACH = 50;
/** How far an enemy keeps from a wall, whatever its size: its way leads through cell middles. */
export const ENEMY_WALL_RADIUS = 10;

/** Breakable barrels and crates, what they hide, and traps. */
export const CONTAINER_RADIUS = 13;
export const PICKUP_RANGE = 22;
export const GOLD_MIN = 5;
export const GOLD_MAX = 20;
/** Half the side of a trap's plate. */
export const TRAP_HALF = 20;
/** Spikes, bog, frost vent and slag vent, by place: damage, and ticks at half speed. */
export const TRAPS = [
  { damage: 20, slow: 0 },
  { damage: 8, slow: 180 },
  { damage: 14, slow: 120 },
  { damage: 30, slow: 0 },
] as const;
/** Time to step off after the click. */
export const TRAP_WARN_TICKS = 36;
export const TRAP_UP_TICKS = 45;
export const TRAP_REST_TICKS = 90;

/** A living hero this close to a downed one brings them back, only by standing there. */
export const REVIVE_RANGE = 48;
export const REVIVE_TICKS = 360;
export const REVIVE_HEALTH = 30;
export const REVIVE_INVULNERABLE_TICKS = 120;
/** What fiends and bosses leave on a hero (ailments.ts); here, since tables are made with it. */
export const Ailment = { None: 0, Burrs: 1, Snuffed: 2, Confused: 3, Poisoned: 4 } as const;
export type AilmentValue = (typeof Ailment)[keyof typeof Ailment];
/** The Supper bell: its ring, how long it hangs over its hero, and how long it stands still. */
export const BELL_RADIUS = 80;
export const BELL_TICKS = 3 * TICK_RATE;
export const BELL_STILL_TICKS = TICK_RATE;
/** Second wind: with at most so many heroes in the session a downed one gets up alone. */
export const SECOND_WIND_HEROES = 2;
export const SECOND_WIND_TICKS = 240;
export const SECOND_WIND_PERCENT = 40;

/** Relaxed difficulty, the default (docs/specs/enemies.md): percent of the enemies' damage. */
export const RELAXED_DAMAGE_PERCENT = 75;
/** Out of combat: no living enemy this close to the hero, walls or not. */
export const REST_RANGE = 400;
/** On relaxed, at or below this percent of their health a hero drinks the potion by itself. */
export const AUTO_POTION_PERCENT = 35;
