/**
 * Which ability a computer uses as a Battlemage or a Rogue, and whom a Rogue goes for: for the bot that
 * stands in for a player (standIn.ts) and for the bots of the playtests. The rules are in
 * docs/specs/new-classes.md.
 */
import { Button, HeroClass } from "@couch-crawl/protocol";
import { isBoss } from "./bosses";
import { BEAM_SIDE, CLASSES, MOONRISE_RADIUS, PILLAR_RADIUS } from "./classes";
import { EnemyState, type Enemy } from "./enemies";
import { maxHealth } from "./strength";
import type { Point } from "./room";
import type { Hero } from "./world";

/** Whether the ability on this key can be used now, and whether the computer knows it at all. */
type Ready = (key: 1 | 2 | 3 | 4 | 5) => boolean;

const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const within = (at: Point, foes: readonly Enemy[], range: number): Enemy[] =>
  foes.filter((f) => apart(f, at) <= range);

/** With so much health a fiend is worth a Mark; and with so much Moonlight one alone is worth a Pillar. */
const WORTH_MARK = 150;
const SPARE_MOONLIGHT = 60;
/** A Rogue looks so far around for somebody who is after one of the others. */
const LOOKS_AROUND = 120;
/** So long she lets the fiends lose her in the Soot before she strikes out of it. */
export const SOOT_REST = 60;

/** `aim`: the fiend it aims at, in sight. */
export function battlemageSkill(
  hero: Hero,
  foes: readonly Enemy[],
  aim: Enemy | undefined,
  ready: Ready,
): number {
  const { skills } = CLASSES[HeroClass.Battlemage];
  if (aim && apart(hero, aim) <= skills[0].range) {
    const boss = isBoss(aim.type);
    if (ready(5) && (boss || within(aim, foes, MOONRISE_RADIUS).length >= 4)) return Button.Skill5;
    const worth = boss || aim.elite || aim.health >= WORTH_MARK;
    if (ready(4) && worth && aim.markTicks === 0) return Button.Skill4;
  }
  if (ready(2) && within(hero, foes, 90).length >= 2) return Button.Skill2;
  if (!aim || apart(hero, aim) > skills[0].range) return 0;
  const away = apart(hero, aim) || 1;
  const [ux, uy] = [(aim.x - hero.x) / away, (aim.y - hero.y) / away];
  const inLane = foes.filter((f) => {
    const [dx, dy] = [f.x - hero.x, f.y - hero.y];
    const along = dx * ux + dy * uy;
    return along > 0 && along <= skills[2].range && Math.abs(dx * uy - dy * ux) <= BEAM_SIDE;
  });
  if (ready(3) && inLane.length >= 2) return Button.Skill3;
  const group = within(aim, foes, PILLAR_RADIUS).length >= 2;
  return ready(1) && (group || hero.resource >= SPARE_MOONLIGHT) ? Button.Skill1 : 0;
}

/** Whom a Rogue goes for: the nearest close by that is after somebody else, else the nearest. */
export function rogueTarget(hero: Hero, seen: readonly Enemy[]): Enemy | undefined {
  const nearest = (of: readonly Enemy[]): Enemy | undefined =>
    of.reduce<Enemy | undefined>(
      (a, b) => (a && apart(a, hero) <= apart(b, hero) ? a : b),
      undefined,
    );
  const turned = (f: Enemy): boolean => f.targetSlot >= 0 && f.targetSlot !== hero.slot;
  return nearest(within(hero, seen, LOOKS_AROUND).filter(turned)) ?? nearest(seen);
}

export function rogueSkill(
  hero: Hero,
  foes: readonly Enemy[],
  aim: Enemy | undefined,
  ready: Ready,
): number {
  const { skills } = CLASSES[HeroClass.Rogue];
  const near = (range: number): Enemy[] => within(hero, foes, range);
  const boss = (f: Enemy): boolean => isBoss(f.type);
  const dance = near(skills[4].range);
  if (ready(5) && (dance.some(boss) || dance.length >= 3)) return Button.Skill5;
  if (ready(3) && hero.health * 2 < maxHealth(hero) && near(100).length >= 2) return Button.Skill3;
  const catches = near(skills[1].range).filter((f) => !boss(f) && f.tripPause === 0);
  const strikes = catches.some((f) => f.state === EnemyState.Windup);
  if (ready(2) && (catches.length >= 2 || strikes)) return Button.Skill2;
  const close = near(100);
  if (ready(4) && (close.length >= 3 || close.some((f) => boss(f) || f.elite)))
    return Button.Skill4;
  return ready(1) && aim && apart(hero, aim) <= skills[0].range ? Button.Skill1 : 0;
}

/** In the Soot, and not yet long enough to strike out of it: it waits, and gets away. */
export const lyingLow = (hero: Hero): boolean =>
  hero.heroClass === HeroClass.Rogue &&
  hero.stealthTicks > (CLASSES[hero.heroClass].stealth?.ticks ?? 0) - SOOT_REST;
