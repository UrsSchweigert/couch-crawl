/**
 * The Warrior: actions, cooldowns and Grit. Numbers and rules are in
 * docs/specs/warrior.md. The dodge moves the hero and so lives in `moveHero`.
 */
import { Button, type ButtonMask } from "@couch-crawl/protocol";
import { useDoor } from "./doors";
import { breakContainer } from "./loot";
import { interrupt, type Enemy } from "./enemies";
import { HERO_MAX_HEALTH, HERO_RADIUS, CONTAINER_RADIUS } from "./constants";
import { collide, lineOfSight, type Room } from "./room";
import type { Hero, World } from "./world";

export const Action = {
  None: 0,
  Swing: 1,
  BigSweep: 2,
  BackOff: 3,
  PepTalk: 4,
  Dodge: 5,
} as const;
export type ActionValue = (typeof Action)[keyof typeof Action];

export const GRIT_MAX = 100;
export const GRIT_REGEN_TICKS = 12;
export const GRIT_PER_SWING = 8;
export const ACTION_TICKS = 12;
export const EARLY_PRESS_TICKS = 20;

export const SWING = { damage: 12, range: 56, cos: 0.5, cooldown: 30 } as const;
/** Skills 1 to 3. */
export const SKILLS = [
  { action: Action.BigSweep, range: 80, cos: -1, damage: 30, cost: 35, cooldown: 240 },
  { action: Action.BackOff, range: 96, cos: 0, damage: 10, cost: 25, cooldown: 360 },
  { action: Action.PepTalk, range: 160, cos: -1, damage: 0, cost: 50, cooldown: 720 },
] as const;
export const PUSH_DISTANCE = 96;
export const PEP_HEAL = 25;
export const PEP_LIMIT_TICKS = 180;
export const POTION_HEAL = 40;
export const POTION_COOLDOWN = 1200;

/** Counts the timers down that `moveHero` does not own, and regenerates Grit. */
export function tickTimers(hero: Hero): void {
  const down = (value: number): number => (value > 0 ? value - 1 : 0);
  hero.attackCooldown = down(hero.attackCooldown);
  hero.potionCooldown = down(hero.potionCooldown);
  hero.actionTicks = down(hero.actionTicks);
  if (hero.actionTicks === 0) hero.action = Action.None;
  hero.pepTicks = down(hero.pepTicks);
  hero.invulnTicks = down(hero.invulnTicks);
  hero.queuedTicks = down(hero.queuedTicks);
  if (hero.queuedTicks === 0) hero.queuedSkill = 0;
  for (let i = 0; i < hero.skillCooldown.length; i++) {
    hero.skillCooldown[i] = down(hero.skillCooldown[i]!);
  }
  if (hero.health > 0 && ++hero.gritRegenTicks >= GRIT_REGEN_TICKS) {
    hero.gritRegenTicks = 0;
    hero.grit = Math.min(hero.grit + 1, GRIT_MAX);
  }
}

/** Potion, skills and Swing for one tick, after movement and aim. */
export function act(world: World, hero: Hero, buttons: ButtonMask): void {
  const pressed = buttons & ~hero.prevButtons;
  hero.prevButtons = buttons;
  if (hero.health <= 0) return;

  if (pressed & Button.Use) useDoor(world, hero);

  if (pressed & Button.Potion) drinkPotion(hero);

  // The newest press wins; of two at once, the lower key.
  const bits = [Button.Skill1, Button.Skill2, Button.Skill3];
  const skill = bits.findIndex((bit) => pressed & bit) + 1;
  if (skill > 0) {
    hero.queuedSkill = skill;
    hero.queuedTicks = EARLY_PRESS_TICKS;
  }
  if (hero.actionTicks > 0) return;
  if (hero.queuedSkill > 0 && cast(world, hero, hero.queuedSkill - 1)) return;

  // A Swing now would still lock the hero when a waiting skill becomes ready, and the
  // press could run out. So the skill goes first.
  if (skillIsDue(hero)) return;

  if (buttons & Button.Attack && hero.attackCooldown === 0) {
    hero.attackCooldown = SWING.cooldown;
    start(hero, Action.Swing);
    const hits = targetsHit(world, hero, SWING.range, SWING.cos);
    for (const target of hits) damageTarget(target, SWING.damage);
    smash(world, hero, SWING.range, SWING.cos);
    if (hits.length > 0) hero.grit = Math.min(hero.grit + GRIT_PER_SWING, GRIT_MAX);
  }
}

function skillIsDue(hero: Hero): boolean {
  if (hero.queuedSkill === 0) return false;
  const index = hero.queuedSkill - 1;
  const skill = SKILLS[index]!;
  // Pep Talk can wait for somebody to be hurt; it must not stop the swinging meanwhile.
  if (skill.action === Action.PepTalk) return false;
  return hero.skillCooldown[index]! < ACTION_TICKS && hero.grit >= skill.cost;
}

function start(hero: Hero, action: ActionValue): void {
  hero.action = action;
  hero.actionTicks = ACTION_TICKS;
}

function heal(hero: Hero, amount: number): void {
  hero.health = Math.min(hero.health + amount, HERO_MAX_HEALTH);
}

/** Nothing happens, and nothing is used up, on cooldown or at full health. */
export function drinkPotion(hero: Hero): void {
  if (hero.potionCooldown > 0 || hero.health >= HERO_MAX_HEALTH) return;
  heal(hero, POTION_HEAL);
  hero.potionCooldown = POTION_COOLDOWN;
}

/** True when the skill went off. */
function cast(world: World, hero: Hero, index: number): boolean {
  const skill = SKILLS[index]!;
  if (hero.skillCooldown[index]! > 0 || hero.grit < skill.cost) return false;
  if (skill.action === Action.PepTalk) {
    const hurt = world.heroes.filter(
      (other): other is Hero =>
        other !== undefined &&
        other.health > 0 &&
        other.health < HERO_MAX_HEALTH &&
        other.pepTicks === 0 &&
        Math.hypot(other.x - hero.x, other.y - hero.y) <= skill.range,
    );
    if (hurt.length === 0) return false;
    for (const other of hurt) {
      heal(other, PEP_HEAL);
      other.pepTicks = PEP_LIMIT_TICKS;
    }
  } else {
    smash(world, hero, skill.range, skill.cos);
    for (const target of targetsHit(world, hero, skill.range, skill.cos)) {
      damageTarget(target, skill.damage);
      if (skill.action === Action.BackOff && target.health > 0) {
        interrupt(target);
        push(world.room, hero, target);
      }
    }
  }
  hero.grit -= skill.cost;
  hero.skillCooldown[index] = skill.cooldown;
  hero.queuedSkill = 0;
  hero.queuedTicks = 0;
  start(hero, skill.action);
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
    if (facing || distance <= HERO_RADIUS + CONTAINER_RADIUS) breakContainer(world, i);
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

function damageTarget(target: Enemy, amount: number): void {
  target.health = Math.max(target.health - amount, 0);
}

/** In steps shorter than the smallest radius, so a wall stops the push. */
function push(room: Room, hero: Hero, target: Enemy): void {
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
  hero.health = Math.max(hero.health - amount, 0);
}
