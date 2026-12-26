/** What the soak test and the capacity test share: the bots' heads, and enemies that never run out. */
import { EntityKind } from "@couch-crawl/protocol";
import { EnemyType, addEnemy, type HeroInput } from "@couch-crawl/sim";
import type { MouseControl } from "../../apps/game/src/mouse";
import type { ClientNet } from "../../apps/game/src/netcode";
import type { Session } from "../../services/game/src/session";

/** The next input of a bot that walks from pack to pack and fights; undefined before it has a hero. */
export function hunt(client: ClientNet, mouse: MouseControl, now: number): HeroInput | undefined {
  const own = client.own;
  if (!own || client.slot === undefined) return undefined;
  const foes = client
    .others()
    .filter((e) => e.kind === EntityKind.Enemy)
    .map((e) => ({ id: e.id, x: e.x, y: e.y, radius: 16 }));
  const near = foes
    .map((foe) => ({ foe, d: Math.hypot(foe.x - own.x, foe.y - own.y) }))
    .sort((a, b) => a.d - b.d)[0];
  if (mouse.target === undefined && near && near.d < 400) {
    mouse.leftPress(near.foe, foes);
    mouse.leftRelease();
  } else if (mouse.target === undefined && !mouse.destination) {
    // Everybody to the same pack, a different one every twenty seconds.
    const spot = client.room.packs[Math.floor(now / 20_000) % client.room.packs.length];
    if (spot) {
      mouse.leftPress(spot, []);
      mouse.leftRelease();
    }
  }
  return mouse.input({ stickX: 0, stickY: 0, buttons: 0 }, own, foes, client.room);
}

/** Tops the enemies up around the party, and lets nobody fall. */
export function reinforce(session: Session, wanted: number): void {
  const heroes = session.world.heroes.filter((h) => h !== undefined);
  for (const hero of heroes) hero.health = 100;
  for (let i = session.world.enemies.length; i < wanted && heroes.length > 0; i++) {
    const hero = heroes[i % heroes.length]!;
    const type = i % 7 === 0 ? EnemyType.Boulderback : EnemyType.Mudling;
    if (!addEnemy(session.world, type, hero.x, hero.y)) return;
  }
}

/** Takes away the enemies that the party has left behind: a world holds only so many. */
export function forgetFar(session: Session, distance: number): void {
  const { world } = session;
  const heroes = world.heroes.filter((h) => h !== undefined);
  const near = world.enemies.filter((e) =>
    heroes.some((h) => Math.hypot(e.x - h.x, e.y - h.y) <= distance),
  );
  if (near.length < world.enemies.length) world.enemies = near;
}
