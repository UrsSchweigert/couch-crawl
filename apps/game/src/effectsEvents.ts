/**
 * Which effects are due, from what changed between two frames. Like soundEvents.ts it reads
 * only what a client knows in local and in online play. No DOM or Phaser imports.
 */
import { HeroClass } from "@couch-crawl/protocol";
import {
  Action,
  BELL_RADIUS,
  CLASSES,
  DANCE_EVERY,
  ENEMY_KINDS,
  EnemyState,
  EnemyType,
  HAMMER_RADIUS,
  MOONRISE_RADIUS,
  Missile,
  PILLAR_TICKS,
  QUICK_TICKS,
  SHOT_RADIUS,
  SKILLS,
  TICK_SECONDS,
  TrapPhase,
} from "@couch-crawl/sim";
import { HitFinder, type Impact, edge, open, radiusOf } from "./effectsHits";
import { type WeaponColors, weaponColors } from "./weaponColors";

export interface EffectHero {
  slot: number;
  x: number;
  y: number;
  aimX: number;
  aimY: number;
  action: number;
  health: number;
  /** 0 to 1, for a downed hero. */
  revive: number;
  /** Full health; left out, no hit counts as a heavy one. */
  most?: number;
  /** In Stealth. */
  hidden?: boolean;
  /** How weapon and armour look, 0 to 2. */
  looks?: readonly [weapon: number, armour: number];
}

export interface EffectEnemy {
  id: number;
  type: number;
  x: number;
  y: number;
  facing: number;
  health: number;
  state: number;
  /** A burning arrow has set it on fire. */
  burning?: boolean;
  /** Its own `EnemyType` if it is a boss: `type` is then the fiend it moves like. */
  boss?: number;
}

export interface EffectShot {
  id: number;
  x: number;
  y: number;
  fuse: number;
  radius?: number;
  /** The `EnemyType` of the boss who threw it, where several fight together (throwers.ts). */
  by?: number | undefined;
}

/** What heroes send out and what lies on the floor. */
export interface EffectMissile {
  id: number;
  kind: number;
  x: number;
  y: number;
  angle: number;
  radius: number;
  /** Light and arrows: the look of the weapon they come from. */
  look?: number;
}

interface Place {
  x: number;
  y: number;
}

export interface EffectFrame {
  /** Anything that differs between floors, such as `room.walls`: a new floor is silent. */
  floor: unknown;
  ownSlot: number | undefined;
  heroes: readonly EffectHero[];
  enemies: readonly EffectEnemy[];
  shots: readonly EffectShot[];
  /** The Supper bell, which is no shot of these. */
  bell?: (Place & { id: number; fuse: number }) | undefined;
  over: boolean;
  /** The types of this floor's bosses, asleep or not: what they throw is made ready. */
  bossesHere?: readonly number[] | undefined;
  /** Of the run: the colours of its fiends. Left out: the Crypt. */
  place?: number;
  missiles?: readonly EffectMissile[];
  /** Always the same traps and containers in the same order. */
  traps?: readonly (Place & { phase: number })[];
  containers?: readonly Place[];
  broken?: ReadonlySet<number>;
  /** Whether there is a wall. */
  solid?: (x: number, y: number) => boolean;
}

