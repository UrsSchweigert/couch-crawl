/**
 * What the classes do: attacks, skills, cooldowns, potion and the class resource. The numbers are
 * in classes.ts, the rules in docs/specs/warrior.md, cleric.md, ranger.md and new-classes.md. The dodge and the
 * course of Stealth move the hero and so live in `moveHero`.
 */
import { Button, HeroClass, type ButtonMask } from "@couch-crawl/protocol";
import { cure, dealt, treatable } from "./ailments";
import { BOLT_SPEED, MAX_BOLTS, Missile, type Bolt, type Zone } from "./bolts";
import {
  Action,
  BEAM_SIDE,
  BRACE_TICKS,
  DANCE_EVERY,
  DANCE_TICKS,
  DAWN_HEAL,
  DAWN_MISSING_PERCENT,
  DAWN_PERCENT,
  GRIT_PER_SWING,
  GUARDIAN_TICKS,
  INSPIRE_TICKS,
  MEND_EVERY,
  MEND_TICKS,
  MOONRISE_RADIUS,
  MOONRISE_TICKS,
  PILLAR_RADIUS,
  PILLAR_TICKS,
  QUICK_COOLDOWN,
  QUICK_TICKS,
  RAIN_RADIUS,
  RAIN_TICKS,
  RESOURCE_MAX,
  SKILLS,
  VOLLEY_ON_ONE,
  VOLLEY_PAIR,
  VOLLEY_SPREAD,
  kitOf,
  type ActionValue,
  type Attack,
  type Skill,
} from "./classes";
import {
  armour,
  blindSide,
  boltDamage,
  circleSize,
  cooldownOf,
  cutsMost,
  keenEvery,
  markOf,
  maxHealth,
  mendAfter,
  mendHeal,
  might,
  mighty,
  moonRadius,
  netSize,
  orbBurst,
  orbDamage,
  shielded,
  skillOf,
  swingArc,
  swingReach,
  tauntTicks,
  tripTicks,
  volleyArrows,
} from "./strength";
import { isBoss } from "./bosses";
import { noKnives } from "./clear";
import { useDoor } from "./doors";
import { breakContainer } from "./loot";
import { interrupt, nextId, taunt, trip, type Enemy } from "./enemies";
import { feltBlow, feltHeal } from "./felt";
import { HERO_RADIUS, CONTAINER_RADIUS } from "./constants";
import { outOfCombat } from "./recovery";
import { stand } from "./revive";
import { collide, lineOfSight, type Point, type Room } from "./room";
import type { Hero, World } from "./world";

export const ACTION_TICKS = 12;
export const EARLY_PRESS_TICKS = 20;
export const PUSH_DISTANCE = 96;
export const POTION_HEAL = 40;
/** Between two potions, and how many a hero has at the start and can carry. */
export const POTION_COOLDOWN = 300;
export const POTIONS_AT_START = 2;
export const POTIONS_MOST = 3;

/** Counts the timers down that `moveHero` does not own, and regenerates the class resource. */
export function tickTimers(hero: Hero): void {
  const down = (value: number): number => (value > 0 ? value - 1 : 0);
  hero.attackCooldown = down(hero.attackCooldown);
  hero.potionCooldown = down(hero.potionCooldown);
  hero.slowTicks = down(hero.slowTicks);
  hero.shoutTicks = down(hero.shoutTicks);
  hero.braceTicks = down(hero.braceTicks);
  hero.inspireTicks = down(hero.inspireTicks);
  hero.guardianTicks = down(hero.guardianTicks);
  hero.actionTicks = down(hero.actionTicks);
  hero.quickTicks = down(hero.quickTicks);
  hero.danceTicks = down(hero.danceTicks);
  hero.ambushTicks = down(hero.ambushTicks);
  if (hero.health <= 0) Object.assign(hero, noKnives());
  // A fall or the stairs have ended it.
  if (hero.action === Action.Everywhere && hero.danceTicks === 0) hero.actionTicks = 0;
  if (hero.actionTicks === 0) hero.action = Action.None;
  hero.invulnTicks = down(hero.invulnTicks);
  hero.queuedTicks = down(hero.queuedTicks);
  if (hero.queuedTicks === 0) hero.queuedSkill = 0;
  for (let i = 0; i < hero.skillCooldown.length; i++) {
    hero.skillCooldown[i] = down(hero.skillCooldown[i]!);
  }
  if (hero.health > 0 && ++hero.resourceTicks >= kitOf(hero).resourceTicks) {
    hero.resourceTicks = 0;
    hero.resource = Math.min(hero.resource + 1, RESOURCE_MAX);
  }
}

