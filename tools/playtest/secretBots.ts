/**
 * How the bots solve a floor's secret and who of them takes a shrine. They know where the secret
 * is and how each kind works, which people first have to find out: their times are a lower bound.
 */
import {
  EnemyState,
  STONE_TICKS,
  TICK_RATE,
  isBoss,
  lineOfSight,
  secretFound,
  shrineUsed,
  standingShrines,
  type Enemy,
  type Hero,
  type Point,
  type World,
} from "@couch-crawl/sim";

/** So long the party tries before it leaves a secret be. */
export const SECRET_TICKS = 120 * TICK_RATE;
/** So close a hero must come by a shrine to go for it, and so far from it nothing may be left. */
export const SHRINE_DETOUR = 200;

const away = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The chalk barrels that still stand. */
export const chalkLeft = (world: World): Point[] =>
  (world.room.secret?.containers ?? [])
    .filter((i) => !world.broken[i])
    .map((i) => world.room.containers[i]!);

/** Where the party gathers for the floor's secret; nothing when there is none left to find. */
export function secretPlace(world: World): Point | undefined {
  const { secret } = world.room;
  return secret && !secretFound(world) ? secret.chamber : undefined;
}

/**
 * Who stands where for the floor's secret, by slot; whoever is not named waits in the middle of
 * the chamber. For the chalk barrels nobody has to stand anywhere.
 */
export function secretPosts(world: World, able: readonly Hero[]): Map<number, Point> {
  const posts = new Map<number, Point>();
  const { secret } = world.room;
  const [first] = able;
  if (!secret || !first || secretFound(world)) return posts;
  const { step, stands, lit, ring } = world.secret;
  if (ring) {
    // Solved: now it wants many of them together.
    able.forEach(({ slot }, i) => {
      const angle = (i * Math.PI * 2) / able.length;
      const { x, y } = secret.chamber;
      posts.set(slot, { x: x + Math.cos(angle) * 40, y: y + Math.sin(angle) * 40 });
    });
    return posts;
  }
  if (secret.kind === "wall") {
    posts.set(first.slot, step === 0 ? secret.spots[0]! : secret.chest!);
  } else if (secret.kind === "stones") {
    const next = secret.order.indexOf(step + 1);
    const [on, ticks] = stands[first.slot] ?? [-1, 0];
    // A stone counts once for each time one steps onto it: off it, and on again.
    posts.set(
      first.slot,
      on === next && ticks > STONE_TICKS ? secret.chamber : secret.spots[next]!,
    );
  } else if (secret.kind === "lamps") {
    // One lamp each; with fewer than three heroes, whichever of their own goes out first.
    able.slice(0, secret.spots.length).forEach((hero, rank) => {
      const own = secret.spots.map((_, i) => i).filter((i) => i % able.length === rank);
      const next = own.reduce((a, b) => (lit[b]! < lit[a]! ? b : a));
      posts.set(hero.slot, secret.spots[next]!);
    });
  }
  return posts;
}

/** A boss that is up and about, also while a shield keeps everything off it. */
export const bossAwake = (world: World): boolean =>
  world.enemies.some(
    (e) =>
      isBoss(e.type) &&
      e.health > 0 &&
      e.state !== EnemyState.Asleep &&
      e.state !== EnemyState.Dying,
  );

/**
 * Who goes to which shrine, by slot: the nearest one without a boon that has it in sight, once the
 * packs and fiends around it are beaten.
 */
export function shrineClaims(world: World, foes: readonly Enemy[]): Map<number, Point> {
  const claims = new Map<number, Point>();
  const { room } = world;
  standingShrines(world).forEach((shrine, i) => {
    if (shrineUsed(world, i)) return;
    const close = (at: Point): boolean => away(at, shrine) <= SHRINE_DETOUR;
    if (foes.some(close) || room.packs.some((p, n) => !world.packsSpawned[n] && close(p))) return;
    const taker = world.heroes
      .filter((h): h is Hero => !!h && h.health > 0 && !h.away && h.shrineTicks === 0)
      .filter((h) => !claims.has(h.slot) && close(h) && lineOfSight(room, h, shrine))
      .sort((a, b) => away(a, shrine) - away(b, shrine))[0];
    if (taker) claims.set(taker.slot, shrine);
  });
  return claims;
}
