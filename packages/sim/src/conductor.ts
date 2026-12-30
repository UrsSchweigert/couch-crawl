/**
 * All four bosses at once (docs/specs/foundry.md): one clock gives them turns, so that people can
 * still read what comes. Each would begin an attack every two seconds by itself. The last one
 * standing goes by its own clock again (bosses.ts).
 */
import { BOSSES, beginAttack, nextMove, standing, type Boss, type Move } from "./bosses";
import { EnemyState, enter, type Enemy, type Shot } from "./enemies";
import { favour } from "./quests";
import { inArena } from "./room";
import { CASTING_HALL } from "./run";
import type { Hero, World } from "./world";

export interface Conductor {
  /** Ticks to the next beat. */
  wait: number;
  /** Whose turn it is then: a place in the list of bosses. */
  turn: number;
}

/** Where the four fight, by rules of their own. */
export const inCastingHall = ({ room }: Pick<World, "room">): boolean =>
  room.level === CASTING_HALL;

/** Ticks from beat to beat, by the number of bosses standing. */
export const BEATS: Readonly<Record<number, number>> = { 2: 90, 3: 100, 4: 110 };
const FIRST_BEAT = 90;
/** Red circles on the floor at the same time, whoever threw them. */
export const MOST_CIRCLES = 12;
/** Every ring around a boss is at least so wide, and no other circle is. */
const RING_FROM = 100;
/** The Hog looks at his ribbon in place of a third rush, if he has it back. */
const RIBBON_TICKS = 150;

export const isRing = ({ bell, radius = 0 }: Pick<Shot, "bell" | "radius">): boolean =>
  !bell && radius >= RING_FROM;
const rushes = ({ state }: Enemy): boolean =>
  state === EnemyState.Windup || state === EnemyState.Charge;

/** Whether this attack can begin now, or has to wait for what is still on the floor. */
function room(world: World, next: Move): boolean {
  if (next.do === "rush") return true;
  // Together and apart are never asked for at once.
  if (next.do === "bell") return world.shots.length === 0 && !standing(world).some(rushes);
  if (next.do === "ring" && world.shots.some(isRing)) return false;
  return world.shots.length + (next.count ?? 1) <= MOST_CIRCLES;
}

/** Whether its next move belongs to the turn it has had: the second and third rush of the Hog. */
function goesOn({ type }: Enemy, { step }: Boss): boolean {
  const { cycle } = BOSSES[type]!;
  const at = step % cycle.length;
  return at > 0 && cycle[at]!.do === "rush" && cycle[at - 1]!.do === "rush";
}

/** One tick, after the bosses have moved. */
export function conduct(world: World): void {
  const { arena } = world.room;
  const up = standing(world);
  if (!inCastingHall(world) || !arena || up.length < 2) return;
  if (up.some((e) => e.state === EnemyState.Asleep)) return;
  const inside = world.heroes.filter((h): h is Hero => !!h && h.health > 0 && inArena(arena, h));
  if (inside.length === 0 || world.shots.some((s) => s.bell)) return;
  const clock = (world.conductor ??= { wait: FIRST_BEAT, turn: 0 });
  if (clock.wait > 0) clock.wait--;
  const strikes = clock.wait === 0;
  if (strikes && !beat(world, clock, up, inside)) return;
  // The bell that has just been rung hangs alone too.
  if (world.shots.some((s) => s.bell)) return;
  for (const boss of world.bosses) {
    const enemy = up.find((e) => e.id === boss.id);
    if (enemy?.state !== EnemyState.Walk || !goesOn(enemy, boss)) continue;
    if (favour(world, enemy.type - 9) && boss.step % BOSSES[enemy.type]!.cycle.length === 2) {
      boss.step++;
      enter(enemy, EnemyState.Recover, RIBBON_TICKS);
    } else beginAttack(world, enemy, boss, nextMove(world, enemy, boss, inside), inside);
  }
}

/** The next one's turn. False while it has to wait, and everybody with it. */
function beat(world: World, clock: Conductor, up: Enemy[], inside: Hero[]): boolean {
  const { bosses } = world;
  let at = clock.turn;
  while (!up.some((e) => e.id === bosses[at]!.id)) at = (at + 1) % bosses.length;
  const boss = bosses[at]!;
  const enemy = up.find((e) => e.id === boss.id)!;
  // Whoever is still busy misses the beat.
  if (enemy.state === EnemyState.Walk && !goesOn(enemy, boss)) {
    const next = nextMove(world, enemy, boss, inside);
    if (!room(world, next)) return false;
    beginAttack(world, enemy, boss, next, inside);
  }
  clock.turn = (at + 1) % bosses.length;
  clock.wait = BEATS[up.length]!;
  return true;
}