/** Potion, skills and basic attack for one tick, after movement and aim. */
export function act(
  world: World,
  hero: Hero,
  input: { buttons: ButtonMask; target?: number },
): void {
  const { buttons } = input;
  const pressed = buttons & ~hero.prevButtons;
  hero.prevButtons = buttons;
  if (hero.health <= 0) {
    hero.attackQueued = false;
    return;
  }
  const hidden = hero.stealthTicks > 0;
  if (hero.danceTicks > 0 && hero.danceTicks % DANCE_EVERY === 0) danceBlow(world, hero);

  // Whoever is unseen passes doors and leaves them as they are.
  if (pressed & Button.Use && !hidden) useDoor(world, hero);

  if (pressed & Button.Potion) drinkPotion(world, hero);

  // The newest press wins; of two at once, the lower key.
  const bits = [Button.Skill1, Button.Skill2, Button.Skill3, Button.Skill4, Button.Skill5];
  const skill = bits.findIndex((bit) => pressed & bit) + 1;
  if (skill > 0) {
    hero.queuedSkill = skill;
    hero.queuedTicks = EARLY_PRESS_TICKS;
    // Whom the player pointed at when pressing, however long the skill has to wait.
    hero.queuedTarget = input.target ?? -1;
  }
  // One press is one attack, even if it comes a little early; held, they go on.
  if (pressed & Button.Attack) hero.attackQueued = true;
  // A new press of an attack has ended Stealth in `moveHero`; one still held from before waits.
  if (hero.actionTicks > 0 || hidden) return;
  if (hero.queuedSkill > 0 && cast(world, hero, hero.queuedSkill - 1)) return;

  // An attack now would still lock the hero when a waiting skill becomes ready, and the
  // press could run out. So the skill goes first.
  if (skillIsDue(world, hero)) return;

  if ((buttons & Button.Attack || hero.attackQueued) && hero.attackCooldown === 0) {
    hero.attackQueued = false;
    const { attack, ranged } = kitOf(hero);
    hero.attackCooldown = hero.quickTicks > 0 ? QUICK_COOLDOWN : attack.cooldown;
    start(hero, attack.action);
    if (ranged) {
      shoot(world, hero, attack);
      return;
    }
    const reach = swingReach(hero);
    const arc = swingArc(hero);
    const hits = nearestOf(hero, targetsHit(world, hero, reach, arc), cutsMost(hero));
    strike(world, hero, hits, attack.damage);
    smash(world, hero, reach, arc);
    const grit = hero.heroClass === HeroClass.Warrior;
    if (grit && hits.length > 0)
      hero.resource = Math.min(hero.resource + GRIT_PER_SWING, RESOURCE_MAX);
  }
}

/** Some skills need somebody to work on. Without, they only wait and cost nothing. */
function hasPurpose(world: World, hero: Hero, skill: Skill): boolean {
  switch (skill.action) {
    case Action.Taunt:
      return targetsHit(world, hero, skill.range, skill.cos).length > 0;
    case Action.Mend:
    case Action.HealingCircle:
      return patient(world, hero, skill.range) !== undefined;
    case Action.Snare:
      return prey(world, hero, skill) !== undefined;
    case Action.Mark:
    case Action.Lunge:
    case Action.Trip:
    case Action.Everywhere:
      return prey(world, hero, skill, false) !== undefined;
    case Action.Beam:
      return inLane(world, hero, skill).some((e) => !e.immune);
    case Action.Pillar:
    case Action.Moonrise:
      return crowd(world, hero, skill, moonOf(hero, skill).radius) !== undefined;
    // Nobody should waste an ultimate, for which one waits so long.
    case Action.ArrowRain:
      return crowd(world, hero, skill, RAIN_RADIUS) !== undefined;
    case Action.Guardian:
      return !outOfCombat(world, hero);
    // Somebody has fallen, or misses a good part of their health: a scratch is no reason.
    case Action.NewDawn:
      return friendsIn(world, hero, skill.range).some(
        (h) => (maxHealth(h) - h.health) * 100 >= maxHealth(h) * DAWN_MISSING_PERCENT,
      );
    default:
      return true;
  }
}