export type EffectKind =
  | "swing"
  | "sweep"
  | "backOff"
  | "taunt"
  | "dodge"
  | "dodgeTrail"
  | "potion"
  | "soothed"
  | "bolt"
  | "mend"
  | "circle"
  | "flash"
  | "shot"
  | "volley"
  | "snare"
  | "stealth"
  // The fourth abilities and the ultimates.
  | "brace"
  | "guardian"
  | "inspire"
  | "newDawn"
  | "fireArrow"
  | "arrowRain"
  // The Battlemage.
  | "orb"
  | "orbTrail"
  | "orbBursts"
  | "moonCast"
  | "moonLaid"
  | "moonFalls"
  | "tide"
  | "beam"
  | "mark"
  | "moonlit"
  // The Rogue.
  | "twinCut"
  | "lunge"
  | "trip"
  | "soot"
  | "quickHands"
  | "quickTrail"
  | "everywhere"
  | "afterImage"
  | "stab"
  | "tripped"
  | "hurt"
  | "downed"
  | "reviving"
  | "revived"
  | "spawn"
  | "hit"
  | "death"
  | "swipe"
  | "spit"
  | "burst"
  | "scrape"
  | "chargeTrail"
  | "chargeEnd"
  // Where a hero's blow or missile lands.
  | "cut"
  | "crush"
  | "shove"
  | "burn"
  | "zap"
  | "pierce"
  | "ignite"
  | "wall"
  | "fizzle"
  | "taunted"
  // What goes from one to another, and what arrives.
  | "stream"
  | "mended"
  | "circleLaid"
  | "circleMotes"
  | "netLands"
  | "patchLands"
  | "arrowTrail"
  | "emberTrail"
  | "flames"
  | "rainBegins"
  | "rainFalls"
  | "dodgeEnd"
  | "appear"
  // Bosses.
  | "gather"
  | "slam"
  | "hammer"
  | "wake"
  | "bellLands"
  | "shieldBreak"
  | "bossDeath"
  // The room.
  | "trapClick"
  | "trapStrike"
  | "smash";

export interface Effect {
  kind: EffectKind;
  x: number;
  y: number;
  /** World direction: the aim, the facing or the way of movement. */
  angle: number;
  /** For hero effects. */
  slot: number;
  /** For what concerns a fiend: the `EnemyType`; for a missile or what it leaves: the `Missile`. */
  type: number;
  /** The own hero's effects are drawn at full strength and never dropped first. */
  own: boolean;
  /** The boss it comes from or hits, as its own `EnemyType`. */
  boss?: number;
  /** What it covers on the floor. */
  radius?: number;
  /** A heavy hit on a hero. */
  big?: boolean;
  /** Of the weapon it is done with; without, a plain one's or none's. */
  weapon?: WeaponColors;
  /** A blow on a fiend that looks at somebody else. */
  blind?: boolean;
  /** Where a stream, a ray or a leap ends. */
  to?: Place;
}

/** Milliseconds between two puffs of anything that goes on: trails, scraping, reviving. */
export const TRAIL_MS = 50;
const SLOW_MS = 130;
/** Health that comes back by itself arrives in ones; two at most in one snapshot. */
const REGEN_GAIN = 2;
/** A healing circle and what a Mend goes on giving come a little at a time, a Mend or a potion much. */
const CIRCLE_GAIN = 12;
/** What an ability looks like as it starts; the dodge has a way of its own. */
const ACTIONS: Record<number, EffectKind> = {
  [Action.Swing]: "swing",
  [Action.BigSweep]: "sweep",
  [Action.BackOff]: "backOff",
  [Action.Taunt]: "taunt",
  [Action.Bolt]: "bolt",
  [Action.Mend]: "mend",
  [Action.HealingCircle]: "circle",
  [Action.Flash]: "flash",
  [Action.Shot]: "shot",
  [Action.Volley]: "volley",
  [Action.Snare]: "snare",
  [Action.Stealth]: "stealth",
  [Action.Brace]: "brace",
  [Action.Guardian]: "guardian",
  [Action.Inspire]: "inspire",
  [Action.NewDawn]: "newDawn",
  [Action.FireArrow]: "fireArrow",
  [Action.ArrowRain]: "arrowRain",
  [Action.Orb]: "orb",
  [Action.Pillar]: "moonCast",
  [Action.Tide]: "tide",
  [Action.Beam]: "beam",
  [Action.Mark]: "mark",
  [Action.Moonrise]: "moonCast",
  [Action.TwinCut]: "twinCut",
  [Action.Lunge]: "lunge",
  [Action.Trip]: "trip",
  [Action.Soot]: "soot",
  [Action.QuickHands]: "quickHands",
  [Action.Everywhere]: "everywhere",
};
/** What flies and ends where it hits. */
const FLYING: readonly number[] = [Missile.Arrow, Missile.Light, Missile.FireArrow, Missile.Orb];
/** Moonlight this wide is a Moonrise: a Pillar never gets there, whatever its upgrades. */
const WIDE_MOON = MOONRISE_RADIUS;
/** Who laid what lies on the floor, and what it looks like when it comes; a patch is a boss's. */
const LAID: Record<number, { action: number; kind: EffectKind }> = {
  [Missile.Circle]: { action: Action.HealingCircle, kind: "circleLaid" },
  [Missile.Net]: { action: Action.Snare, kind: "netLands" },
  [Missile.Rain]: { action: Action.ArrowRain, kind: "rainBegins" },
};
/** A shot gone with more fuse than this left only went out of view. */
export const BURST_FUSE = 10;
/** A shot this wide comes down around the boss itself. */
export const SLAM_RADIUS = 90;
/** The share of a hero's health that makes a hit a heavy one. */
const HEAVY = 0.15;
/** Online others are drawn this much later than the own health, at most. */
const LATE_MS = 250;
/** The server sends each player only so many missiles, the nearest ones. */
const SENT = 16;
/** A Taunt is heard this far, and a Guardian calls the fiends from as far as it covers friends. */
const CALLS_FROM: Record<number, number> = {
  [Action.Taunt]: SKILLS[2].range,
  [Action.Guardian]: SKILLS[4].range,
};

