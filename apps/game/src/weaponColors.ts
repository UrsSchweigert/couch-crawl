/**
 * The colours of a hero's attacks by the look of the weapon (gear.ts, `lookOf`): the light in the
 * rendered weapons (tools/blender/warrior.py, heroes.py). No Phaser, so it is tested in Node.
 * None may be the red of the warnings (enemyView.ts).
 */
export interface WeaponColors {
  /** Of the arc, a bolt's light and an arrow's trail. */
  main: number;
  /** Lighter: sparks and the edge. */
  spark: number;
  /** Darker: what is behind them. */
  deep: number;
}

/** Fine and rare: pale blue light. */
export const FINE: WeaponColors = { main: 0x4db8ff, spark: 0xb4e6ff, deep: 0x1c5fd8 };
/** Epic and legendary: gilt with a burning core. */
export const GRAND: WeaponColors = { main: 0xff9420, spark: 0xffcf66, deep: 0xc85c10 };

/** Undefined for a plain weapon: every ability then keeps the colours of its own. */
export const weaponColors = (look: number | undefined): WeaponColors | undefined =>
  look === 2 ? GRAND : look === 1 ? FINE : undefined;
