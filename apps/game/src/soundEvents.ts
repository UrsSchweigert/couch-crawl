/**
 * Which sounds are due, from what changed between two frames. It reads only what a client
 * knows in local and in online play, so the simulation and the protocol need no events. No
 * DOM or Phaser imports, so it is tested in Node.
 */
import {
  Ailment,
  Action,
  CHARGE_HIT_DISTANCE,
  EnemyState,
  EnemyType,
  MOONRISE_RADIUS,
  REVIVE_HEALTH,
  isBoss,
} from "@couch-crawl/sim";
import type { CueName } from "./soundClips";

export interface SoundFrame {
  /** Anything that differs between floors, such as `room.walls`: a new floor is silent. */
  floor: unknown;
  ownSlot: number | undefined;
  heroes: readonly {
    slot: number;
    x: number;
    y: number;
    health: number;
    /** The most health, where known. */
    most?: number;
    action: number;
    /** `Ailment` in packages/sim. */
    ailment?: number | undefined;
  }[];
  /** The Supper bell, while it hangs. */
  bell?: { id: number; x: number; y: number; fuse: number } | undefined;
  /** `type` is an `EnemyType`, `state` an `EnemyState`; `health` in any unit that falls. */
  enemies: readonly {
    id: number;
    type: number;
    x: number;
    y: number;
    health: number;
    state: number;
  }[];
  /** The doors and the barrels of the floor, where the caller knows them. */
  doors?: readonly { x: number; y: number; open: boolean }[];
  containers?: readonly { x: number; y: number; broken: boolean }[];
  /** The Battlemages' moonlight on the floor, which strikes when its time is up. */
  moons?: readonly { id: number; x: number; y: number; radius: number; left: number }[];
  /** What is about to burst where an elite has fallen, on the floors where they do. */
  bursts?: readonly { id: number; x: number; y: number; fuse: number }[];
  gold: number;
  /** Rarities of the own gear, added up. */
  gear: number;
  exitOpen: boolean;
  cleared: boolean;
  over: boolean;
}

export interface Cue {
  name: CueName;
  /** 0 to 1: how near it happened. */
  gain: number;
  /** For what a fiend does or suffers: its `EnemyType`, which has its own voice. */
  fiend?: number;
}

/** Fights further from the own hero than this are not heard. */
export const HEARING_RANGE = 480;
/** A boss waking, raising its shield or dying is heard from anywhere, at least this loud. */
const BOSS_GAIN = 0.35;
/** Whose attack is heard where its charge hits. */
const CHARGERS: readonly number[] = [
  EnemyType.Boulderback,
  EnemyType.Stumphorn,
  EnemyType.Snowroller,
  EnemyType.Morel,
  EnemyType.Hog,
];
/** A teammate going down or getting up is heard from anywhere, at least this loud. */
const TEAM_GAIN = 0.35;

const BELL_GAIN = 0.6;
/** A bell gone with more ticks left than this did not fall: its hero did. */
const FALLS = 10;
/** What burrs and poison take in one bite, as a share of the most health, with a little to spare. */
const BITES: Record<number, number> = { [Ailment.Burrs]: 0.045, [Ailment.Poisoned]: 0.065 };
const AILMENT_CUES: Record<number, CueName> = {
  [Ailment.None]: "relief",
  [Ailment.Burrs]: "burrs",
  [Ailment.Snuffed]: "snuffed",
  [Ailment.Confused]: "confused",
  [Ailment.Poisoned]: "poisoned",
};

/** Smaller gains are the slow recovery of resting, which makes no sound. */
const HEAL_STEP = 5;
/** A revived hero may have recovered a little before the first frame that shows it. */
const REVIVE_SLACK = 5;
/** A charge has hit a hero this near it; wider than the rule, as a client smooths positions. */
const RAM_RANGE = CHARGE_HIT_DISTANCE * 2;

/** Moonlight gone with more than this share of its time left has only left the view. */
const FALLING = 0.25;
/** Of the moonlight that falls near. */
const MOON_GAIN = 0.8;