/** Where a shot was sent from: the boss, the nearest Puffcap, or straight above it. */
export function spitter(frame: EffectFrame, shot: EffectShot): Place {
  const boss = frame.enemies.find((e) =>
    shot.by ? e.boss === shot.by : e.boss && e.state === EnemyState.Cast,
  );
  if (boss) return { x: boss.x, y: boss.y };
  let best: Place = { x: shot.x, y: shot.y };
  let nearest = 320;
  for (const enemy of frame.enemies) {
    if (enemy.type !== EnemyType.Puffcap || enemy.boss) continue;
    const distance = Math.hypot(enemy.x - shot.x, enemy.y - shot.y);
    if (distance >= nearest) continue;
    nearest = distance;
    best = { x: enemy.x, y: enemy.y };
  }
  return best;
}

/** The Battlemage's ray, and the Rogue's leap and dance. */
const BEAM = CLASSES[HeroClass.Battlemage].skills[2];
const LUNGE = CLASSES[HeroClass.Rogue].skills[0];
const DANCE = CLASSES[HeroClass.Rogue].skills[4];
/** Steps in which a ray is followed to the wall that ends it. */
const RAY_STEP = 10;
/** Milliseconds from one blow of the dance to the next. */
const DANCE_MS = DANCE_EVERY * TICK_SECONDS * 1000;
/** So many others' after-images are drawn beside the own hero's, of the nearest Rogues. */
const OTHERS_IMAGES = 2;
/** Moonlight gone sooner than this after it was first seen has only left the view. */
const MOON_MS = PILLAR_TICKS * TICK_SECONDS * 1000 * 0.6;

/** The fiend a leap goes to: the nearest in reach of the aim. */
export function leapTo(
  { x, y, aimX, aimY }: Pick<EffectHero, "x" | "y" | "aimX" | "aimY">,
  enemies: readonly EffectEnemy[],
): EffectEnemy | undefined {
  let best: EffectEnemy | undefined;
  let nearest = Infinity;
  for (const e of enemies) {
    const [dx, dy] = [e.x - x, e.y - y];
    const away = Math.hypot(dx, dy);
    if (away >= nearest || away > LUNGE.range + radiusOf(e) + 20 || !open(e)) continue;
    if (away > 1 && (dx * aimX + dy * aimY) / away < LUNGE.cos - 0.1) continue;
    [best, nearest] = [e, away];
  }
  return best;
}

/** Whether a fiend looks away from a hero, which is what the page can see of a blind side. */
function looksAway(enemy: EffectEnemy, hero: Place): boolean {
  const to = Math.atan2(hero.y - enemy.y, hero.x - enemy.x);
  return Math.cos(enemy.facing - to) < 0.6;
}