function skillIsDue(world: World, hero: Hero): boolean {
  if (hero.queuedSkill === 0) return false;
  const index = hero.queuedSkill - 1;
  const skill = skillOf(hero, index);
  if (hero.skillCooldown[index]! >= ACTION_TICKS || hero.resource < skill.cost) return false;
  // With nobody to hear it a Taunt only waits; it must not stop the swinging meanwhile.
  return hasPurpose(world, hero, skill);
}

function start(hero: Hero, action: ActionValue): void {
  hero.action = action;
  hero.actionTicks = ACTION_TICKS;
}

/** `by`: the hero whose doing it is. Left out it is one's own, a potion; null: of somebody who has left. */
export function heal(world: World, hero: Hero, amount: number, by?: Hero | null): void {
  const health = Math.min(hero.health + amount, maxHealth(hero));
  if (by) by.stats.healing += health - hero.health;
  if (by !== null) feltHeal(world, (by ?? hero).slot, hero, health - hero.health);
  hero.health = health;
}

/** What a Mend goes on giving, in equal parts of whole points; a fall ends it. */
export function stepMend(world: World, hero: Hero): void {
  if (hero.mendTicks === 0) return;
  if (hero.health <= 0) {
    hero.mendTicks = 0;
    return;
  }
  if (--hero.mendTicks % MEND_EVERY !== 0) return;
  const parts = MEND_TICKS / MEND_EVERY;
  const part = parts - hero.mendTicks / MEND_EVERY;
  const upTo = (n: number): number => Math.floor((hero.mendTotal * n) / parts);
  heal(world, hero, upTo(part) - upTo(part - 1), world.heroes[hero.mendBy] ?? null);
}

/**
 * Nothing happens, and nothing is used up, without one, on cooldown, or at full health with nothing to
 * be rid of.
 */
export function drinkPotion(world: World, hero: Hero): void {
  const well = hero.health >= maxHealth(hero) && !treatable(hero);
  if (hero.potions === 0 || hero.potionCooldown > 0 || well) return;
  hero.potions--;
  cure(hero);
  heal(world, hero, POTION_HEAL);
  hero.potionCooldown = POTION_COOLDOWN;
}

/**
 * Whom a heal goes to: the hero the player points at if they are hurt or can be cured, else
 * whoever has lost the largest share of their health, the healer included. Walls do not matter, to keep it easy.
 */
function patient(world: World, healer: Hero, range: number): Hero | undefined {
  const share = (h: Hero): number => h.health / maxHealth(h);
  const hurt = world.heroes.filter(
    (h): h is Hero =>
      h !== undefined &&
      h.health > 0 &&
      (share(h) < 1 || treatable(h)) &&
      Math.hypot(h.x - healer.x, h.y - healer.y) <= range,
  );
  const chosen = hurt.find((h) => h.slot === healer.queuedTarget);
  if (chosen) return chosen;
  let worst: Hero | undefined;
  for (const h of hurt) if (!worst || share(h) < share(worst)) worst = h;
  return worst;
}

/** The nearest enemy roughly ahead: the net is thrown over it. `immune`: also one that nothing hurts. */
function prey(world: World, hero: Hero, skill: Skill, immune = true): Enemy | undefined {
  let best: Enemy | undefined;
  let nearest = Infinity;
  for (const enemy of targetsHit(world, hero, skill.range, skill.cos)) {
    if (enemy.immune && !immune) continue;
    const distance = Math.hypot(enemy.x - hero.x, enemy.y - hero.y);
    if (distance < nearest) [best, nearest] = [enemy, distance];
  }
  return best;
}

/**
 * Where the arrows rain or the moon shines: on the fiend ahead with the most others around it, the
 * nearest of several.
 */
function crowd(world: World, hero: Hero, skill: Skill, radius: number): Enemy | undefined {
  let best: Enemy | undefined;
  let [most, nearest] = [0, Infinity];
  for (const enemy of targetsHit(world, hero, skill.range, skill.cos)) {
    if (enemy.immune) continue;
    const around = world.enemies.filter(
      (e) => e.health > 0 && Math.hypot(e.x - enemy.x, e.y - enemy.y) <= radius,
    ).length;
    const away = Math.hypot(enemy.x - hero.x, enemy.y - hero.y);
    if (around < most || (around === most && away >= nearest)) continue;
    [best, most, nearest] = [enemy, around, away];
  }
  return best;
}

