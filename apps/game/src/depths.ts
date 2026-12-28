/**
 * At what depth the marks, shadows and effects of the room are drawn, for all who draw them and for
 * `?measure=why`, which tells them apart by it (whyCuts.ts). Below 0 lies on the floor; figures and
 * walls have the distance down the screen, which stays far under 40000. No Phaser.
 */
export const FLOOR_DEPTH = -10;
export const SHADE_DEPTH = FLOOR_DEPTH + 0.4;
/** The shadows figures cast, over the soft ones and still under every mark and ring. */
export const CAST_DEPTH = FLOOR_DEPTH + 0.45;
/** Drawn under the figures and over the floor. */
export const MARK_DEPTH = -5;
/** Of what the heroes shoot and lay: under the warnings (enemyView.ts), over the floor. */
export const MISSILE_FLOOR_DEPTH = -4.7;
export const MISSILE_AIR_DEPTH = 40000;
/** Above the hero arcs (-5) and under the warnings (-4). */
export const EFFECT_FLOOR_DEPTH = -4.5;
/** Over the figures, under the enemies' health bars (50000). */
export const EFFECT_AIR_DEPTH = 40001;
/**
 * The names and health bars of the heroes are as deep as their figures, and up here while the
 * Supper bell, the King's hammer or a burning coal is in the room, which would hide them.
 */
const LABEL_DEPTH = 45000;
export const labelDepth = (depth: number, lifted: boolean): number =>
  lifted ? LABEL_DEPTH + depth / 1000 : depth;