export class EffectWatcher {
  /** By slot: since when somebody is everywhere at once, and how many blows have been shown. */
  /** Until when Quick Hands last, by slot, from when they were seen to begin. */
  private readonly quick = new Map<number, number>();
  private readonly dances = new Map<number, { from: number; shown: number }>();
  /** By missile id: when moonlight on the floor was first seen. */
  private readonly moons = new Map<number, number>();
  private last: EffectFrame | undefined;
  /** By enemy id: the tick the running windup was first seen. */
  private windups = new Map<number, number>();
  private readonly hits = new HitFinder();
  /** By slot: when a hero got much health with no healer in sight. */
  private readonly gains = new Map<number, number>();
  private trailAt = -Infinity;
  private slowAt = -Infinity;

  /**
   * Call once per drawn frame. `tick` is the game's (it stands still while paused), `now` is
   * in milliseconds. The first frame of a floor only sets the baseline. Frames are copied,
   * so the caller may pass live objects of the world.
   */
  watch(frame: EffectFrame, tick: number, now: number): Effect[] {
    const before = this.last;
    this.last = {
      ...frame,
      heroes: frame.heroes.map((h) => ({ ...h })),
      enemies: frame.enemies.map((e) => ({ ...e })),
      shots: frame.shots.map((s) => ({ ...s })),
      bell: frame.bell && { ...frame.bell },
    };
    if (!before || before.floor !== frame.floor || before.ownSlot !== frame.ownSlot) {
      this.windups.clear();
      this.hits.clear();
      this.gains.clear();
      this.quick.clear();
      this.dances.clear();
      this.moons.clear();
      return [];
    }
    const effects: Effect[] = [];
    const trail = now - this.trailAt >= TRAIL_MS;
    if (trail) this.trailAt = now;
    const slow = now - this.slowAt >= SLOW_MS;
    if (slow) this.slowAt = now;
    this.actions(before, frame, trail, now, effects);
    this.missiles(before, frame, trail, slow, now, effects);
    this.dance(frame, now, effects);
    this.health(before, frame, slow, now, effects);
    this.enemies(before, frame, tick, trail, slow, now, effects);
    this.shots(before, frame, effects);
    this.room(before, frame, effects);
    this.hits.tidy(now);
    return effects;
  }

  /** An impact as an effect of the hero who caused it. */
  private impact(
    { kind, slot, x, y, angle, enemy }: Impact,
    frame: EffectFrame,
    type = 0,
    look = frame.heroes.find((h) => h.slot === slot)?.looks?.[0],
  ): Effect {
    const by = kind === "stab" ? frame.heroes.find((h) => h.slot === slot) : undefined;
    return {
      ...worn(look),
      ...(by && enemy && looksAway(enemy, by) ? { blind: true } : {}),
      kind,
      x,
      y,
      angle,
      slot,
      type: enemy?.type ?? type,
      own: slot >= 0 && slot === frame.ownSlot,
      ...(enemy?.boss ? { boss: enemy.boss } : {}),
    };
  }