/** The circle of a Pillar or a Moonrise, and how long it takes to strike. */
const moonOf = (hero: Hero, { action }: Skill): { radius: number; ticks: number } =>
  action === Action.Moonrise
    ? { radius: moonRadius(hero, MOONRISE_RADIUS), ticks: MOONRISE_TICKS }
    : { radius: moonRadius(hero, PILLAR_RADIUS), ticks: PILLAR_TICKS };

/** Everybody whom a Beam along the aim touches before a wall stops it. */
function inLane(world: World, hero: Hero, { range }: Skill): Enemy[] {
  const { room } = world;
  return world.enemies.filter((enemy) => {
    const [dx, dy] = [enemy.x - hero.x, enemy.y - hero.y];
    const along = dx * hero.aimX + dy * hero.aimY;
    if (enemy.health <= 0 || along < -enemy.radius || along > range + enemy.radius) return false;
    if (Math.abs(dx * hero.aimY - dy * hero.aimX) > BEAM_SIDE + enemy.radius) return false;
    const reached = Math.min(Math.max(along, 0), range);
    const at = { x: hero.x + hero.aimX * reached, y: hero.y + hero.aimY * reached };
    return lineOfSight(room, hero, at) && lineOfSight(room, hero, enemy);
  });
}

/** The nearest `most` of them; whoever cannot be hurt takes nobody's place. */
function nearestOf(hero: Hero, targets: Enemy[], most: number): Enemy[] {
  if (targets.length <= most) return targets;
  const away = (e: Enemy): number => Math.hypot(e.x - hero.x, e.y - hero.y);
  return targets
    .sort((a, b) => Number(a.immune) - Number(b.immune) || away(a) - away(b) || a.id - b.id)
    .slice(0, most);
}

/** A blow by hand on each of them, with what a Rogue adds from the blind side and out of the Soot. */
function strike(world: World, hero: Hero, targets: readonly Enemy[], damage: number): void {
  const times = hero.ambushTicks > 0 ? 2 : 1;
  for (const target of targets) {
    const amount = dealt(hero, mighty(hero, damage, blindSide(hero, target)));
    damageTarget(world, target, amount * times, hero.slot);
  }
  if (targets.some((target) => !target.immune)) hero.ambushTicks = 0;
}

/** One blow of Everywhere at Once: each goes to the next one within reach, and round again. */
function danceBlow(world: World, hero: Hero): void {
  const skill = skillOf(hero, 4);
  const away = (e: Enemy): number => Math.hypot(e.x - hero.x, e.y - hero.y);
  const all = targetsHit(world, hero, skill.range, skill.cos)
    .filter((e) => !e.immune)
    .sort((a, b) => away(a) - away(b) || a.id - b.id);
  const blow = (DANCE_TICKS - hero.danceTicks) / DANCE_EVERY;
  if (all.length > 0) strike(world, hero, [all[blow % all.length]!], skill.damage);
}

/** Everybody within reach, standing or not, the hero included; walls do not matter. */
const friendsIn = (world: World, hero: Hero, range: number): Hero[] =>
  world.heroes.filter(
    (h): h is Hero => h !== undefined && Math.hypot(h.x - hero.x, h.y - hero.y) <= range,
  );

/** Whom a Guardian covers in this tick; it goes with the Warrior, and ends when they fall. */
export function stepGuard(world: World): void {
  for (const hero of world.heroes) {
    if (!hero) continue;
    hero.guarded = false;
    if (hero.health <= 0) hero.guardianTicks = 0;
  }
  const reach = SKILLS[4].range;
  for (const hero of world.heroes) {
    if (hero && hero.guardianTicks > 0) {
      for (const friend of friendsIn(world, hero, reach)) friend.guarded = friend.health > 0;
    }
  }
}

/** What abilities are doing for a hero, for all to see: bits that are sent to everybody. */
export const Aid = { Brace: 1, Inspire: 2, Guarded: 4, Guardian: 8 } as const;
export const aidOf = (hero: Hero): number =>
  hero.health <= 0
    ? 0
    : (hero.braceTicks > 0 ? Aid.Brace : 0) |
      (hero.inspireTicks > 0 ? Aid.Inspire : 0) |
      (hero.guarded ? Aid.Guarded : 0) |
      (hero.guardianTicks > 0 ? Aid.Guardian : 0);

