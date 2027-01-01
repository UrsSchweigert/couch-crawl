/**
 * What each effect looks like: which particles, shapes and marks it is made of, and how much it
 * shakes the screen. No Phaser, so it is tested in Node. None of it may use the red of the
 * warnings (enemyView.ts).
 */
import { HeroClass } from "@couch-crawl/protocol";
import {
  BEAM_SIDE,
  CLASSES,
  EnemyType,
  HAMMER_RADIUS,
  MOONRISE_RADIUS,
  Missile,
  ORB_BURST,
  PILLAR_RADIUS,
  SKILLS,
  SWING,
} from "@couch-crawl/sim";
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
  guardian: 0.006,
  newDawn: 0.004,
  tide: 0.004,
  beam: 0.004,
  everywhere: 0.004,
  downed: 0.008,
};
const BOSS_JOLT: Partial<Record<EffectKind, number>> = {
  slam: 0.008,
  hammer: 0.009,
  chargeEnd: 0.006,
  wake: 0.005,
  shieldBreak: 0.007,
  bossDeath: 0.011,
  bellLands: 0.009,
};

export function joltOf(e: Effect): number {
  if (e.own && e.kind === "hurt" && e.big) return 0.005;
  if (e.own && e.kind === "moonFalls") return e.big ? 0.009 : 0.004;
  if (e.own && OWN_JOLT[e.kind]) return OWN_JOLT[e.kind]!;
  return (e.boss && BOSS_JOLT[e.kind]) || 0;
}