/** What is heard of the own hero's actions. */
const OWN_ACTIONS: Record<number, CueName> = {
  [Action.Swing]: "swing",
  [Action.BigSweep]: "skill",
  [Action.BackOff]: "skill",
  [Action.Dodge]: "dodge",
  [Action.Bolt]: "bolt",
  [Action.Mend]: "mend",
  [Action.HealingCircle]: "circle",
  [Action.Flash]: "flash",
  [Action.Shot]: "shot",
  [Action.Volley]: "volley",
  [Action.Snare]: "snare",
  [Action.Stealth]: "stealth",
  [Action.Brace]: "brace",
  [Action.Guardian]: "guardian",
  [Action.Inspire]: "inspire",
  [Action.NewDawn]: "newDawn",
  [Action.FireArrow]: "fireArrow",
  [Action.ArrowRain]: "arrowRain",
  [Action.Orb]: "orb",
  [Action.Pillar]: "moonCast",
  [Action.Tide]: "tide",
  [Action.Beam]: "beam",
  [Action.Mark]: "mark",
  [Action.Moonrise]: "moonCast",
  [Action.TwinCut]: "twinCut",
  [Action.Lunge]: "lunge",
  [Action.Trip]: "trip",
  [Action.Soot]: "soot",
  [Action.QuickHands]: "quickHands",
  [Action.Everywhere]: "everywhere",
};
/** These do something for the friends near: they hear it, a little less loud. */
const FOR_FRIENDS: readonly number[] = [
  ...[Action.Guardian, Action.Inspire, Action.NewDawn, Action.Mark],
];
const FRIENDS_GAIN = 0.7;

export class SoundWatcher {
  private last: SoundFrame | undefined;

