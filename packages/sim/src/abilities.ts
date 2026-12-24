/**
 * What the classes do: attacks, skills, cooldowns, potion and the class resource. The numbers are
 * in classes.ts, the rules in docs/specs/warrior.md, cleric.md and ranger.md. The dodge and the
 * course of Stealth move the hero and so live in `moveHero`.
 */
import { Button, type ButtonMask } from "@couch-crawl/protocol";
import { Ailment, cure, dealt } from "./ailments";
import { BOLT_SPEED, MAX_BOLTS, Missile, type Zone } from "./bolts";
import {
  Action,
  GRIT_PER_SWING,
  RESOURCE_MAX,
  STEALTH_TICKS,
  VOLLEY_SPREAD,
  kitOf,
  type ActionValue,
  type Attack,
  type Skill,
} from "./classes";
import {
  armour,
  boltDamage,
  circleSize,
  cooldownOf,
  keenEvery,
  maxHealth,
  mendHeal,
  might,
  mighty,
  netSize,
  swingArc,
  swingReach,
  tauntTicks,
  volleyArrows,
} from "./strength";
import { isBoss } from "./bosses";
import { useDoor } from "./doors";
import { breakContainer } from "./loot";
import { interrupt, nextId, taunt, type Enemy } from "./enemies";
import { HERO_RADIUS, CONTAINER_RADIUS } from "./constants";
import { collide, lineOfSight, type Point, type Room } from "./room";
import type { Hero, World } from "./world";

export const ACTION_TICKS = 12;
export const EARLY_PRESS_TICKS = 20;
export const PUSH_DISTANCE = 96;
export const POTION_HEAL = 40;
export const POTION_COOLDOWN = 1200;

/** Counts the timers down that `moveHero` does not own, and regenerates the class resource. */
export function tickTimers(hero: Hero): void {
  const down = (value: number): number => (value > 0 ? value - 1 : 0);
  hero.attackCooldown = down(hero.attackCooldown);
  hero.potionCooldown = down(hero.potionCooldown);
  hero.slowTicks = down(hero.slowTicks);
  hero.shoutTicks = down(hero.shoutTicks);
  hero.actionTicks = down(hero.actionTicks);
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

  // Whoever is unseen passes doors and leaves them as they are.
  if (pressed & Button.Use && !hidden) useDoor(world, hero);

  if (pressed & Button.Potion) drinkPotion(hero);

  // The newest press wins; of two at once, the lower key.
  const bits = [Button.Skill1, Button.Skill2, Button.Skill3];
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
    hero.attackCooldown = attack.cooldown;
    start(hero, attack.action);
    if (ranged) {
      shoot(world, hero, attack);
      return;
    }
    const reach = swingReach(hero);
    const arc = swingArc(hero);
    const hits = targetsHit(world, hero, reach, arc);
    for (const target of hits)
      damageTarget(target, dealt(hero, mighty(hero, attack.damage)), hero.slot);
    smash(world, hero, reach, arc);
    if (hits.length > 0) hero.resource = Math.min(hero.resource + GRIT_PER_SWING, RESOURCE_MAX);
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
    default:
      return true;
  }
}

function skillIsDue(world: World, hero: Hero): boolean {
  if (hero.queuedSkill === 0) return false;
  const index = hero.queuedSkill - 1;
  const skill = kitOf(hero).skills[index]!;
  if (hero.skillCooldown[index]! >= ACTION_TICKS || hero.resource < skill.cost) return false;
  // With nobody to hear it a Taunt only waits; it must not stop the swinging meanwhile.
  return hasPurpose(world, hero, skill);
}

function start(hero: Hero, action: ActionValue): void {
  hero.action = action;
  hero.actionTicks = ACTION_TICKS;
}

/** `by`: the hero whose doing it is. */
export function heal(hero: Hero, amount: number, by?: Hero): void {
  const health = Math.min(hero.health + amount, maxHealth(hero));
  if (by) by.stats.healing += health - hero.health;
  hero.health = health;
}