  private actions(
    before: EffectFrame,
    frame: EffectFrame,
    trail: boolean,
    now: number,
    effects: Effect[],
  ): void {
    const was = new Map(before.heroes.map((h) => [h.slot, h]));
    for (const hero of frame.heroes) {
      const old = was.get(hero.slot);
      if (!old) continue;
      const aim = Math.atan2(hero.aimY, hero.aimX);
      const moved = Math.hypot(hero.x - old.x, hero.y - old.y);
      const heading = moved > 0.05 ? Math.atan2(hero.y - old.y, hero.x - old.x) : aim;
      const add = (kind: EffectKind, angle: number): void => {
        effects.push(heroEffect(kind, hero, angle, frame));
      };
      if (hero.action !== old.action) {
        const kind = ACTIONS[hero.action];
        if (kind) {
          effects.push({ ...heroEffect(kind, hero, aim, frame), ...goesTo(hero, frame) });
          for (const hit of this.hits.strike(hero, frame.enemies, now)) {
            effects.push(this.impact(hit, frame));
          }
          const called = CALLS_FROM[hero.action];
          if (called) this.taunt(hero, called, frame, effects);
          if (hero.action === Action.Mend) this.lateMend(hero, frame, now, effects);
        } else if (hero.action === Action.Dodge) add("dodge", heading);
        if (old.action === Action.Dodge && hero.health > 0) add("dodgeEnd", heading);
      }
      if (hero.action === Action.Dodge && trail && moved > 0.05) add("dodgeTrail", heading);
      if (hero.action === Action.QuickHands && old.action !== Action.QuickHands) {
        this.quick.set(hero.slot, now + QUICK_TICKS * TICK_SECONDS * 1000);
      }
      if (hero.health === 0 || now > (this.quick.get(hero.slot) ?? 0)) this.quick.delete(hero.slot);
      if (this.quick.has(hero.slot) && trail && moved > 0.05) add("quickTrail", heading);
      if (old.hidden && !hero.hidden && hero.health > 0) add("appear", aim);
    }
  }

  /** The blows of whoever is everywhere at once, on those around them in turn, the nearest first. */
  private dance(frame: EffectFrame, now: number, effects: Effect[]): void {
    const own = frame.heroes.find((h) => h.slot === frame.ownSlot);
    const away = (h: EffectHero): number => (own ? Math.hypot(h.x - own.x, h.y - own.y) : 0);
    const dancers = frame.heroes
      .filter((h) => h.action === Action.Everywhere && h.health > 0)
      .sort((a, b) => away(a) - away(b));
    for (const slot of this.dances.keys()) {
      if (!dancers.some((h) => h.slot === slot)) this.dances.delete(slot);
    }
    const imaged = dancers.filter((h) => h !== own).slice(0, OTHERS_IMAGES);
    for (const hero of dancers) {
      const dance = this.dances.get(hero.slot) ?? { from: now, shown: 0 };
      this.dances.set(hero.slot, dance);
      if (now - dance.from < dance.shown * DANCE_MS) continue;
      const far = (e: EffectEnemy): number => Math.hypot(e.x - hero.x, e.y - hero.y);
      const near = frame.enemies
        .filter((e) => open(e) && far(e) <= DANCE.range + radiusOf(e))
        .sort((a, b) => far(a) - far(b));
      const enemy = near[dance.shown++ % near.length];
      if (!enemy) continue;
      // From another side each time.
      const angle = Math.atan2(enemy.y - hero.y, enemy.x - hero.x) + dance.shown * 2.4;
      const hit: Impact = { kind: "stab", slot: hero.slot, angle, enemy, ...edge(enemy, angle) };
      effects.push(this.impact(hit, frame));
      if (hero !== own && !imaged.includes(hero)) continue;
      const back = radiusOf(enemy) + 16;
      effects.push({
        ...heroEffect("afterImage", hero, angle, frame),
        x: enemy.x - Math.cos(angle) * back,
        y: enemy.y - Math.sin(angle) * back,
      });
    }
  }

  /**
   * Online the own health is newer than what others are seen doing: the light of a Mend follows
   * the health it gave.
   */
  private lateMend(healer: EffectHero, frame: EffectFrame, now: number, effects: Effect[]): void {
    for (const [slot, at] of this.gains) {
      const hero = frame.heroes.find((h) => h.slot === slot);
      if (!hero || slot === healer.slot || now - at > LATE_MS) continue;
      effects.push(stream(healer, hero, Missile.Circle, frame));
      this.gains.delete(slot);
    }
  }

  /** Whoever hears it is provoked. */
  private taunt(hero: EffectHero, range: number, frame: EffectFrame, effects: Effect[]): void {
    for (const enemy of frame.enemies) {
      const away = Math.hypot(enemy.x - hero.x, enemy.y - hero.y);
      const deaf = enemy.state === EnemyState.Dying || enemy.state === EnemyState.Asleep;
      if (away > range || deaf) continue;
      const { x, y } = enemy;
      effects.push(this.impact({ kind: "taunted", slot: hero.slot, x, y, angle: 0, enemy }, frame));
    }
  }

