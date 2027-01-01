/**
 * The pale figures of a Rogue who is everywhere at once: one beside each fiend she strikes, gone again
 * in a moment. And her leap: the server lets her stay where she is, only the picture goes.
 */
import type Phaser from "phaser";
import { HERO_GLOW, fit, hasPage, sprite } from "./art";
import { facing } from "./anim";
import { type EffectEnemy, type EffectHero, leapTo } from "./effectsEvents";
import { Action } from "@couch-crawl/sim";
import { toScreen } from "./view";

const PAGE = "rogue";
const LASTS_MS = 300;
const PALE = 0xd6dcec;
const OWN_ALPHA = 0.75;
const OTHERS_ALPHA = 0.4;

interface AfterImage {
  image: Phaser.GameObjects.Image;
  from: number;
  alpha: number;
}

export class AfterImages {
  private readonly images: AfterImage[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  add(at: { x: number; y: number; angle: number; own: boolean }, now: number): void {
    if (!hasPage(this.scene, PAGE)) return;
    let free = this.images.find((i) => now - i.from >= LASTS_MS);
    if (!free) {
      free = { image: sprite(this.scene, "shade").setTint2(HERO_GLOW), from: now, alpha: 1 };
      this.images.push(free);
    }
    free.from = now;
    free.alpha = at.own ? OWN_ALPHA : OTHERS_ALPHA;
    const way = toScreen(Math.cos(at.angle), Math.sin(at.angle));
    const feet = toScreen(at.x, at.y);
    const frame = `${PAGE}_swing_${facing(way.x, way.y)}_04`;
    fit(free.image.setTexture(PAGE, frame))
      .setPosition(feet.x, feet.y)
      .setDepth(at.x + at.y)
      .setTint(PALE)
      .setVisible(true);
  }

  update(now: number): void {
    for (const { image, from, alpha } of this.images) {
      const done = (now - from) / LASTS_MS;
      image.setVisible(done < 1).setAlpha(alpha * (1 - done * done));
    }
  }
}

/** There and back. */
const LEAP_MS = 200;
/** She stops this far before the middle of the fiend. */
const SHORT = 26;

interface Offset {
  x: number;
  y: number;
}

/** Where the picture of whoever leaps is, as against where they stand, in world units. */
export class Leaps {
  private readonly leaps = new Map<number, { from: number; x: number; y: number }>();
  private readonly actions = new Map<number, number>();

  of(hero: EffectHero, enemies: () => readonly EffectEnemy[], now: number): Offset {
    if (hero.action === Action.Lunge && this.actions.get(hero.slot) !== Action.Lunge) {
      const enemy = leapTo(hero, enemies());
      if (enemy) {
        const [dx, dy] = [enemy.x - hero.x, enemy.y - hero.y];
        const share = Math.max(0, 1 - SHORT / Math.max(Math.hypot(dx, dy), 1));
        this.leaps.set(hero.slot, { from: now, x: dx * share, y: dy * share });
      }
    }
    this.actions.set(hero.slot, hero.action);
    const leap = this.leaps.get(hero.slot);
    const done = leap ? (now - leap.from) / LEAP_MS : 1;
    if (!leap || done >= 1 || hero.health <= 0) return { x: 0, y: 0 };
    // Quickly there, for a blink beside it, and back.
    const share = Math.min(Math.sin(Math.PI * done) * 1.25, 1);
    return { x: leap.x * share, y: leap.y * share };
  }
}