/**
 * Nothing happens, and nothing is used up, on cooldown or at full health with nothing to be rid of.
 */
export function drinkPotion(hero: Hero): void {
  const well = hero.health >= maxHealth(hero) && hero.ailment === Ailment.None;
  if (hero.potionCooldown > 0 || well) return;
  cure(hero);
  heal(hero, POTION_HEAL);
  hero.potionCooldown = POTION_COOLDOWN;
}

/**
 * Whom a heal goes to: the hero the player points at if they are hurt or have an ailment, else
 * whoever has lost the largest share of their health, the healer included. Walls do not matter, to keep it easy.
 */
function patient(world: World, healer: Hero, range: number): Hero | undefined {
  const share = (h: Hero): number => h.health / maxHealth(h);
  const hurt = world.heroes.filter(
    (h): h is Hero =>
      h !== undefined &&
      h.health > 0 &&
      (share(h) < 1 || h.ailment !== Ailment.None) &&
      Math.hypot(h.x - healer.x, h.y - healer.y) <= range,
  );
  const chosen = hurt.find((h) => h.slot === healer.queuedTarget);
  if (chosen) return chosen;
  let worst: Hero | undefined;
  for (const h of hurt) if (!worst || share(h) < share(worst)) worst = h;
  return worst;
}

/** The nearest enemy roughly ahead: the net is thrown over it. */
function prey(world: World, hero: Hero, skill: Skill): Enemy | undefined {
  let best: Enemy | undefined;
  let nearest = Infinity;
  for (const enemy of targetsHit(world, hero, skill.range, skill.cos)) {
    const distance = Math.hypot(enemy.x - hero.x, enemy.y - hero.y);
    if (distance < nearest) [best, nearest] = [enemy, distance];
  }
  return best;
}

/** Sends an arrow or a bolt of light along the aim, turned by `turn`. */
function shoot(world: World, hero: Hero, { action, range, damage }: Attack, turn = 0): void {
  if (world.bolts.length >= MAX_BOLTS) return;
  const angle = Math.atan2(hero.aimY, hero.aimX) + turn;
  const light = action === Action.Bolt;
  const keen = keenEvery(hero);
  if (!light) hero.arrows++;
  const double = !light && keen > 0 && hero.arrows % keen === 0;
  world.bolts.push({
    id: nextId(world),
    kind: light ? Missile.Light : Missile.Arrow,
    x: hero.x,
    y: hero.y,
    dx: Math.cos(angle),
    dy: Math.sin(angle),
    ticks: Math.ceil(range / BOLT_SPEED),
    damage: dealt(hero, light ? boltDamage(hero, damage) : mighty(hero, damage)) * (double ? 2 : 1),
    owner: hero.slot,
  });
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
  const skill = kitOf(hero).skills[index]!;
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
      heal(whom, mendHeal(hero), hero);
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
      const arrows = volleyArrows(hero);
      for (let i = 0; i < arrows; i++) {
        shoot(world, hero, skill, (i - (arrows - 1) / 2) * VOLLEY_SPREAD);
      }
      break;
    }
    case Action.Stealth:
      hero.stealthTicks = STEALTH_TICKS;
      break;
    default:
      // Big Sweep, Back Off and Flash: the last two also shove.
      smash(world, hero, skill.range, skill.cos);
      for (const target of targetsHit(world, hero, skill.range, skill.cos)) {
        damageTarget(target, dealt(hero, mighty(hero, skill.damage)), hero.slot);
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

export function damageTarget(target: Enemy, amount: number, by: number): void {
  target.hitBy = by;
  if (target.immune) return;
  target.health = Math.max(target.health - amount, Math.min(target.least, target.health));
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
  const left = amount > 0 ? Math.max(Math.round((amount * (100 - kept)) / 100), 1) : 0;
  const health = Math.max(hero.health - left, 0);
  hero.stats.damageTaken += hero.health - health;
  hero.health = health;
}
