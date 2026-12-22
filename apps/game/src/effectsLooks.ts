/**
 * What each effect looks like: which particles, shapes and marks it is made of, and how much it
 * shakes the screen. No Phaser, so it is tested in Node. None of it may use the red of the
 * warnings (enemyView.ts).
 */
import { HeroClass } from "@couch-crawl/protocol";
import { CLASSES, EnemyType, HAMMER_RADIUS, Missile, SKILLS, SWING } from "@couch-crawl/sim";
import { BOSS_COLORS, COLORS } from "./effectsColors";
import type { Effect, EffectKind } from "./effectsEvents";
import type { EffectStore } from "./effectsParticles";

const QUARTER = Math.PI / 2;
/** Of a crack or a burnt spot. */
const DARK = 0x0c0a10;

/** Camera shake as a share of the screen: for the own hero's big moments and the bosses' only. */
const OWN_JOLT: Partial<Record<EffectKind, number>> = {
  sweep: 0.006,
  backOff: 0.005,
  flash: 0.004,
  downed: 0.008,
};
const BOSS_JOLT: Partial<Record<EffectKind, number>> = {
  slam: 0.008,
  hammer: 0.009,
  chargeEnd: 0.006,
  wake: 0.005,
  shieldBreak: 0.007,
  bossDeath: 0.011,
};

export function joltOf(e: Effect): number {
  if (e.own && e.kind === "hurt" && e.big) return 0.005;
  if (e.own && OWN_JOLT[e.kind]) return OWN_JOLT[e.kind]!;
  return (e.boss && BOSS_JOLT[e.kind]) || 0;
}