/** Adds the effect to the store; `color` is the player's. */
export function look(s: EffectStore, e: Effect, color: number): void {
  const [sweep, backOff, taunt] = SKILLS;
  /** Bigger things are hit higher up. */
  const chest = e.boss ? 56 : e.type === EnemyType.Boulderback ? 40 : 26;
  const boss = BOSS_COLORS[e.boss ?? 0];
  /** What the weapon does is in its colours; `plain` is what a plain one has. */
  const main = (plain: number): number => e.weapon?.main ?? plain;
  const spark = (plain: number): number => e.weapon?.spark ?? plain;
  switch (e.kind) {
    // The Warrior.
    case "swing": {
      const half = Math.acos(SWING.cos);
      s.shape(e, "slash", SWING.range * 0.95, half, 34, color, 0.3);
      // Sparks off the edge, one after the other along the way of the blade.
      s.sparks(e, spark(COLORS.spark), 6, {
        ring: SWING.range * 0.9,
        angle: e.angle,
        half: -half,
        turn: -QUARTER,
        over: 0.1,
        speed: 130,
        up: 20,
        gravity: 260,
        life: 0.28,
        z: 34,
      });
      s.dust(e, 2, 30, 16, 8);
      break;
    }
    case "sweep":
      s.shape(e, "slash", sweep.range, Math.PI, 30, color, 0.38);
      s.sparks(e, spark(COLORS.spark), 18, {
        ring: sweep.range * 0.95,
        angle: e.angle,
        half: -Math.PI,
        turn: -QUARTER * 0.8,
        over: 0.17,
        speed: 190,
        up: 50,
        gravity: 380,
        life: 0.42,
        z: 30,
      });
      s.dust(e, 6, 60, 24, 12);
      s.mark(e, "cracks", sweep.range * 0.6, DARK);
      break;
    case "backOff":
      s.shape(e, "shield", backOff.range, Math.acos(backOff.cos), 0, color, 0.36);
      s.flash({ ...e, ...ahead(e, 20) }, color, 150, 24);
      // Low along the floor, driven before the shield.
      s.burst(e, {
        sprite: "puff",
        tint: COLORS.dust,
        count: 7,
        speed: 170,
        up: 5,
        gravity: 0,
        life: 0.5,
        from: 10,
        to: 24,
        z: 4,
        ring: 18,
        angle: e.angle,
        half: QUARTER * 0.8,
        alpha: 0.7,
      });
      s.sparks(e, COLORS.spark, 5, { angle: e.angle, half: 1, speed: 230, up: 30, ring: 18 });
      break;
    case "taunt":
      // A struck bell: three broken rings, one behind the other; never the green of healing.
      s.shape(e, "brass", taunt.range, Math.PI, 0, COLORS.shout, 0.7);
      s.shape(e, "brass", taunt.range * 0.62, Math.PI, 0, COLORS.shout, 0.8);
      s.shape(e, "brass", taunt.range * 0.32, Math.PI, 0, COLORS.shout, 0.9);
      s.shape(e, "rays", 34, Math.PI, 0, COLORS.shout, 0.75);
      s.flash(e, COLORS.shout, 190, 50, 0.3);
      s.motes(e, COLORS.shout, 7, 36, 20);
      break;
    case "brace":
      // Plates of iron close round the hero.
      s.shape(e, "shield", 34, Math.PI, 0, COLORS.silver, 0.5);
      s.flash(e, COLORS.iron, 150, 34, 0.25);
      s.sparks(e, COLORS.silver, 10, { ring: 34, turn: Math.PI, speed: 90, up: 40, z: 26 });
      s.dust(e, 4, 40, 18, 10);
      break;
    case "guardian": {
      const { range } = SKILLS[4];
      s.shape(e, "brass", range, Math.PI, 0, COLORS.shout, 0.9);
      s.shape(e, "shield", range * 0.55, Math.PI, 0, COLORS.silver, 0.7);
      s.shape(e, "wave", range, Math.PI, 0, COLORS.silver, 0.6);
      s.flash(e, COLORS.shout, 300, 46, 0.4);
      s.beams(e, COLORS.gold, 8, range * 0.8, 120);
      s.sparks(e, COLORS.spark, 14, { speed: 230, up: 70, z: 40, ring: 16 });
      s.dust(e, 8, 110, 28, 16);
      s.mark(e, "cracks", 60, DARK, 2);
      break;
    }
    case "cut":
      s.flash(e, main(COLORS.spark), 80, chest);
      s.sparks(e, spark(COLORS.spark), 6, {
        z: chest,
        angle: e.angle - 0.5,
        half: 0.8,
        speed: 210,
      });
      s.smoke(e, 1, 14, chest);
      break;
    case "crush":
      s.flash(e, main(COLORS.ember), 130, chest);
      s.sparks(e, spark(COLORS.spark), 10, { z: chest, angle: e.angle, half: 1.2, speed: 250 });
      s.smoke(e, 2, 20, chest);
      break;
    case "shove":
      s.flash(e, color, 105, chest);
      s.dust(e, 3, 100, 20, 8);
      s.sparks(e, COLORS.spark, 5, { z: chest, angle: e.angle, half: 0.5, speed: 240, up: 40 });
      break;
    case "taunted":
      // Over its head: it has a new favourite.
      s.flash(e, COLORS.shout, 60, chest + 34, 0.35);
      s.motes(e, COLORS.shout, 2, 5, chest + 26);
      break;

    // The Cleric.
    case "bolt":
      s.flash({ ...e, ...ahead(e, 14) }, main(COLORS.light), 90, 48);
      s.sparks(e, spark(COLORS.light), 4, { z: 48, angle: e.angle, half: 0.7, up: 30, ring: 12 });
      break;
    case "zap":
      s.flash(e, main(COLORS.light), 130, chest, 0.18);
      s.sparks(e, spark(COLORS.light), 7, { z: chest, speed: 210 });
      s.sparks(e, COLORS.white, 2, { z: chest, up: 200 });
      s.mark(e, "branch", 28, DARK, 1.1, 0.9);
      s.smoke(e, 1, 18, chest);
      break;
    case "mend":
    case "circle":
      s.flash(e, COLORS.candle, 80, 50, 0.3);
      s.motes(e, COLORS.candle, 3, 10, 30);
      break;
    case "stream":
      if (e.type === Missile.Net) s.stream(e, "hook", COLORS.iron, 5);
      else s.stream(e, "mote", COLORS.candle, 12);
      break;
    case "mended":
      // One soft halo, and candle flames.
      s.flash(e, COLORS.heal, 150, 44, 0.5);
      s.shape(e, "ring", 34, Math.PI, 0, COLORS.heal, 0.6);
      s.motes(e, COLORS.candle, 5, 14);
      break;
    case "circleLaid": {
      const radius = e.radius || 90;
      s.shape(e, "wave", radius, Math.PI, 0, COLORS.heal, 0.45);
      s.flash(e, COLORS.heal, 230, 12, 0.35);
      s.beams(e, COLORS.heal, 6, radius * 0.7, 110);
      s.motes(e, COLORS.candle, 8, radius * 0.6);
      break;
    }
    case "circleMotes":
      s.motes(e, COLORS.candle, 1, (e.radius || 90) * 0.7);
      break;
    case "soothed":
      s.motes(e, COLORS.heal, 2, 12);
      s.flash(e, COLORS.heal, 60, 40, 0.3);
      break;
    case "flash": {
      const { range } = CLASSES[HeroClass.Cleric].skills[2];
      s.shape(e, "window", range, Math.PI, 0, main(COLORS.light), 1.1);
      s.shape(e, "fork", range, Math.PI, 40, main(COLORS.light), 0.38);
      s.flash(e, main(COLORS.light), 330, 40, 0.26);
      s.flash(e, COLORS.white, 130, 40, 0.3);
      s.sparks(e, spark(COLORS.light), 10, { speed: 270, up: 60, z: 40, ring: 10, gravity: 260 });
      s.mark(e, "branch", range * 0.6, DARK, 1.6, 0.7);
      s.smoke(e, 3, 26, 30);
      break;
    }
    case "burn":
      s.flash(e, main(COLORS.light), 110, chest, 0.2);
      s.sparks(e, spark(COLORS.light), 5, { z: chest, angle: e.angle, half: 0.9, speed: 230 });
      break;

    case "inspire": {
      const { range } = CLASSES[HeroClass.Cleric].skills[3];
      s.shape(e, "wave", range, Math.PI, 0, COLORS.gold, 0.6);
      s.shape(e, "ring", range, Math.PI, 0, COLORS.candle, 0.7);
      s.shape(e, "rays", 40, Math.PI, 0, COLORS.gold, 0.7);
      s.flash(e, COLORS.candle, 220, 46, 0.35);
      s.motes(e, COLORS.gold, 12, range * 0.6, 10);
      break;
    }
    case "newDawn": {
      // The sun comes up on the floor, and its light stands over everybody in reach.
      const { range } = CLASSES[HeroClass.Cleric].skills[4];
      s.shape(e, "window", range, Math.PI, 0, COLORS.gold, 1.4);
      s.shape(e, "wave", range, Math.PI, 0, COLORS.candle, 0.8);
      s.shape(e, "rays", 60, Math.PI, 0, COLORS.gold, 1.2);
      s.flash(e, COLORS.candle, 420, 50, 0.6);
      s.flash(e, COLORS.white, 160, 50, 0.35);
      s.beams(e, COLORS.candle, 12, range * 0.8, 170);
      s.motes(e, COLORS.gold, 18, range * 0.7);
      break;
    }

    // The Ranger.
    case "fireArrow":
      s.flash({ ...e, ...ahead(e, 14) }, COLORS.ember, 120, 44, 0.18);
      s.sparks(e, COLORS.ember, 7, {
        z: 44,
        angle: e.angle,
        half: 0.5,
        speed: 210,
        up: 40,
        ring: 14,
      });
      s.smoke({ ...e, ...ahead(e, 14) }, 2, 16, 48);
      break;
    case "emberTrail":
      s.burst(e, {
        sprite: "glow",
        tint: COLORS.ember,
        cool: COLORS.rust,
        count: 2,
        speed: 22,
        up: 26,
        gravity: 0,
        life: 0.4,
        from: 15,
        to: 4,
        z: 45,
        ring: 3,
        alpha: 0.9,
      });
      s.smoke(e, 1, 9, 48);
      break;
    case "ignite":
      s.flash(e, COLORS.ember, 150, chest, 0.22);
      s.sparks(e, COLORS.ember, 10, { z: chest, speed: 170, up: 110 });
      s.debris(e, "chip", COLORS.wood, 2, 5, chest);
      s.smoke(e, 2, 20, chest);
      break;
    case "flames":
      // Small tongues that climb the body, and a little smoke over them.
      s.burst(e, {
        sprite: "glow",
        tint: COLORS.ember,
        cool: COLORS.rust,
        count: e.boss ? 5 : 3,
        speed: 10,
        up: 60,
        gravity: 0,
        life: 0.5,
        from: e.boss ? 30 : 20,
        to: 5,
        z: chest * 0.5,
        ring: e.boss ? 22 : 9,
        alpha: 0.85,
      });
      s.sparks(e, COLORS.ember, 1, { z: chest, speed: 40, up: 120, gravity: 60 });
      s.smoke(e, 1, 12, chest + 22);
      break;
    case "arrowRain":
      // They go up, and come down where the rain is.
      s.flash({ ...e, ...ahead(e, 10) }, main(COLORS.shade), 150, 60);
      s.sparks(e, spark(COLORS.silver), 12, {
        z: 60,
        speed: 50,
        up: 420,
        gravity: 0,
        life: 0.4,
        from: 34,
        to: 16,
        ring: 8,
      });
      break;
    case "rainBegins": {
      const radius = e.radius || 110;
      s.shape(e, "wave", radius, Math.PI, 0, COLORS.feather, 0.45);
      s.shape(e, "ring", radius, Math.PI, 0, COLORS.silver, 0.5);
      break;
    }
    case "rainFalls": {
      // One of them strikes the floor, anywhere in the circle.
      const at = s.within(e, e.radius || 110);
      s.sparks(at, COLORS.silver, 2, { z: 3, speed: 60, up: 80, life: 0.25 });
      s.debris(at, "chip", COLORS.wood, 1, 4, 3);
      s.dust(at, 1, 24, 10);
      break;
    }
    case "shot":
    case "volley": {
      const volley = e.kind === "volley";
      // Wisps off the feathers.
      s.burst(e, {
        sprite: "feather",
        tint: main(COLORS.feather),
        count: volley ? 7 : 2,
        speed: volley ? 90 : 50,
        up: 14,
        gravity: 40,
        life: volley ? 0.5 : 0.35,
        from: 10,
        to: 5,
        z: 44,
        ring: 14,
        angle: e.angle,
        half: volley ? 0.7 : 0.5,
        alpha: 0.75,
      });
      if (!volley) break;
      s.flash({ ...e, ...ahead(e, 14) }, main(COLORS.shade), 110, 44);
      s.sparks(e, spark(COLORS.silver), 9, {
        z: 44,
        angle: e.angle,
        half: 0.36,
        speed: 330,
        up: 8,
        gravity: 0,
        ring: 16,
        life: 0.26,
        from: 34,
        to: 20,
      });
      break;
    }
    case "arrowTrail":
      s.burst(e, {
        sprite: "feather",
        tint: main(COLORS.feather),
        count: 1,
        speed: 14,
        up: 6,
        gravity: 30,
        life: 0.3,
        from: 5,
        to: 2,
        z: 45,
        angle: e.angle,
        half: 0.8,
        alpha: 0.5,
      });
      break;
    case "pierce":
      s.flash(e, spark(COLORS.silver), 60, chest, 0.12);
      // On through the body, and splinters back.
      s.sparks(e, spark(COLORS.silver), 4, {
        z: chest,
        angle: e.angle,
        half: 0.3,
        speed: 260,
        up: 50,
      });
      s.debris(e, "chip", COLORS.wood, 2, 5, chest);
      break;
    case "wall":
      if (e.type === Missile.FireArrow) {
        s.flash(e, COLORS.ember, 110, 44, 0.18);
        s.sparks(e, COLORS.ember, 6, { z: 44, angle: e.angle + Math.PI, half: 1.3 });
        s.mark(e, "scorch", 14, DARK, 0.9, 0.7);
      } else if (e.type === Missile.Orb) {
        s.flash(e, main(COLORS.violet), 140, 44, 0.18);
        s.sparks(e, spark(COLORS.moon), 7, { z: 44, angle: e.angle + Math.PI, half: 1.3 });
      } else if (e.type === Missile.Light) {
        s.flash(e, main(COLORS.light), 110, 44, 0.18);
        s.sparks(e, spark(COLORS.light), 6, { z: 44, angle: e.angle + Math.PI, half: 1.3 });
        s.mark(e, "branch", 18, DARK, 0.9, 0.7);
      } else {
        s.debris(e, "chip", COLORS.wood, 2, 5, 44);
        s.sparks(e, spark(COLORS.spark), 3, {
          z: 44,
          angle: e.angle + Math.PI,
          half: 1,
          speed: 110,
        });
      }
      s.debris(e, "chip", COLORS.stone, 2, 6, 40);
      s.dust(e, 1, 30, 12);
      break;
    case "fizzle":
      if (e.type === Missile.Orb) {
        s.flash(e, main(COLORS.violet), 70, 44, 0.15);
        s.sparks(e, spark(COLORS.moon), 3, { z: 44, speed: 80, up: 40 });
      } else if (e.type === Missile.Light) {
        s.flash(e, main(COLORS.light), 60, 44, 0.15);
        s.sparks(e, spark(COLORS.light), 3, { z: 44, speed: 80, up: 40 });
      } else {
        s.dust({ ...e, ...ahead(e, 12) }, 1, 25, 12);
        s.debris({ ...e, ...ahead(e, 12) }, "chip", COLORS.wood, 1, 4, 8);
      }
      break;
    case "snare":
      s.dust(e, 2, 40, 16);
      s.sparks(e, COLORS.spark, 3, { z: 44, angle: e.angle, half: 0.4, up: 60 });
      break;
    case "netLands": {
      const radius = e.radius || 80;
      s.shape(e, "snap", radius, Math.PI, 0, COLORS.rope, 0.45);
      // Iron on stone, all round the rim.
      s.sparks(e, COLORS.spark, 10, { ring: radius, speed: 60, up: 110, z: 2, life: 0.35 });
      s.debris(e, "hook", COLORS.iron, 4, 9, 6);
      s.dust(e, 6, 30, 20, radius * 0.9);
      break;
    }
    case "stealth":
      s.shape(e, "swirl", 70, Math.PI, 0, COLORS.shade, 0.75);
      // Ink from all around closes over the hero.
      s.burst(e, {
        sprite: "puff",
        tint: COLORS.ink,
        count: 14,
        speed: 62,
        up: 30,
        gravity: 0,
        life: 0.75,
        from: 34,
        to: 20,
        z: 8,
        ring: 52,
        turn: Math.PI,
        alpha: 0.95,
      });
      s.motes(e, 0xd9c4ff, 4, 28, 20);
      break;
    case "appear":
      s.burst(e, {
        sprite: "puff",
        tint: COLORS.ink,
        count: 7,
        speed: 60,
        up: 24,
        gravity: 0,
        life: 0.55,
        from: 16,
        to: 32,
        z: 20,
        alpha: 0.9,
      });
      s.motes(e, 0xd9c4ff, 3, 16, 24);
      break;

    // The Battlemage.
    case "orb":
      s.flash({ ...e, ...ahead(e, 16) }, main(COLORS.violet), 110, 52, 0.18);
      s.sparks(e, spark(COLORS.moon), 4, { z: 52, angle: e.angle, half: 0.6, up: 30, ring: 14 });
      break;
    case "orbTrail":
      s.burst(e, {
        sprite: "mote",
        tint: main(COLORS.violet),
        count: 1,
        speed: 16,
        up: 10,
        gravity: 0,
        life: 0.4,
        from: 12,
        to: 4,
        z: 46,
        ring: 4,
        alpha: 0.7,
      });
      break;
    case "orbBursts":
      s.flash(e, main(COLORS.violet), 190, chest, 0.2);
      s.flash(e, COLORS.moon, 80, chest, 0.16);
      s.shape(e, "ring", ORB_BURST, Math.PI, 0, COLORS.moon, 0.32);
      s.sparks(e, spark(COLORS.moon), 9, { z: chest, speed: 190, up: 50 });
      s.smoke(e, 1, 16, chest);
      break;
    case "moonCast":
      s.flash({ ...e, ...ahead(e, 12) }, COLORS.moon, 150, 70, 0.3);
      s.motes(e, COLORS.moon, 5, 12, 50);
      break;
    case "moonLaid": {
      const radius = e.radius || PILLAR_RADIUS;
      s.shape(e, "ring", radius, Math.PI, 0, COLORS.moon, 0.35);
      s.motes(e, COLORS.moon, radius >= MOONRISE_RADIUS ? 14 : 6, radius * 0.8);
      break;
    }
    case "moonFalls": {
      const radius = e.radius || PILLAR_RADIUS;
      const big = !!e.big;
      s.shape(e, "column", radius, Math.PI, 0, COLORS.moon, big ? 0.9 : 0.55);
      s.shape(e, "wave", radius * (big ? 1.15 : 1.05), Math.PI, 0, COLORS.moon, big ? 0.6 : 0.4);
      s.flash(e, COLORS.moon, radius * 4, 20, big ? 0.35 : 0.24);
      s.flash(e, COLORS.violet, radius * 5, 50, big ? 0.5 : 0.3);
      s.beams(e, COLORS.moon, big ? 14 : 6, radius * 0.8, big ? 200 : 130);
      s.dust(e, big ? 12 : 6, radius, 26, radius * 0.6);
      s.sparks(e, COLORS.moon, big ? 16 : 8, { ring: radius * 0.6, speed: 130, up: 130, z: 4 });
      s.mark(e, "branch", radius * (big ? 0.8 : 0.6), DARK, big ? 3 : 1.8, 0.6);
      break;
    }
    case "tide": {
      const { range } = CLASSES[HeroClass.Battlemage].skills[1];
      s.shape(e, "wave", range, Math.PI, 0, COLORS.moon, 0.55);
      s.shape(e, "ring", range * 0.7, Math.PI, 0, COLORS.violet, 0.45);
      s.flash(e, main(COLORS.moon), 260, 40, 0.24);
      s.burst(e, {
        sprite: "puff",
        tint: COLORS.moon,
        count: 12,
        speed: 190,
        up: 6,
        gravity: 0,
        life: 0.5,
        from: 12,
        to: 26,
        z: 5,
        ring: 22,
        alpha: 0.4,
      });
      s.dust(e, 7, 130, 22, 20);
      break;
    }
    case "beam":
      s.shape(e, "ray", BEAM_SIDE, Math.PI, 44, COLORS.moon, 0.42);
      s.flash({ ...e, ...ahead(e, 14) }, main(COLORS.moon), 170, 48, 0.24);
      if (e.to) {
        const end = { ...e, x: e.to.x, y: e.to.y };
        s.flash(end, COLORS.violet, 130, 44, 0.24);
        s.sparks(end, COLORS.moon, 7, { z: 44, angle: e.angle + Math.PI, half: 1.2, speed: 190 });
      }
      break;
    case "mark":
      s.flash({ ...e, ...ahead(e, 12) }, COLORS.moon, 120, 64, 0.3);
      s.motes(e, COLORS.violet, 4, 10, 54);
      break;
    case "moonlit":
      s.flash(e, COLORS.moon, 120, chest, 0.2);
      s.sparks(e, COLORS.moon, 6, { z: chest, speed: 190, up: 70 });
      s.motes(e, COLORS.violet, 2, 8, chest);
      break;

    // The Rogue.
    case "twinCut": {
      const { range, cos } = CLASSES[HeroClass.Rogue].attack;
      s.shape(e, "cuts", range * 0.95, Math.acos(cos), 30, color, 0.26);
      s.dust(e, 1, 26, 12, 8);
      break;
    }
    case "lunge":
      if (e.to) {
        // Her scarf marks the way there and back.
        s.stream(e, "cloth", color, 9);
        s.dust({ ...e, x: e.to.x, y: e.to.y }, 4, 60, 20, 8);
      }
      s.dust(e, 4, 60, 20, 8);
      break;
    case "stab":
      s.flash(e, e.blind ? COLORS.copper : main(COLORS.silver), e.blind ? 130 : 85, chest, 0.16);
      for (const way of [0.8, -0.8]) {
        const to = { z: chest, angle: e.angle + way, half: 0.2, speed: 240, up: 20 };
        s.sparks(e, e.blind ? COLORS.copper : spark(COLORS.silver), e.blind ? 5 : 3, to);
      }
      s.smoke(e, 1, 12, chest);
      break;
    case "trip": {
      const { range, cos } = CLASSES[HeroClass.Rogue].skills[1];
      // Low over the floor, and the dust it throws up.
      s.shape(e, "claw", range, Math.acos(cos), 4, COLORS.bone, 0.3);
      s.burst(e, {
        sprite: "puff",
        tint: COLORS.dust,
        count: 11,
        speed: 120,
        up: 8,
        gravity: 0,
        life: 0.55,
        from: 12,
        to: 28,
        z: 4,
        ring: 30,
        angle: e.angle,
        half: Math.acos(cos),
        alpha: 0.75,
      });
      break;
    }
    case "tripped":
      s.dust(e, 4, 60, 20, 8);
      s.sparks(e, COLORS.bone, 3, { z: 8, speed: 90, up: 60 });
      break;
    case "soot":
      s.burst(e, {
        sprite: "puff",
        tint: COLORS.soot,
        count: 18,
        speed: 74,
        up: 34,
        gravity: 0,
        life: 0.8,
        from: 18,
        to: 44,
        z: 14,
        ring: 10,
        alpha: 0.9,
      });
      s.dust(e, 4, 60, 22, 10);
      break;
    case "quickHands":
      s.shape(e, "rays", 20, Math.PI, 0, COLORS.copper, 0.5);
      s.flash(e, COLORS.copper, 130, 40, 0.25);
      s.sparks(e, COLORS.copper, 8, { ring: 20, turn: QUARTER, speed: 130, up: 30, z: 34 });
      break;
    case "quickTrail":
      s.sparks(e, COLORS.copper, 1, { angle: e.angle + Math.PI, half: 0.5, z: 26, speed: 50 });
      break;
    case "everywhere":
      s.shape(e, "wave", CLASSES[HeroClass.Rogue].skills[4].range, Math.PI, 0, COLORS.copper, 0.6);
      s.shape(e, "swirl", 60, Math.PI, 0, COLORS.bone, 0.6);
      s.flash(e, COLORS.silver, 200, 40, 0.25);
      s.dust(e, 8, 110, 24, 12);
      break;
    case "afterImage":
      // The figure itself is drawn by afterImages.ts.
      s.dust(e, 2, 50, 14, 6);
      break;

    // Every hero.
    case "dodge":
      s.dust(e, 4, 50, 20);
      break;
    case "dodgeTrail":
      // Strips of a cloak in the player's colour mark where the hop went.
      s.burst(e, {
        sprite: "cloth",
        tint: color,
        cool: COLORS.ink,
        count: 1,
        speed: 24,
        up: 0,
        gravity: 30,
        life: 0.4,
        from: 40,
        to: 30,
        z: 32,
        angle: e.angle,
        half: 0.12,
        alpha: 0.85,
      });
      break;
    case "dodgeEnd":
      s.shape(e, "ring", 24, Math.PI, 0, COLORS.dust, 0.22, 0.6);
      s.dust(e, 4, 70, 18, 6);
      break;
    case "potion":
      s.shape(e, "ring", 34, Math.PI, 0, COLORS.heal, 0.5);
      s.flash(e, COLORS.heal, 130, 44, 0.4);
      s.beams(e, COLORS.heal, 3, 12, 90);
      s.motes(e, COLORS.gold, 6, 13);
      break;
    case "hurt":
      s.flash(e, COLORS.spark, e.big ? 140 : 75, 44, 0.12);
      s.sparks(e, COLORS.spark, e.big ? 11 : 5, { z: 44 });
      if (e.big) {
        s.smoke(e, 3, 22, 36);
        s.dust(e, 3, 70, 20, 8);
      }
      break;
    case "downed":
      s.dust(e, 7, 65, 28, 8);
      s.smoke(e, 4, 30, 30);
      s.flash(e, color, 150, 30, 0.3);
      s.sparks(e, color, 6, { z: 40 });
      s.mark(e, "cracks", 30, DARK, 2);
      break;
    case "reviving":
      s.motes(e, COLORS.candle, 1, 20, 4);
      s.beams(e, COLORS.gold, 1, 16, 70);
      break;
    case "revived":
      s.shape(e, "ring", 40, Math.PI, 0, color, 0.5);
      s.shape(e, "rays", 26, Math.PI, 0, COLORS.gold, 0.9);
      s.shape(e, "wave", 66, Math.PI, 0, COLORS.gold, 0.55);
      s.flash(e, COLORS.gold, 100, 50, 0.45);
      s.beams(e, COLORS.gold, 4, 24, 130);
      s.motes(e, COLORS.candle, 12, 20);
      break;

    // The fiends.
    case "spawn":
      s.dust(e, 4, 45, 22, 8);
      break;
    case "hit":
      s.debris(e, "bead", s.fiendTint(e.type), e.boss ? 4 : 2, 8, chest);
      s.sparks(e, COLORS.spark, 1, { z: chest });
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
      s.debris(e, e.boss === EnemyType.Hog ? "shard" : "chip", bits, 8, 12, 10);
      s.sparks(e, glow, 16, { speed: 300, ring: 24, up: 150, z: 6, life: 0.45 });
      s.mark(e, "cracks", radius * 0.9, DARK, 3.2, 0.6);
      if (e.kind === "hammer") s.mark(e, "scorch", radius * 0.6, DARK, 3.2, 0.5);
      break;
    }
    case "bellLands":
      // Heavy bronze on stone: dust driven out to the ring, chips, and the toll as rings of brass.
      s.flash(e, COLORS.lantern, 340, 16, 0.3);
      s.shape(e, "brass", e.radius || 80, Math.PI, 0, COLORS.shout, 0.6);
      s.shape(e, "brass", (e.radius || 80) * 0.6, Math.PI, 0, COLORS.shout, 0.7);
      s.dust(e, 20, 105, 36, 20);
      s.smoke(e, 3, 34, 10);
      s.debris(e, "chip", COLORS.stone, 14, 11, 6);
      s.sparks(e, COLORS.spark, 14, { speed: 230, ring: 22, up: 90, z: 4, life: 0.4 });
      s.mark(e, "cracks", 52, DARK, 3.2, 0.6);
      break;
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
      s.motes(e, COLORS.gold, 14, 40, 20);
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