  private health(
    before: EffectFrame,
    frame: EffectFrame,
    slow: boolean,
    now: number,
    effects: Effect[],
  ): void {
    const was = new Map(before.heroes.map((h) => [h.slot, h]));
    for (const hero of frame.heroes) {
      const old = was.get(hero.slot);
      if (!old) continue;
      const aim = Math.atan2(hero.aimY, hero.aimX);
      const add = (kind: EffectKind, more: Partial<Effect> = {}): void => {
        effects.push({ ...heroEffect(kind, hero, aim, frame), ...more });
      };
      const gain = hero.health - old.health;
      if (old.health > 0 && hero.health === 0) add("downed");
      else if (old.health === 0 && hero.health > 0) {
        if (!before.over) add("revived");
      } else if (gain < 0) {
        add("hurt", -gain >= HEAVY * (hero.most ?? Infinity) ? { big: true } : {});
      } else if (gain > REGEN_GAIN) {
        const healer = this.hits.caster(Action.Mend, now);
        if (gain <= CIRCLE_GAIN) add("soothed");
        else if (!healer && this.hits.caster(Action.NewDawn, now)) add("mended");
        else if (!healer) {
          add("potion");
          this.gains.set(hero.slot, now);
        } else {
          add("mended");
          if (healer.slot !== hero.slot) {
            effects.push(stream(healer, hero, Missile.Circle, frame));
          }
        }
      }
      if (hero.health === 0 && hero.revive > 0 && slow) add("reviving");
    }
  }

  private missiles(
    before: EffectFrame,
    frame: EffectFrame,
    trail: boolean,
    slow: boolean,
    now: number,
    effects: Effect[],
  ): void {
    const old = new Set(before.missiles?.map((m) => m.id));
    const present = new Set(frame.missiles?.map((m) => m.id));
    const flies = (m: EffectMissile): boolean => FLYING.includes(m.kind);
    for (const m of frame.missiles ?? []) {
      const { kind: type, x, y, angle, radius } = m;
      const add = (kind: EffectKind, slot: number): void => {
        const own = slot >= 0 && slot === frame.ownSlot;
        effects.push({ kind, x, y, angle, slot, type, own, radius, ...worn(m.look) });
      };
      if (flies(m)) {
        if (!old.has(m.id)) this.hits.claim(m, now);
        // The lightning throws sparks by itself (missiles.ts).
        if (trail && m.kind === Missile.Arrow) add("arrowTrail", this.hits.ownerOf(m));
        if (trail && m.kind === Missile.FireArrow) add("emberTrail", this.hits.ownerOf(m));
        if (trail && m.kind === Missile.Orb) add("orbTrail", this.hits.ownerOf(m));
        continue;
      }
      if (m.kind === Missile.Circle && slow) add("circleMotes", -1);
      if (m.kind === Missile.Rain && trail) add("rainFalls", -1);
      if (old.has(m.id)) continue;
      if (m.kind === Missile.Pillar) {
        const wide = radius >= WIDE_MOON;
        const by = this.hits.caster(wide ? Action.Moonrise : Action.Pillar, now)?.slot ?? -1;
        this.moons.set(m.id, now);
        this.hits.own(m, by);
        add("moonLaid", by);
        continue;
      }
      const laid = LAID[m.kind];
      if (!laid) {
        add("patchLands", -1);
        continue;
      }
      const caster = this.hits.caster(laid.action, now);
      add(laid.kind, caster?.slot ?? -1);
      // The rain comes from above.
      if (caster && m.kind !== Missile.Rain) effects.push(stream(caster, m, m.kind, frame));
    }
    for (const m of before.missiles ?? []) {
      if (m.kind === Missile.Pillar && !present.has(m.id))
        this.moonlight(m, before, frame, now, effects);
    }
    const own = frame.heroes.find((h) => h.slot === frame.ownSlot);
    const away = (m: EffectMissile): number => (own ? Math.hypot(m.x - own.x, m.y - own.y) : 0);
    const flew = (before.missiles ?? []).filter(flies);
    // With that many, one beyond the furthest still here may only have been left out.
    const seen =
      flew.length < SENT
        ? Infinity
        : Math.max(0, ...(frame.missiles ?? []).filter(flies).map(away));
    for (const m of flew) {
      if (present.has(m.id) || away(m) >= seen) continue;
      const hit = this.hits.ended(m, before.enemies, frame.solid, now);
      effects.push(this.impact(hit, frame, m.kind, m.look ?? 0));
    }
  }

