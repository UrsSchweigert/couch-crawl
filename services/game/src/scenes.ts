/**
 * Which moments of a session are worth a picture, and which of them are kept
 * (docs/specs/pictures.md). No clock and no chance: the same world gets the same score.
 */
import { PICTURES_PER_SESSION } from "@couch-crawl/protocol";
import { Action, EnemyState, RunResult, isBoss, type Hero, type World } from "@couch-crawl/sim";

/** Less than this is no scene: about four fiends against two heroes who strike. */
export const MIN_SCORE = 30;
/** Pictures of one fight; a boss is one fight, however often the party tries. */
export const PER_FIGHT = 2;
/** A new scene has to be this much better than the one it takes the place of. */
const BETTER = 1.15;

const BOSS = 40;
const BOSS_ACTS = 10;
const FIEND = 3;
const ELITE = 8;
const FALLS = 2;
const HERO = 4;
const HERO_ACTS = 4;
const DOWN = 4;
const REVIVE = 15;
const IN_THE_AIR = 1;
/** More of the same makes a crowd, not a better picture. */
const MOST = { fiends: 12, elites: 2, air: 12 };

interface Place {
  x: number;
  y: number;
}

/** Well inside what the player of `hero` sees: the view is a diamond in the world (`view.ts`). */
export function inView(hero: Place, { x, y }: Place): boolean {
  const [dx, dy] = [x - hero.x, y - hero.y];
  return Math.abs(dx - dy) <= 290 && Math.abs(dx + dy) <= 320;
}

/** How much is going on in what the player of `hero` sees; 0 where nothing is fought. */
export function sceneScore(world: World, hero: Hero): number {
  const quiet = world.campTicks + world.introTicks + world.loadTicks + world.clearedTicks > 0;
  // A fallen hero's screen, and a hidden one's, look like that.
  if (quiet || world.result !== RunResult.None || hero.health <= 0 || hero.stealthTicks > 0)
    return 0;
  let boss = 0;
  let [fiends, elites, falling] = [0, 0, 0];
  for (const enemy of world.enemies) {
    if (!inView(hero, enemy)) continue;
    const { state, elite, type } = enemy;
    if (state === EnemyState.Dying) falling++;
    if ([EnemyState.Dying, EnemyState.Asleep, EnemyState.Spawning].some((s) => s === state))
      continue;
    if (isBoss(type)) boss = BOSS + (state === EnemyState.Walk ? 0 : BOSS_ACTS);
    else if (elite) elites++;
    else fiends++;
  }
  if (boss + fiends + elites === 0) return 0;
  let score = boss + FALLS * falling;
  score += FIEND * Math.min(fiends, MOST.fiends) + ELITE * Math.min(elites, MOST.elites);
  for (const other of world.heroes) {
    if (!other || !inView(hero, other)) continue;
    if (other.health <= 0) score += other.reviveTicks > 0 ? REVIVE : DOWN;
    else {
      const acts = other.action !== Action.None && other.action !== Action.Dodge;
      score += HERO + (acts ? HERO_ACTS : 0);
    }
  }
  const air = [...world.bolts, ...world.shots, ...world.zones].filter((it) => inView(hero, it));
  return score + IN_THE_AIR * Math.min(air.length, MOST.air);
}

/** Tells the fights of a session apart. */
export class Fights {
  private count = 0;
  private quietSince: number | undefined = 0;
  private floor: number | undefined;

  /** The fight that goes on at this time (ms), with the best score of the moment. */
  at(world: World, score: number, time: number, quietMs = 10_000): string {
    const floor = world.room.seed;
    if (score > 0) {
      const rested = this.quietSince !== undefined && time - this.quietSince >= quietMs;
      if (this.count === 0 || rested || floor !== this.floor) this.count++;
      this.quietSince = undefined;
      this.floor = floor;
    } else this.quietSince ??= time;
    const boss = world.enemies.find(
      ({ type, state }) => isBoss(type) && state !== EnemyState.Asleep,
    );
    return boss ? `boss ${boss.type}` : `fight ${this.count}`;
  }
}

export interface Scene {
  fight: string;
  score: number;
}

export interface Taken extends Scene {
  id: string;
}

/**
 * Whether a scene belongs to the best of the session, and which one goes for it. Undefined if it
 * does not.
 */
export function place(kept: Taken[], { fight, score }: Scene): { drop?: string } | undefined {
  if (score < MIN_SCORE) return undefined;
  const same = kept.filter((scene) => scene.fight === fight);
  const rivals = same.length >= PER_FIGHT ? same : kept;
  if (rivals === kept && kept.length < PICTURES_PER_SESSION) return {};
  const weakest = rivals.reduce((least, scene) => (scene.score < least.score ? scene : least));
  return score >= weakest.score * BETTER ? { drop: weakest.id } : undefined;
}
