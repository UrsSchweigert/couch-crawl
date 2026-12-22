/** When a struck fiend lights up. No Phaser, so it is tested in Node. */

export const FLASH_MS = 100;
/** A boss is struck all the time: it rests between flashes, so that it can still be seen. */
export const BOSS_REST_MS = 350;
/** Screened over the picture: it brightens, and the figure stays to be seen. */
export const FLASH_TINT = 0x606060;

/** Until when a fiend that has just been hit is lit; `until`: the end of its last flash. */
export function flashAfterHit(until: number, now: number, boss: boolean): number {
  if (boss && until > 0 && now < until + BOSS_REST_MS) return until;
  return now + FLASH_MS;
}