/** Left of what the hero's own fourth ability and ultimate do to themselves; 0 where they do nothing. */
export function runningOf(hero: Hero): [fourth: number, ultimate: number] {
  const { Cleric, Rogue } = HeroClass;
  const fourth = { [Cleric]: hero.inspireTicks, [Rogue]: hero.quickTicks }[
    hero.heroClass as number
  ];
  // Another Cleric's is not the own.
  const own = hero.skillCooldown[3]! > 0 ? (fourth ?? hero.braceTicks) : 0;
  return [own, hero.heroClass === Rogue ? hero.danceTicks : hero.guardianTicks];
}

const KINDS: Partial<Record<ActionValue, Bolt["kind"]>> = {
  [Action.Bolt]: Missile.Light,
  [Action.FireArrow]: Missile.FireArrow,
  [Action.Orb]: Missile.Orb,
};

/** Sends an arrow, an orb or a bolt of light along the aim, turned by `turn`. */
function shoot(world: World, hero: Hero, { action, range, damage }: Attack, turn = 0): void {
  if (world.bolts.length >= MAX_BOLTS) return;
  const angle = Math.atan2(hero.aimY, hero.aimX) + turn;
  const light = action === Action.Bolt;
  const fire = action === Action.FireArrow;
  const keen = keenEvery(hero);
  // The burning arrow is none of those that a boon counts.
  const orb = action === Action.Orb;
  const plain = !light && !fire && !orb;
  if (plain) hero.arrows++;
  const double = plain && keen > 0 && hero.arrows % keen === 0;
  const own = light ? boltDamage : orb ? orbDamage : mighty;
  const each = dealt(hero, own(hero, damage));
  world.bolts.push({
    id: nextId(world),
    kind: KINDS[action] ?? Missile.Arrow,
    x: hero.x,
    y: hero.y,
    dx: Math.cos(angle),
    dy: Math.sin(angle),
    ticks: Math.ceil(range / BOLT_SPEED),
    damage: each * (double ? 2 : 1),
    owner: hero.slot,
    ...(fire ? { burn: each } : {}),
    ...(orb ? { burst: orbBurst(hero) } : {}),
  });
}

/**
 * Where the arrows of a Volley go, as angles from the aim: one to each fiend in front, the nearest
 * first, then round again up to `VOLLEY_ON_ONE` each. The rest flies past them, in the outer places of
 * a fan; with nobody there that is all of it.
 */
function volleyTurns(world: World, hero: Hero, skill: Skill): number[] {
  const arrows = volleyArrows(hero);
  const aim = Math.atan2(hero.aimY, hero.aimX);
  const away = (e: Enemy): number => Math.hypot(e.x - hero.x, e.y - hero.y);
  const fiends = targetsHit(world, hero, skill.range, skill.cos)
    .filter((e) => !e.immune && away(e) > 0)
    .sort((a, b) => away(a) - away(b) || a.id - b.id)
    .slice(0, arrows);
  const aimed = Math.min(arrows, fiends.length * VOLLEY_ON_ONE);
  const turns = Array.from({ length: aimed }, (_, i) => {
    const { x, y } = fiends[i % fiends.length]!;
    const round = Math.floor(i / fiends.length);
    // The second a little to one side, the third to the other, so that one sees them all.
    const aside = round === 0 ? 0 : round % 2 === 1 ? VOLLEY_PAIR : -VOLLEY_PAIR;
    return Math.atan2(y - hero.y, x - hero.x) - aim + aside;
  });
  const fan = Array.from({ length: arrows }, (_, i) => (i - (arrows - 1) / 2) * VOLLEY_SPREAD);
  fan.sort((a, b) => Math.abs(b) - Math.abs(a));
  // From one side to the other.
  return [...turns, ...fan.slice(0, arrows - aimed).sort((a, b) => a - b)];
}

function lay(world: World, hero: Hero, kind: Zone["kind"], at: Point): void {
  const { radius, ticks } = kind === Missile.Circle ? circleSize(hero) : netSize(hero);
  world.zones.push({
    id: nextId(world),
    kind,
    x: at.x,
    y: at.y,
    ticks,
    total: ticks,
    radius,
    might: might(hero),
    owner: hero.slot,
  });
}