  /** Moonlight on the floor has run out: it strikes whoever is in it. */
  private moonlight(
    m: EffectMissile,
    before: EffectFrame,
    frame: EffectFrame,
    now: number,
    effects: Effect[],
  ): void {
    const since = this.moons.get(m.id) ?? now;
    this.moons.delete(m.id);
    const slot = this.hits.ownerOf(m);
    this.hits.forget(m);
    if (now - since < MOON_MS) return;
    const { x, y, radius } = m;
    const own = slot >= 0 && slot === frame.ownSlot;
    const big = radius >= WIDE_MOON ? { big: true } : {};
    effects.push({ kind: "moonFalls", x, y, angle: 0, slot, type: m.kind, own, radius, ...big });
    for (const enemy of before.enemies) {
      const away = Math.hypot(enemy.x - x, enemy.y - y);
      if (!open(enemy) || away > radius + radiusOf(enemy)) continue;
      const at = { x: enemy.x, y: enemy.y, angle: 0 };
      effects.push(this.impact({ kind: "moonlit", slot, enemy, ...at }, frame));
    }
  }

  private enemies(
    before: EffectFrame,
    frame: EffectFrame,
    tick: number,
    trail: boolean,
    slow: boolean,
    now: number,
    effects: Effect[],
  ): void {
    const was = new Map(before.enemies.map((e) => [e.id, e]));
    const present = new Set<number>();
    for (const enemy of frame.enemies) {
      present.add(enemy.id);
      const add = (kind: EffectKind): void => {
        const { x, y, type, facing, boss } = enemy;
        const own = { slot: -1, own: false, ...(boss ? { boss } : {}) };
        effects.push({ kind, x, y, angle: facing, type, ...own });
      };
      const old = was.get(enemy.id);
      if (enemy.state === EnemyState.Windup && old?.state !== EnemyState.Windup) {
        this.windups.set(enemy.id, tick);
      }
      if (!old) {
        if (enemy.state === EnemyState.Spawning) add("spawn");
        continue;
      }
      if (old.state === EnemyState.Dying) continue;
      const dead = enemy.state === EnemyState.Dying;
      if (dead || enemy.health < old.health) {
        // A boss that beats its fiends with it did not strike them.
        const by = enemy.health < old.health && this.hits.blame(enemy, old, frame.ownSlot, now);
        if (by) effects.push(this.impact(by, frame));
        add(!dead ? "hit" : enemy.boss ? "bossDeath" : "death");
        if (dead) continue;
      }
      if (enemy.boss && enemy.state !== old.state) {
        if (old.state === EnemyState.Asleep) add("wake");
        else if (enemy.state === EnemyState.Dazed) add("shieldBreak");
      }
      if (enemy.state === EnemyState.Cast && slow) add("gather");
      if (enemy.burning && slow) add("flames");

      if (enemy.state === EnemyState.Windup) {
        if (enemy.type === EnemyType.Boulderback && slow) add("scrape");
      } else if (enemy.state === EnemyState.Charge) {
        if (trail) add("chargeTrail");
      } else if (enemy.state === EnemyState.Recover && old.state !== EnemyState.Recover) {
        if (old.state === EnemyState.Charge) add("chargeEnd");
        else if (old.state === EnemyState.Windup && enemy.type === EnemyType.Mudling) {
          // A windup cut short by Back Off does not swipe.
          const since = this.windups.get(enemy.id) ?? tick;
          if (tick - since >= ENEMY_KINDS[1].windup * 0.75) add("swipe");
        }
      }
    }
    for (const id of this.windups.keys()) if (!present.has(id)) this.windups.delete(id);
  }