/** Adds the effect to the store; `color` is the player's. */
export function look(s: EffectStore, e: Effect, color: number): void {
  const [sweep, backOff, taunt] = SKILLS;
  /** Bigger things are hit higher up. */
  const chest = e.boss ? 56 : e.type === EnemyType.Boulderback ? 40 : 26;
  const boss = BOSS_COLORS[e.boss ?? 0];
  switch (e.kind) {
    // The Warrior.
    case "swing": {
      const half = Math.acos(SWING.cos);
      s.shape(e, "slash", SWING.range * 0.85, half, 34, color, 0.17);
      // Sparks off the edge, one after the other along the way of the blade.
      s.sparks(e, COLORS.spark, 5, {
        ring: SWING.range * 0.8,
        angle: e.angle,
        half: -half,
        turn: -QUARTER,
        over: 0.1,
        speed: 110,
        up: 20,
        gravity: 160,
        life: 0.2,
        z: 34,
      });
      break;
    }
    case "sweep":
      s.shape(e, "slash", sweep.range * 0.9, Math.PI, 30, color, 0.28);
      s.shape(e, "ring", sweep.range, Math.PI, 0, COLORS.white, 0.35);
      s.sparks(e, COLORS.spark, 14, {
        ring: sweep.range * 0.8,
        angle: e.angle,
        half: -Math.PI,
        turn: -QUARTER,
        over: 0.16,
        z: 30,
      });
      s.dust(e, 14, 170, 30, 24);
      s.debris(e, "chip", COLORS.stone, 7, 9, 4);
      s.mark(e, "cracks", sweep.range * 0.8, DARK);
      break;
    case "backOff":
      s.shape(e, "wave", backOff.range, Math.acos(backOff.cos), 0, color, 0.3);
      s.flash({ ...e, ...ahead(e, 20) }, color, 170, 30);
      s.burst(e, {
        sprite: "puff",
        tint: COLORS.white,
        count: 7,
        speed: 240,
        up: 10,
        gravity: 0,
        life: 0.28,
        from: 8,
        to: 20,
        z: 16,
        ring: 16,
        angle: e.angle,
        half: QUARTER,
        alpha: 0.8,
      });
      s.sparks(e, color, 10, { angle: e.angle, half: QUARTER, speed: 260, up: 30, ring: 18 });
      break;
    case "taunt":
      // Two rings one after the other, like a shout; never the green of healing.
      s.shape(e, "ring", taunt.range, Math.PI, 0, COLORS.shout, 0.55);
      s.shape(e, "ring", taunt.range * 0.6, Math.PI, 0, COLORS.shout, 0.7);
      s.flash(e, COLORS.shout, 200, 70, 0.25);
      s.sparks(e, COLORS.shout, 12, { speed: 230, up: 60, z: 70, gravity: 200, life: 0.4 });
      s.dust(e, 8, 150, 22, 20);
      break;
    case "cut":
      s.flash(e, COLORS.white, 80, chest);
      s.sparks(e, COLORS.spark, 6, { z: chest, angle: e.angle - 0.5, half: 0.8 });
      break;
    case "crush":
      s.flash(e, COLORS.spark, 130, chest);
      s.sparks(e, COLORS.spark, 9, { z: chest, angle: e.angle, half: 1.2, speed: 230 });
      s.debris(e, "star", color, 2, 14, chest);
      break;
    case "shove":
      s.flash(e, color, 110, chest);
      s.dust(e, 4, 110, 24, 8);
      s.sparks(e, color, 5, { z: chest, angle: e.angle, half: 0.5, speed: 260, up: 40 });
      break;
    case "taunted":
      // Over its head: it has a new favourite.
      s.flash(e, COLORS.shout, 60, chest + 34, 0.3);
      s.debris(e, "star", COLORS.shout, 2, 10, chest + 34);
      break;

    // The Cleric.
    case "bolt":
      s.flash({ ...e, ...ahead(e, 14) }, COLORS.light, 90, 48);
      s.sparks(e, COLORS.light, 4, { z: 48, angle: e.angle, half: 0.7, up: 30, ring: 12 });
      break;
    case "zap":
      s.flash(e, COLORS.light, 130, chest, 0.18);
      s.sparks(e, COLORS.light, 8, { z: chest, speed: 210 });
      s.sparks(e, COLORS.white, 3, { z: chest, up: 200 });
      s.mark(e, "scorch", 13, DARK, 1.4, 0.4);
      break;
    case "mend":
    case "circle":
      s.flash(e, COLORS.heal, 110, 50, 0.25);
      s.rise(e, "star", COLORS.heal, 5, 12);
      break;
    case "stream":
      if (e.type === Missile.Net) s.stream(e, "bead", COLORS.rope, 9);
      else s.stream(e, "glow", COLORS.heal, 12);
      break;
    case "mended":
      s.flash(e, COLORS.heal, 170, 44, 0.3);
      s.shape(e, "ring", 44, Math.PI, 0, COLORS.heal, 0.5);
      s.rise(e, "plus", COLORS.heal, 7, 16);
      s.sparks(e, COLORS.heal, 6, { up: 190, speed: 60, z: 10, gravity: 200, life: 0.5 });
      break;
    case "circleLaid": {
      const radius = e.radius || 90;
      s.shape(e, "wave", radius, Math.PI, 0, COLORS.heal, 0.45);
      s.flash(e, COLORS.heal, 260, 12, 0.3);
      s.rise(e, "plus", COLORS.heal, 8, radius * 0.7);
      s.sparks(e, COLORS.heal, 10, { ring: radius * 0.9, speed: 10, up: 170, gravity: 120, z: 0 });
      break;
    }
    case "circleMotes": {
      const radius = (e.radius || 90) * 0.75;
      s.burst(e, {
        sprite: "glow",
        tint: COLORS.heal,
        count: 1,
        speed: 3,
        up: 60,
        gravity: 0,
        life: 0.9,
        from: 12,
        to: 4,
        ring: radius,
      });
      break;
    }
    case "soothed":
      s.rise(e, "plus", COLORS.heal, 1, 14);
      s.flash(e, COLORS.heal, 60, 40, 0.2);
      break;
    case "flash": {
      const { range } = CLASSES[HeroClass.Cleric].skills[2];
      s.shape(e, "wave", range, Math.PI, 0, COLORS.light, 0.35);
      s.shape(e, "ring", range * 0.6, Math.PI, 0, COLORS.white, 0.3);
      s.flash(e, COLORS.white, 380, 40, 0.2);
      s.sparks(e, COLORS.light, 18, { speed: 290, up: 60, z: 40, ring: 10, gravity: 200 });
      s.debris(e, "star", COLORS.white, 5, 16, 40);
      s.mark(e, "scorch", range * 0.6, DARK, 1.8, 0.35);
      break;
    }
    case "burn":
      s.flash(e, COLORS.white, 110, chest, 0.2);
      s.sparks(e, COLORS.light, 6, { z: chest, angle: e.angle, half: 0.9, speed: 230 });
      break;

    // The Ranger.
    case "shot":
    case "volley": {
      const volley = e.kind === "volley";
      s.burst(e, {
        sprite: "puff",
        tint: COLORS.white,
        count: volley ? 7 : 2,
        speed: volley ? 130 : 90,
        up: 8,
        gravity: 0,
        life: 0.2,
        from: 5,
        to: 11,
        z: 44,
        ring: 14,
        angle: e.angle,
        half: volley ? 0.5 : 0.2,
        alpha: 0.6,
      });
      if (!volley) break;
      s.flash({ ...e, ...ahead(e, 16) }, COLORS.shade, 130, 44);
      s.sparks(e, COLORS.white, 8, { z: 44, angle: e.angle, half: 0.5, speed: 260, up: 15 });
      break;
    }
    case "arrowTrail":
      s.burst(e, {
        sprite: "bead",
        tint: COLORS.white,
        count: 0.5,
        speed: 6,
        up: 4,
        gravity: 0,
        life: 0.2,
        from: 3,
        to: 1,
        z: 45,
        alpha: 0.35,
      });
      break;
    case "pierce":
      s.flash(e, COLORS.white, 60, chest, 0.1);
      // On through the body, and splinters back.
      s.sparks(e, COLORS.spark, 4, { z: chest, angle: e.angle, half: 0.35, speed: 250, up: 60 });
      s.debris(e, "chip", COLORS.wood, 2, 5, chest);
      break;
    case "wall":
      if (e.type === Missile.Light) {
        s.flash(e, COLORS.light, 110, 44, 0.18);
        s.sparks(e, COLORS.light, 7, { z: 44, angle: e.angle + Math.PI, half: 1.3 });
      } else {
        s.debris(e, "chip", COLORS.wood, 2, 5, 44);
        s.sparks(e, COLORS.spark, 3, { z: 44, angle: e.angle + Math.PI, half: 1, speed: 110 });
      }
      s.debris(e, "chip", COLORS.stone, 2, 6, 40);
      s.dust(e, 1, 30, 12);
      break;
    case "fizzle":
      if (e.type === Missile.Light) {
        s.flash(e, COLORS.light, 60, 44, 0.15);
        s.sparks(e, COLORS.light, 3, { z: 44, speed: 80, up: 40 });
      } else {
        s.dust({ ...e, ...ahead(e, 12) }, 1, 25, 12);
        s.debris({ ...e, ...ahead(e, 12) }, "chip", COLORS.wood, 1, 4, 8);
      }
      break;
    case "snare":
      s.dust(e, 3, 50, 18);
      s.sparks(e, COLORS.rope, 4, { z: 44, angle: e.angle, half: 0.4, up: 60 });
      break;
    case "netLands": {
      const radius = e.radius || 80;
      s.shape(e, "ring", radius, Math.PI, 0, COLORS.rope, 0.3);
      s.dust(e, 12, 60, 26, radius * 0.7);
      s.debris(e, "bead", COLORS.rope, 6, 6, 6);
      break;
    }
    case "stealth":
    case "appear":
      s.burst(e, {
        sprite: "puff",
        tint: COLORS.shade,
        count: e.kind === "stealth" ? 11 : 6,
        speed: 45,
        up: 40,
        gravity: 0,
        life: 0.6,
        from: 14,
        to: 34,
        z: 20,
        alpha: 0.7,
      });
      s.flash(e, COLORS.shade, 150, 40, 0.25);
      s.sparks(e, COLORS.shade, 6, { ring: 26, speed: 90, turn: QUARTER, up: 70, gravity: 60 });
      break;

    // Every hero.
    case "dodge":
      s.dust(e, 6, 60, 24);
      s.sparks(e, color, 4, { angle: e.angle + Math.PI, half: 0.5, z: 18, up: 30 });
      break;
    case "dodgeTrail":
      // Little beads in the player's colour mark where the hop went.
      s.burst(e, {
        sprite: "bead",
        tint: color,
        count: 2,
        speed: 10,
        up: 0,
        gravity: 0,
        life: 0.22,
        from: 10,
        to: 2,
        z: 26,
        ring: 6,
      });
      break;
    case "dodgeEnd":
      s.shape(e, "ring", 26, Math.PI, 0, COLORS.dust, 0.22, 0.6);
      s.dust(e, 5, 90, 20, 6);
      s.debris(e, "chip", COLORS.stone, 2, 5, 2);
      break;
    case "potion":
      s.shape(e, "ring", 38, Math.PI, 0, COLORS.heal, 0.5);
      s.flash(e, COLORS.heal, 130, 44, 0.25);
      s.rise(e, "plus", COLORS.heal, 6, 14);
      s.rise(e, "bead", COLORS.white, 2, 10);
      break;
    case "hurt":
      s.flash(e, COLORS.white, e.big ? 150 : 80, 44, 0.12);
      s.sparks(e, COLORS.spark, e.big ? 9 : 4, { z: 44 });
      s.debris(e, "star", e.big ? color : COLORS.spark, e.big ? 5 : 2, 13, 44);
      if (e.big) s.dust(e, 5, 90, 22, 8);
      break;
    case "downed":
      s.dust(e, 9, 80, 30, 8);
      s.flash(e, color, 160, 30, 0.25);
      s.debris(e, "star", color, 5, 14, 50);
      s.mark(e, "cracks", 30, DARK, 2);
      break;
    case "reviving":
      s.rise(e, "plus", COLORS.heal, 1, 18);
      s.sparks(e, COLORS.gold, 1, { ring: 30, speed: 5, up: 120, gravity: 0, z: 0, life: 0.5 });
      break;
    case "revived":
      s.shape(e, "ring", 40, Math.PI, 0, color, 0.4);
      s.shape(e, "wave", 70, Math.PI, 0, COLORS.gold, 0.5);
      s.flash(e, COLORS.gold, 260, 50, 0.35);
      s.rise(e, "star", COLORS.gold, 10, 16);
      s.sparks(e, COLORS.gold, 12, { ring: 24, speed: 8, up: 260, gravity: 160, z: 0, life: 0.6 });
      break;

    // The fiends.
    case "spawn":
      s.dust(e, 4, 45, 22, 8);
      break;
    case "hit":
      s.debris(e, "bead", s.fiendTint(e.type), e.boss ? 4 : 2, 8, chest);
      s.debris(e, "star", COLORS.spark, 1, 14, chest);
      break;
    case "death": {
      const big = e.type === EnemyType.Boulderback;
      s.burst(e, {
        sprite: "puff",
        tint: s.fiendTint(e.type),
        count: big ? 10 : 5,
        speed: big ? 70 : 45,
        up: 45,
        gravity: 0,
        life: 0.5,
        from: big ? 22 : 16,
        to: big ? 46 : 30,
        z: 14,
        alpha: 0.75,
      });
      s.flash(e, s.fiendTint(e.type), big ? 200 : 100, 24, 0.2);
      if (e.type === EnemyType.Puffcap) s.debris(e, "bead", s.fiends.spore, 6, 9);
      else if (big) {
        s.debris(e, "shard", s.fiends.shard, 8, 17);
        s.mark(e, "cracks", 38, DARK);
      } else s.debris(e, "bead", s.fiends.small, 4, 11);
      break;
    }
    case "swipe":
      s.shape(e, "claw", 40, Math.PI / 3, 26, COLORS.bone, 0.24);
      s.sparks(e, COLORS.bone, 3, { ring: 26, angle: e.angle, half: 0.8, z: 18, up: 40 });
      s.dust(e, 1, 50, 14, 16);
      break;
    case "spit":
      // A boss gathers for it: see "gather".
      if (e.boss) break;
      s.burst(e, {
        sprite: "puff",
        tint: s.fiends.spore,
        count: 4,
        speed: 45,
        up: 70,
        gravity: 0,
        life: 0.35,
        from: 7,
        to: 17,
        z: 46,
        alpha: 0.7,
      });
      s.debris(e, "bead", s.fiends.spore, 2, 6, 46);
      break;
    case "burst": {
      const bits = boss?.bits ?? s.fiends.spore;
      const radius = e.radius || 40;
      s.flash(e, boss?.glow ?? bits, radius * 4.5, 10, 0.2);
      s.shape(e, "ring", radius, Math.PI, 0, bits, 0.28);
      s.burst(e, {
        sprite: "puff",
        tint: boss?.bits ?? (s.place === 0 ? COLORS.puffcap : bits),
        count: 9,
        speed: radius * 1.8,
        up: 30,
        gravity: 0,
        life: 0.55,
        from: 14,
        to: 34,
        z: 8,
        ring: 10,
        alpha: 0.65,
      });
      s.debris(e, e.boss === EnemyType.Hog ? "shard" : "bead", bits, 8, 8, 6);
      s.mark(e, "splat", radius * 0.7, bits, 2, 0.3);
      break;
    }
    case "patchLands":
      s.shape(e, "ring", e.radius || 40, Math.PI, 0, 0x8a6238, 0.35);
      s.debris(e, "bead", 0x8a6238, 6, 8, 4);
      break;
    case "scrape":
      s.dust(e, 2, 40, 18, 18);
      s.debris(e, "chip", COLORS.stone, 1, 6, 2);
      break;
    case "chargeTrail":
      s.dust(e, 2, 30, 30, 14);
      s.debris(e, "shard", s.fiends.shard, 1, 10, 36);
      s.sparks(e, COLORS.spark, 1, { angle: e.angle + Math.PI, half: 0.6, z: 6, up: 60 });
      break;
    case "chargeEnd": {
      const at = { ...e, ...ahead(e, e.boss ? 34 : 18) };
      s.flash(at, COLORS.spark, e.boss ? 260 : 140, 24, 0.16);
      s.dust(e, e.boss ? 16 : 9, 110, 34, 16);
      s.debris(at, "chip", COLORS.stone, e.boss ? 12 : 7, 11, 6);
      s.sparks(at, COLORS.spark, 6, { angle: e.angle + Math.PI, half: 1.4, speed: 220 });
      s.mark(at, "cracks", e.boss ? 60 : 32, DARK);
      break;
    }

    // The bosses.
    case "gather":
      // What it is about to throw is drawn in from around it.
      s.burst(e, {
        sprite: "glow",
        tint: boss?.glow ?? COLORS.spark,
        count: 5,
        speed: 95,
        up: 60,
        gravity: 0,
        life: 0.45,
        from: 16,
        to: 6,
        z: 6,
        ring: 60,
        turn: Math.PI,
      });
      s.dust(e, 2, 40, 20, 30);
      break;
    case "slam":
    case "hammer": {
      const radius = e.radius || HAMMER_RADIUS;
      const { bits, glow } = boss ?? { bits: COLORS.stone, glow: COLORS.spark };
      s.flash(e, glow, radius * 4, 16, 0.24);
      s.shape(e, "wave", radius, Math.PI, 0, glow, 0.4);
      s.shape(e, "ring", radius * 0.7, Math.PI, 0, COLORS.white, 0.3);
      s.dust(e, 18, radius * 1.4, 36, 20);
      s.debris(e, "chip", COLORS.stone, 14, 12, 6);
      s.debris(e, e.boss === EnemyType.Hog ? "shard" : "star", bits, 8, 15, 10);
      s.sparks(e, glow, 16, { speed: 300, ring: 24, up: 150, z: 6, life: 0.45 });
      s.mark(e, "cracks", radius * 0.9, DARK, 3.2, 0.6);
      if (e.kind === "hammer") s.mark(e, "scorch", radius * 0.6, DARK, 3.2, 0.5);
      break;
    }
    case "wake":
      s.shape(e, "wave", 150, Math.PI, 0, boss?.glow ?? COLORS.dust, 0.6);
      s.dust(e, 16, 150, 34, 30);
      s.debris(e, "chip", COLORS.stone, 8, 10, 50);
      break;
    case "shieldBreak":
      s.flash(e, COLORS.lantern, 460, 50, 0.4);
      s.shape(e, "wave", 170, Math.PI, 0, COLORS.lantern, 0.6);
      s.debris(e, "shard", COLORS.crystal, 16, 18, 60);
      s.sparks(e, COLORS.gold, 20, { speed: 300, z: 60, life: 0.55 });
      break;
    case "bossDeath": {
      const { bits, glow } = boss ?? { bits: COLORS.stone, glow: COLORS.spark };
      s.flash(e, glow, 620, 50, 0.5);
      s.shape(e, "wave", 220, Math.PI, 0, glow, 0.8);
      s.shape(e, "ring", 140, Math.PI, 0, COLORS.white, 0.6);
      s.dust(e, 22, 150, 44, 20);
      s.debris(e, "chip", bits, 18, 14, 50);
      s.debris(e, "star", COLORS.gold, 12, 18, 60);
      s.sparks(e, glow, 26, { speed: 340, up: 260, z: 50, life: 0.8, over: 0.3 });
      s.mark(e, "cracks", 110, DARK, 5, 0.6);
      break;
    }

    // The room.
    case "trapClick":
      s.dust(e, 4, 40, 14, 14);
      s.sparks(e, COLORS.spark, 3, { z: 2, up: 60, speed: 60 });
      break;
    case "trapStrike": {
      // Spikes, bog and frost vent.
      const [sprite, tint] = (
        [
          ["chip", COLORS.stone],
          ["bead", 0x8a6238],
          ["shard", 0xa8e8ff],
        ] as const
      )[s.place]!;
      s.flash(e, s.place === 0 ? COLORS.spark : tint, 170, 20, 0.16);
      s.dust(e, 6, 80, 26, 10);
      s.debris(e, sprite, tint, 8, 10, 4);
      if (s.place === 0) s.sparks(e, COLORS.spark, 8, { z: 6, up: 230, speed: 70 });
      s.mark(e, s.place === 0 ? "cracks" : "splat", 24, s.place === 0 ? DARK : tint, 2, 0.4);
      break;
    }
    case "smash":
      s.debris(e, "chip", COLORS.wood, 7, 11, 20);
      s.dust(e, 4, 60, 22, 6);
      break;
  }
}

/** A place in front of the effect, in world units. */
const ahead = (e: Effect, far: number): { x: number; y: number } => ({
  x: e.x + Math.cos(e.angle) * far,
  y: e.y + Math.sin(e.angle) * far,
});