/** True when the skill went off. */
function cast(world: World, hero: Hero, index: number): boolean {
  const skill = skillOf(hero, index);
  if (hero.skillCooldown[index]! > 0 || hero.resource < skill.cost) return false;
  if (!hasPurpose(world, hero, skill)) return false;
  switch (skill.action) {
    case Action.Taunt:
      for (const target of targetsHit(world, hero, skill.range, skill.cos)) {
        taunt(target, hero.slot, tauntTicks(hero));
      }
      hero.shoutTicks = tauntTicks(hero);
      break;
    case Action.Mend: {
      const whom = patient(world, hero, skill.range)!;
      heal(world, whom, mendHeal(hero), hero);
      // A new one takes the place of what is left of the last: it does not add up.
      Object.assign(whom, { mendTicks: MEND_TICKS, mendTotal: mendAfter(hero), mendBy: hero.slot });
      cure(whom);
      break;
    }
    case Action.HealingCircle:
      lay(world, hero, Missile.Circle, patient(world, hero, skill.range)!);
      break;
    case Action.Snare:
      lay(world, hero, Missile.Net, prey(world, hero, skill)!);
      break;
    case Action.Volley: {
      for (const turn of volleyTurns(world, hero, skill)) shoot(world, hero, skill, turn);
      break;
    }
    case Action.Stealth:
    case Action.Soot:
      hero.stealthTicks = kitOf(hero).stealth?.ticks ?? 0;
      break;
    case Action.FireArrow:
      shoot(world, hero, skill);
      break;
    case Action.Brace:
      hero.braceTicks = BRACE_TICKS;
      break;
    case Action.Inspire:
      for (const friend of friendsIn(world, hero, skill.range)) {
        if (friend.health > 0) friend.inspireTicks = INSPIRE_TICKS;
      }
      break;
    case Action.Guardian:
      for (const target of targetsHit(world, hero, skill.range, skill.cos)) {
        taunt(target, hero.slot, GUARDIAN_TICKS);
      }
      hero.guardianTicks = GUARDIAN_TICKS;
      break;
    case Action.NewDawn:
      for (const friend of friendsIn(world, hero, skill.range)) {
        if (friend.health > 0) heal(world, friend, mighty(hero, DAWN_HEAL), hero);
        else {
          stand(friend, Math.round((maxHealth(friend) * DAWN_PERCENT) / 100));
          world.revives++;
          hero.stats.revives++;
        }
      }
      break;
    case Action.ArrowRain: {
      const { x, y } = crowd(world, hero, skill, RAIN_RADIUS)!;
      world.zones.push({
        ...{ id: nextId(world), kind: Missile.Rain, x, y, ticks: RAIN_TICKS, total: RAIN_TICKS },
        ...{ radius: RAIN_RADIUS, might: dealt(hero, might(hero)), owner: hero.slot },
      });
      break;
    }
    case Action.Pillar:
    case Action.Moonrise: {
      const { radius, ticks } = moonOf(hero, skill);
      const { x, y } = crowd(world, hero, skill, radius)!;
      world.zones.push({
        ...{ id: nextId(world), kind: Missile.Pillar, x, y, ticks, total: ticks, radius },
        ...{ might: dealt(hero, might(hero)), owner: hero.slot, damage: skill.damage },
      });
      break;
    }
    case Action.Beam:
      for (const target of inLane(world, hero, skill)) {
        damageTarget(world, target, dealt(hero, mighty(hero, skill.damage)), hero.slot);
      }
      break;
    case Action.Mark: {
      const { percent, ticks } = markOf(hero);
      const target = prey(world, hero, skill, false)!;
      target.markPercent = Math.max(target.markPercent, percent);
      target.markTicks = Math.max(target.markTicks, ticks);
      break;
    }
    case Action.Lunge:
      strike(world, hero, [prey(world, hero, skill, false)!], skill.damage);
      break;
    case Action.Trip: {
      const targets = targetsHit(world, hero, skill.range, skill.cos);
      strike(world, hero, targets, skill.damage);
      for (const target of targets) if (target.health > 0) trip(target, tripTicks(hero));
      smash(world, hero, skill.range, skill.cos);
      break;
    }
    case Action.QuickHands:
      hero.quickTicks = QUICK_TICKS;
      break;
    case Action.Everywhere:
      hero.danceTicks = DANCE_TICKS;
      hero.invulnTicks = Math.max(hero.invulnTicks, DANCE_TICKS);
      danceBlow(world, hero);
      break;
    default:
      // Big Sweep, Back Off, Flash and Tide: all but the first also shove.
      smash(world, hero, skill.range, skill.cos);
      for (const target of targetsHit(world, hero, skill.range, skill.cos)) {
        damageTarget(world, target, dealt(hero, mighty(hero, skill.damage)), hero.slot);
        if (skill.action !== Action.BigSweep && target.health > 0) {
          interrupt(target);
          push(world.room, hero, target);
        }
      }
  }
  hero.resource -= skill.cost;
  hero.skillCooldown[index] = cooldownOf(hero, skill.cooldown);
  hero.queuedSkill = 0;
  hero.queuedTicks = 0;
  start(hero, skill.action);
  // So everybody sees her at it, and she starts nothing else.
  if (hero.danceTicks > 0) hero.actionTicks = hero.danceTicks;
  return true;
}