  /**
   * Call once per drawn frame. The first frame of a floor only sets the baseline. Frames are
   * copied, so the caller may pass live objects of the world.
   */
  watch(frame: SoundFrame): Cue[] {
    const before = this.last;
    this.last = {
      ...frame,
      heroes: frame.heroes.map((h) => ({ ...h })),
      enemies: frame.enemies.map((e) => ({ ...e })),
      doors: frame.doors?.map((d) => ({ ...d })),
      containers: frame.containers?.map((c) => ({ ...c })),
      moons: frame.moons?.map((m) => ({ ...m })),
    };
    if (!before || before.floor !== frame.floor || before.ownSlot !== frame.ownSlot) return [];

    // One cue per sound and fiend voice, as near as the nearest; one per Warrior who taunts.
    const cues = new Map<string, Cue>();
    const cue = (name: CueName, gain = 1, fiend?: number, slot?: number): void => {
      const key = `${name} ${fiend ?? ""} ${slot ?? ""}`;
      if (gain <= (cues.get(key)?.gain ?? 0)) return;
      cues.set(key, fiend === undefined ? { name, gain } : { name, gain, fiend });
    };
    const own = frame.heroes.find((h) => h.slot === frame.ownSlot);
    const near = (at: { x: number; y: number }): number =>
      own ? Math.max(1 - Math.hypot(at.x - own.x, at.y - own.y) / HEARING_RANGE, 0) : 0;

    const heroes = new Map(before.heroes.map((h) => [h.slot, h]));
    for (const hero of frame.heroes) {
      const was = heroes.get(hero.slot);
      if (!was) continue;
      const mine = hero.slot === frame.ownSlot;
      const team = mine ? 1 : Math.max(near(hero), TEAM_GAIN);
      if (was.health > 0 && hero.health === 0) cue("downed", team);
      // A new floor or restart raises the fallen to full health; a revive does not. Online
      // the teammates arrive later than the floor, so the health is what tells them apart.
      else if (was.health === 0 && hero.health > 0) {
        if (hero.health < (hero.most ?? REVIVE_HEALTH + REVIVE_SLACK + 1)) cue("revived", team);
      } else if (mine && hero.health < was.health) {
        // The small bites of burrs and poison would be a cry every second.
        const loss = was.health - hero.health;
        const bite = loss <= (hero.most ?? 100) * (BITES[was.ailment ?? 0] ?? 0);
        if (!bite) cue("hurt");
      } else if (mine && was.health > 0 && hero.health >= was.health + HEAL_STEP) cue("heal");

      if (hero.health > 0 && was.health > 0 && (hero.ailment ?? 0) !== (was.ailment ?? 0)) {
        const [name, gain] = [AILMENT_CUES[hero.ailment ?? 0], mine ? 1 : near(hero) * 0.6];
        if (name && gain > 0) cue(name, gain);
      }

      if (hero.action === was.action) continue;
      // The party hears who has called the fiends over.
      if (hero.action === Action.Taunt) cue("taunt", mine ? 1 : near(hero), undefined, hero.slot);
      const sound = OWN_ACTIONS[hero.action];
      if (sound && mine) cue(sound);
      else if (sound && FOR_FRIENDS.includes(hero.action) && near(hero) > 0)
        cue(sound, near(hero) * FRIENDS_GAIN);
    }

    // An enemy that is merely gone may only have left the view radius of the server, so a
    // kill is one seen dying.
    const enemies = new Map(before.enemies.map((e) => [e.id, e]));
    for (const enemy of frame.enemies) {
      const was = enemies.get(enemy.id);
      if (!was || was.state === EnemyState.Dying) continue;
      const boss = isBoss(enemy.type);
      const far = boss ? Math.max(near(enemy), BOSS_GAIN) : near(enemy);
      if (enemy.state === EnemyState.Dying) {
        cue("kill", far, enemy.type);
        continue;
      }
      // A blow on a boss does not show in its health: main.ts takes it from the effects.
      if (!boss && enemy.health > 0 && enemy.health < was.health)
        cue("hit", near(enemy), enemy.type);
      // A fiend is seen arriving; a boss wakes.
      const arrives = boss ? EnemyState.Asleep : EnemyState.Spawning;
      if (was.state === arrives && enemy.state !== arrives) cue("notice", far, enemy.type);
      // The King sits dazed while his shield is down.
      if (was.state === EnemyState.Dazed && enemy.state !== EnemyState.Dazed)
        cue("shield", far, enemy.type);
      // A boss warns of a charge by a windup, of everything else by a cast.
      const warns = (state: number): boolean =>
        state === EnemyState.Windup || state === EnemyState.Cast;
      // Of the fiends only an elite with burrs casts: it shakes itself.
      const shakes = !boss && enemy.state === EnemyState.Cast && was.state !== EnemyState.Cast;
      if (shakes) cue("shake", near(enemy));
      else if (warns(enemy.state) && !warns(was.state)) cue("windup", near(enemy), enemy.type);
      // A windup that ends unhurt was carried out; a hurt one was most likely interrupted.
      // A charger's ends in its charge, and its attack is heard where that hits. A boss
      // cannot be interrupted.
      if (
        enemy.state === EnemyState.Recover &&
        ((boss && was.state === EnemyState.Cast) ||
          (was.state === EnemyState.Windup &&
            !CHARGERS.includes(enemy.type) &&
            enemy.health >= was.health))
      )
        cue("attack", near(enemy), enemy.type);
      if (enemy.state === EnemyState.Charge && was.state !== EnemyState.Charge)
        cue("roar", near(enemy), enemy.type);
    }
    const charging = frame.enemies.filter(
      (e) =>
        CHARGERS.includes(e.type) &&
        (e.state === EnemyState.Charge || enemies.get(e.id)?.state === EnemyState.Charge),
    );
    for (const hero of frame.heroes) {
      const was = heroes.get(hero.slot);
      if (!was || hero.health >= was.health) continue;
      for (const e of charging) {
        if (Math.hypot(e.x - hero.x, e.y - hero.y) <= RAM_RANGE) cue("attack", near(hero), e.type);
      }
    }

    for (const [i, door] of (frame.doors ?? []).entries()) {
      const was = before.doors?.[i];
      if (was && was.open !== door.open && near(door) > 0) cue("creak", near(door));
    }
    for (const [i, barrel] of (frame.containers ?? []).entries()) {
      const was = before.containers?.[i];
      if (was && !was.broken && barrel.broken && near(barrel) > 0) cue("smash", near(barrel));
    }

    for (const moon of before.moons ?? []) {
      if (moon.left > FALLING || frame.moons?.some((m) => m.id === moon.id)) continue;
      const gain = near(moon) * MOON_GAIN;
      if (gain > 0) cue(moon.radius >= MOONRISE_RADIUS ? "moonrise" : "pillar", gain);
    }

    const waiting = new Set(before.bursts?.map(({ id }) => id));
    for (const burst of frame.bursts ?? []) {
      if (!waiting.has(burst.id) && near(burst) > 0) cue("hiss", near(burst));
    }
    for (const burst of before.bursts ?? []) {
      // One with time left has only gone out of view.
      const gone = burst.fuse <= FALLS && !frame.bursts?.some(({ id }) => id === burst.id);
      if (gone && near(burst) > 0) cue("burst", near(burst));
    }

    // Everybody has to hear that they are wanted, wherever they are.
    const { bell } = frame;
    const rang = before.bell;
    if (bell && bell.id !== rang?.id) cue("bellWarn", Math.max(near(bell), BELL_GAIN));
    if (rang && bell?.id !== rang.id && rang.fuse <= FALLS)
      cue("bellFall", Math.max(near(rang), BELL_GAIN));

    if (frame.gold !== before.gold) cue("coin");
    if (frame.gear > before.gear) cue("item");
    if (frame.over && !before.over) cue("over");
    if (frame.cleared && !before.cleared) cue("cleared");
    else if (frame.exitOpen && !before.exitOpen) cue("exit");

    return [...cues.values()];
  }
}
