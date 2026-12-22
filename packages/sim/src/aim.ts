/** Aim assist of the keyboard scheme: attacks go to the nearest target roughly ahead. */

export interface Target {
  id: number;
  x: number;
  y: number;
  radius: number;
  health: number;
  /** Nothing hurts it now, so nobody aims at it by themselves. */
  immune?: boolean;
}

/** World units a target may be away to be picked. */
export const AIM_ASSIST_RANGE = 240;
/** Targets up to this angle to either side of the facing direction count as ahead. */
export const AIM_ASSIST_HALF_ANGLE = Math.PI / 3;

const MIN_COSINE = Math.cos(AIM_ASSIST_HALF_ANGLE);

/**
 * Unit vector towards the nearest target in range and ahead, or the facing direction when
 * there is none. On equal distance the target listed first wins. With `shot`, the range of an
 * archer or healer, somebody not ahead counts too when nobody is: they shoot while backing off.
 */
export function assistAim(
  from: { x: number; y: number; facingX: number; facingY: number },
  targets: readonly Target[],
  shot?: number,
): { x: number; y: number } {
  let best = { x: from.facingX, y: from.facingY };
  let bestDistance = Infinity;
  let aside: { x: number; y: number } | undefined;
  let asideDistance = Infinity;
  for (const target of targets) {
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (target.health <= 0 || target.immune) continue;
    if (distance === 0 || distance > (shot ?? AIM_ASSIST_RANGE) || distance >= bestDistance)
      continue;
    if ((dx * from.facingX + dy * from.facingY) / distance < MIN_COSINE) {
      if (distance < asideDistance) {
        aside = { x: dx / distance, y: dy / distance };
        asideDistance = distance;
      }
      continue;
    }
    best = { x: dx / distance, y: dy / distance };
    bestDistance = distance;
  }
  return shot !== undefined && bestDistance === Infinity && aside ? aside : best;
}