/** Barrels and crates in the arc of an attack break. */
function smash(world: World, hero: Hero, range: number, cos: number): void {
  world.room.containers.forEach((container, i) => {
    const dx = container.x - hero.x;
    const dy = container.y - hero.y;
    const distance = Math.hypot(dx, dy);
    if (distance > range + CONTAINER_RADIUS || !lineOfSight(world.room, hero, container)) return;
    const facing = (dx * hero.aimX + dy * hero.aimY) / (distance || 1) >= cos - 1e-9;
    if (facing || distance <= HERO_RADIUS + CONTAINER_RADIUS) breakContainer(world, i, hero);
  });
}

/** Living targets in an arc around the aim; very close ones count whatever the angle. */
function targetsHit(world: World, hero: Hero, range: number, cos: number): Enemy[] {
  return world.enemies.filter((target) => {
    if (target.health <= 0 || !lineOfSight(world.room, hero, target)) return false;
    const dx = target.x - hero.x;
    const dy = target.y - hero.y;
    const distance = Math.hypot(dx, dy);
    if (distance > range + target.radius) return false;
    if (distance <= HERO_RADIUS + target.radius) return true;
    return (dx * hero.aimX + dy * hero.aimY) / distance >= cos - 1e-9;
  });
}

export function damageTarget(world: World, target: Enemy, amount: number, by: number): void {
  target.hitBy = by;
  if (target.immune) return;
  // A Battlemage's mark counts for everybody.
  const more = target.markTicks > 0 ? target.markPercent : 0;
  const blow = more ? Math.round((amount * (100 + more)) / 100) : amount;
  const health = Math.max(target.health - blow, Math.min(target.least, target.health));
  if (health < target.health) feltBlow(world, by, target, blow);
  target.health = health;
}

/** In steps shorter than the smallest radius, so a wall stops the push. */
function push(room: Room, hero: Hero, target: Enemy): void {
  if (isBoss(target.type)) return;
  const dx = target.x - hero.x;
  const dy = target.y - hero.y;
  const distance = Math.hypot(dx, dy);
  const ux = distance > 0 ? dx / distance : hero.aimX;
  const uy = distance > 0 ? dy / distance : hero.aimY;
  const steps = Math.ceil(PUSH_DISTANCE / 8);
  for (let i = 0; i < steps; i++) {
    const x = target.x + (ux * PUSH_DISTANCE) / steps;
    const y = target.y + (uy * PUSH_DISTANCE) / steps;
    const at = collide(room, x, y, target.radius);
    target.x = at.x;
    target.y = at.y;
  }
}

/** The one way heroes take damage. */
export function damageHero(hero: Hero, amount: number): void {
  if (hero.invulnTicks > 0) return;
  const kept = armour(hero, hero.shoutTicks > 0);
  // Whatever protects, a hit is felt.
  let left = amount > 0 ? Math.max(Math.round((amount * (100 - kept)) / 100), 1) : 0;
  const mana = shielded(hero, left);
  hero.resource -= mana;
  left -= mana;
  const health = Math.max(hero.health - left, 0);
  hero.stats.damageTaken += hero.health - health;
  hero.health = health;
}
