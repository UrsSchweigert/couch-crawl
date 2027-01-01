/**
 * A party of bots that plays a whole run by itself, to be watched (`?watch` in the game on the dev
 * server) or tested: it picks boons in the camps, and it cannot get stuck for good. The playtests
 * do not use it, since it helps where the bots alone would not get on.
 */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  HERO_RADIUS,
  RunResult,
  TICK_RATE,
  addHero,
  catchUp,
  collide,
  createWorld,
  doneShopping,
  generateFloor,
  hallOf,
  isBoss,
  pickBoon,
  step,
  type Hero,
  type Room,
  type World,
} from "@couch-crawl/sim";
import { FloorPlan, botShops, guard, newBot, type Bot, type Profile } from "./bots";

/** The films and pictures of `tools/media` go by seed and tick with these six: leave them as they are. */
export const WATCHED: readonly HeroClassValue[] = [
  HeroClass.Warrior,
  HeroClass.Warrior,
  HeroClass.Cleric,
  HeroClass.Cleric,
  HeroClass.Ranger,
  HeroClass.Ranger,
];

/** Nothing found, hurt or beaten for so long: the party is set down where it was going. */
export const STUCK_TICKS = 60 * TICK_RATE;
/** Into the camp until the first bot picks its card, and from one bot to the next. */
const READ_TICKS = 3 * TICK_RATE;
const NEXT_TICKS = TICK_RATE / 2;

export interface PartyOptions {
  profile: Profile;
  /** The party cannot be wiped: the last one standing takes no damage until somebody is up again. */
  safe: boolean;
}

/** A new run with the party in it, from floor 0 or further down. */
export function watchedWorld(
  seed: number,
  level: number,
  puzzle = 0,
  quests = 0,
  classes: readonly HeroClassValue[] = WATCHED,
): World {
  const world = createWorld(seed, generateFloor(seed, level));
  world.spawnPacks = true;
  world.puzzle = puzzle;
  world.quests = quests;
  classes.forEach((heroClass, slot) => {
    addHero(world, slot, heroClass);
    catchUp(world, world.heroes[slot]!);
  });
  return world;
}

export class BotParty {
  /** How often it had to be helped, and where. */
  readonly helped: string[] = [];
  private readonly bots: Bot[];
  private plan: FloorPlan | undefined;
  private room: Room | undefined;
  private camped = 0;
  private news = "";
  private since = 0;

  constructor(
    readonly world: World,
    private readonly options: PartyOptions,
  ) {
    this.bots = world.heroes.map((_, slot) => newBot((world.seed % 1e6) * 131 + slot + 1));
  }

  /** One tick of the world with the bots at the controls. */
  step(): void {
    const { world } = this;
    if (world.campTicks > 0) {
      this.camp();
      step(world, new Map());
      return;
    }
    this.camped = 0;
    if (world.clearedTicks > 0 || world.result !== RunResult.None) {
      step(world, new Map());
      return;
    }
    if (this.room !== world.room || !this.plan) {
      this.room = world.room;
      const players = world.heroes.filter(Boolean).length;
      const { profile } = this.options;
      const seek = world.quests !== 0;
      this.plan = new FloorPlan(world, this.bots, {
        players,
        profile,
        route: "full",
        seek,
        hunt: true,
        shrines: true,
      });
      this.since = world.tick;
    }
    if (this.options.safe) guard(world);
    step(world, this.plan.inputs());
    this.unstick(this.plan);
  }

  /** One after another, so that whoever watches can read the cards. */
  private camp(): void {
    const { world, bots } = this;
    const wait = this.camped++ - READ_TICKS;
    if (wait < 0 || wait % NEXT_TICKS !== 0) return;
    const hero = world.heroes.find((h) => h && h.offer.length > 0 && h.picked < 0);
    if (hero) pickBoon(world, hero.slot, bots[hero.slot]!.rng.int(0, hero.offer.length - 1));
    else if (!botShops(world)) for (const h of world.heroes) if (h) doneShopping(world, h.slot);
  }

  private standing(): Hero[] {
    return this.world.heroes.filter((h): h is Hero => !!h && h.health > 0);
  }

  private unstick(plan: FloorPlan): void {
    const { world } = this;
    const hall = hallOf(world);
    // In the last hall new fiends come for ever: there only the puzzle and the King count.
    const foes = world.enemies.filter((e) => !hall || isBoss(e.type));
    const news = [
      world.packsSpawned.filter(Boolean).length,
      foes.reduce((sum, e) => sum + e.health, 0),
      hall ? `${hall.round} ${hall.done}` : world.fallen,
      world.explored.size,
      this.standing().length,
      world.questDone,
      world.keyHolder,
    ].join();
    if (news !== this.news) {
      this.news = news;
      this.since = world.tick;
    }
    if (world.tick - this.since < STUCK_TICKS) return;
    this.since = world.tick;
    const { goal } = plan;
    if (!goal) return;
    this.helped.push(`floor ${world.room.level} at ${Math.round(world.runTicks / TICK_RATE)} s`);
    for (const hero of this.standing()) {
      const angle = hero.slot * 2.4;
      const at = { x: goal.x + Math.cos(angle) * 30, y: goal.y + Math.sin(angle) * 30 };
      Object.assign(hero, collide(world.room, at.x, at.y, HERO_RADIUS));
    }
  }
}