  private shots(before: EffectFrame, frame: EffectFrame, effects: Effect[]): void {
    const first = frame.enemies.find((e) => e.boss)?.boss;
    const add = (kind: EffectKind, { x, y, radius = SHOT_RADIUS, by }: EffectShot): void => {
      const boss = by ?? first;
      const from = { slot: -1, type: EnemyType.Puffcap, own: false, ...(boss ? { boss } : {}) };
      effects.push({ kind, x, y, angle: 0, radius, ...from });
    };
    const old = new Set(before.shots.map((s) => s.id));
    const now = new Set(frame.shots.map((s) => s.id));
    for (const shot of before.shots) {
      if (!now.has(shot.id) && shot.fuse <= BURST_FUSE) add(landing(shot, shot.by ?? first), shot);
    }
    for (const shot of frame.shots) {
      if (!old.has(shot.id)) add("spit", { ...shot, ...spitter(frame, shot) });
    }
    const { bell } = before;
    if (bell && bell.id !== frame.bell?.id && bell.fuse <= BURST_FUSE) {
      add("bellLands", { ...bell, radius: BELL_RADIUS, by: EnemyType.Clapper });
    }
  }

  /** Traps and what breaks. */
  private room(before: EffectFrame, frame: EffectFrame, effects: Effect[]): void {
    const add = (kind: EffectKind, { x, y }: Place): void => {
      effects.push({ kind, x, y, angle: 0, slot: -1, type: 0, own: false });
    };
    frame.traps?.forEach((trap, i) => {
      if (trap.phase === (before.traps?.[i]?.phase ?? trap.phase)) return;
      if (trap.phase === TrapPhase.Warning) add("trapClick", trap);
      else if (trap.phase === TrapPhase.Up) add("trapStrike", trap);
    });
    for (const i of frame.broken ?? []) {
      const container = frame.containers?.[i];
      if (container && before.broken && !before.broken.has(i)) add("smash", container);
    }
  }
}

/** How far a ray goes before a wall stops it, and where a leap ends. */
function goesTo(hero: EffectHero, frame: EffectFrame): Pick<Effect, "to"> {
  const { x, y, aimX, aimY } = hero;
  if (hero.action === Action.Lunge) {
    const enemy = leapTo(hero, frame.enemies);
    return enemy ? { to: { x: enemy.x, y: enemy.y } } : {};
  }
  if (hero.action !== Action.Beam) return {};
  const long = Math.hypot(aimX, aimY) || 1;
  let far = 0;
  while (far < BEAM.range && !frame.solid?.(x + (aimX / long) * far, y + (aimY / long) * far)) {
    far += RAY_STEP;
  }
  return { to: { x: x + (aimX / long) * far, y: y + (aimY / long) * far } };
}

function landing(shot: EffectShot, boss: number | undefined): EffectKind {
  const { radius = SHOT_RADIUS } = shot;
  if (radius >= SLAM_RADIUS) return "slam";
  return boss === EnemyType.King && radius === HAMMER_RADIUS ? "hammer" : "burst";
}

function worn(look: number | undefined): Pick<Effect, "weapon"> {
  const weapon = weaponColors(look);
  return weapon ? { weapon } : {};
}

function heroEffect(
  kind: EffectKind,
  { x, y, slot, looks }: EffectHero,
  angle: number,
  frame: EffectFrame,
): Effect {
  return { kind, x, y, angle, slot, type: 0, own: slot === frame.ownSlot, ...worn(looks?.[0]) };
}

/** Light or rope on its way from the hero who sent it. */
function stream(
  from: Place & { slot: number },
  { x, y }: Place,
  type: number,
  frame: EffectFrame,
): Effect {
  const angle = Math.atan2(y - from.y, x - from.x);
  const { slot } = from;
  const own = slot === frame.ownSlot;
  return { kind: "stream", x: from.x, y: from.y, angle, slot, type, own, to: { x, y } };
}
