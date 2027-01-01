/** Cages, winches, sealed doors and keys on the floor, and the lines about them. */
import Phaser from "phaser";
import {
  BOSSES,
  CHARGE_STEP,
  EnemyType,
  PARTNER_AWAY,
  QUEST_RANGE,
  Quest,
  STAFF,
  chargeOf,
  isPair,
  keyMark,
  markOf,
  nodeOf,
  questSpots,
  rangeOf,
  type Point,
} from "@couch-crawl/sim";
import { fit, leaveStaff, questPage, sprite, staffPage } from "./art";
import { FONT } from "./fonts";
import type { MapMark } from "./minimap";
import { MARK_SHAPES } from "./questMarks";
import {
  NewsQueue,
  QuestNews,
  Unlocked,
  archAt,
  heldBy,
  markName,
  nearLine,
  newsOf,
  openSpots,
  questOn,
  questPlaces,
  readsLocks,
  thingName,
  trackerLines,
  unfinished,
  type News,
  type QuestSight,
  type StepSound,
} from "./questText";
import { DeedBox, type Deed, type DeedScene } from "./questDeeds";
import { COLUMN_MS, RING_COLORS, RingClock } from "./ringLooks";
import { RingView, ringWidth } from "./ringView";
import { LAMP_LIGHT } from "./secretLooks";
import { hidesHero } from "./seeThrough";
import { HEARING_RANGE } from "./soundEvents";
import { PIECE, litFrame, nameUp, staffFrame, strandFrame } from "./staffLooks";
import { toScreen } from "./view";
import { hide, write } from "./onPage";

const RING_DEPTH = -4.8;
const LYING_DEPTH = -4.7;
/** Over the figures, under the panels. */
const SIGN_DEPTH = 99990;
const { gold: GOLD, turned: WHITE } = RING_COLORS;
const DARK = 0x17110f;
/** The arch is wider than a canvas is meant for. */
const ARCH_SIZE = 1.35;
/** Never quite dark: they have to be found. */
const GLOW = 0xa09a90;
/** The same for what has the look of its place, or snow would be sand: Crypt, Mossworks, Icehouse. */
const PLACE_GLOWS = [GLOW, 0x949c88, 0x8494ac];
/** How see-through a thing is with the own hero behind it. */
const HIDING_ALPHA = 0.45;
/** Of a lamp, or the fire under the pot: seen on the floor and walls about it. */
const FIRE = { color: LAMP_LIGHT, glass: 0xffd08c, radius: 210, intensity: 1.5, height: 90 };
/** The same of the column that comes down on what has been unlocked. */
const COLUMN_FIRE = { color: GOLD, radius: 330, intensity: 1.1, height: 140 };
/** Middle of the sign over each thing, in screen pixels above its ground point. */
const SIGN_UP = { lock: 92, key: 44 };
/** Radius of the round sign with a mark, and of the one beside a name. */
const SIGN = 17;
const CARRIED = 10;
/** The line about a thing is below its ring, clear of who stands there. */
const LINE_DOWN = 100;
/** How long a winch or lock stays turned runs inside the ring of the work, at this share of it. */
const TURNED = 0.8;
/** After a step: attacks of its boss, once, one after the other, in gold and at true size. */
const DEMO_SEEN = 300;
const DEMO_MS = 3000;
const [TOLL, LITTLE] = BOSSES[EnemyType.Clapper]!.cycle;
/** An outline at `share` of its size, from the middle of the demonstration. */
type Outline = (at: Point, share: number) => Phaser.Math.Vector2[];
const circle =
  (radius: number, x = 0, y = 0): Outline =>
  (at, share) =>
    arc({ x: at.x + x, y: at.y + y }, 1, radius * share);
/** The lane of a rush, as the red one (enemyView.ts): `from` the middle, so many degrees round. */
const lane =
  (boss: number, degrees: number, from = 0): Outline =>
  (at, share) => {
    const { side, ticks } = chargeOf(boss);
    const [ux, uy] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
    const to = (CHARGE_STEP * ticks + side) * share;
    const corners = [
      [-side, side],
      [to, side],
      [to, -side],
      [-side, -side],
      [-side, side],
    ] as const;
    return corners.map(([along, across]) => {
      const far = from + along;
      const p = toScreen(at.x + ux * far - uy * across, at.y + uy * far + ux * across);
      return new Phaser.Math.Vector2(p.x, p.y);
    });
  };
/** By quest: what is shown, one part after the other. */
const DEMOS: Partial<Record<number, readonly (readonly Outline[])[]>> = {
  [Quest.Afternoons]: [
    [circle(TOLL!.radius)],
    [
      circle(LITTLE!.radius, -90, -50),
      circle(LITTLE!.radius, 80, -70),
      circle(LITTLE!.radius, 10, 90),
    ],
  ],
  // She comes along the way of the onion.
  [Quest.Table]: [[lane(EnemyType.Morel, 0, -150)]],
  [Quest.Race]: [[lane(EnemyType.Hog, 0)], [lane(EnemyType.Hog, 130)], [lane(EnemyType.Hog, 250)]],
};

export interface QuestScene {
  sight: QuestSight;
  /** Something lies over the game: news can wait. */
  covered: boolean;
  /** Fiends are at the own hero, or a warning stands where the box would. */
  busy: DeedScene["busy"];
  /** Milliseconds since the last frame. */
  ms: number;
}

interface Thing {
  at: Point;
  frame: string;
  size: number;
  page: string;
  /** Flat on the floor: everybody walks over it. */
  lies?: boolean;
  /** On the page of the King's Staff. */
  staff?: boolean;
  /** The flame of the thing before it in the list. */
  burns?: boolean;
}

export class QuestView {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly signs: Phaser.GameObjects.Graphics;
  private readonly images: Phaser.GameObjects.Image[] = [];
  /** One for each thing that burns: at most two on a floor. */
  private readonly lights: Phaser.GameObjects.Light[] = [];
  private lightsUsed = 0;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly near: Phaser.GameObjects.Text;
  private readonly news = new QuestNews();
  private readonly queue = new NewsQueue();
  private readonly panel = document.querySelector<HTMLElement>("#news")!;
  private readonly tracker = document.querySelector<HTMLElement>("#quests")!;
  private readonly deeds = new DeedBox();
  /** Says to whoever did a step what it was and why it matters. */
  private readonly box = document.querySelector<HTMLElement>("#deed")!;
  /** When it was last drawn: a hidden tab draws nothing, and Phaser leaves that time out. */
  private drawn = performance.now();
  private shown = "";
  private readonly glow: RingView;
  private readonly clock = new RingClock();
  private readonly unlocked = new Unlocked();
  private columns: { at: Point; radius: number; age: number }[] = [];
  /** Milliseconds, only while a floor is shown. */
  private time = 0;
  private demo: { at: Point; ms: number; quest: number } | undefined;
  /** The lines under the goal, as they are shown. */
  lines: readonly string[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
    private readonly stand: (image: Phaser.GameObjects.Image, on: boolean) => void,
    /** A click on the line of a quest. */
    follow: (quest: number) => void,
    /** `gain`, 0 to 1: how near it is. */
    private readonly hear: (sound: StepSound, gain: number) => void,
    /** False without WebGL: no tint. */
    possible: boolean,
  ) {
    this.glow = new RingView(scene, RING_DEPTH, lit, possible);
    this.floor = scene.add.graphics().setDepth(RING_DEPTH);
    this.signs = scene.add.graphics().setDepth(SIGN_DEPTH);
    this.near = this.text(19).setOrigin(0.5, 0).setWordWrapWidth(330).setAlign("center");
    const close = this.box.querySelector("button")!;
    close.onclick = () => {
      // Or the space bar would press it again.
      close.blur();
      this.closeBox();
    };
    this.tracker.onclick = (event) => {
      const line = (event.target as Element).closest<HTMLButtonElement>("button");
      if (!line) return;
      // Or the space bar would press it again.
      line.blur();
      follow(Number(line.dataset["quest"]));
    };
  }

  /** The reader is done with the box; false if there is none, nor was a moment ago. */
  closeBox(): boolean {
    if (!this.deeds.close()) return false;
    hide(this.box, true);
    return true;
  }

  /** The upper edge of the box in the window, while it is there. */
  get boxTop(): number | undefined {
    return this.box.hidden ? undefined : this.box.getBoundingClientRect().top;
  }

  /** A line is being said, or waits under what covers the game. */
  get talking(): boolean {
    return this.panel.textContent !== "" || !this.box.hidden;
  }

  /** Something to say right away, such as why a click leads nowhere. */
  say(text: () => string): void {
    this.queue.clear();
    this.queue.add(newsOf("own", text));
  }

  /** Once per drawn frame; undefined while there is no floor. */
  draw(scene: QuestScene | undefined): void {
    this.floor.clear();
    this.signs.clear();
    this.near.setVisible(false);
    for (const label of this.labels) label.setVisible(false);
    const sight = scene?.sight;
    const now = performance.now();
    const passed = now - this.drawn;
    this.drawn = now;
    const deeds = scene && {
      ...{ covered: scene.covered, busy: scene.busy },
      ...{ level: scene.sight.room.level ?? 0, beaten: scene.sight.beaten },
    };
    if (!scene) this.news.reset();
    else
      for (const news of this.news.update(scene.sight, passed)) {
        // Another run: what was done in the last one is gone.
        if (news.kind === "start") this.deeds.clear();
        const boxed = news.deed && this.deeds.add(news.kind, news.deed, deeds!);
        if (!boxed) this.queue.add(news);
        if (news.demo) this.begin(scene.sight, news.demo);
        if (news.sound) this.ring(scene.sight, news.sound);
      }
    if (!sight?.quest.active) {
      this.queue.clear();
      this.deeds.clear();
    }
    this.tellDeed(this.deeds.frame(deeds, passed));
    const line = this.queue.now(scene && !scene.covered ? scene.ms : 0);
    write(this.panel, line);
    hide(this.panel, line === "" || !!scene?.covered);
    this.track(sight);
    const active = sight?.quest.active ?? 0;
    const level = sight?.room.level ?? 0;
    const pages = {
      quests: questPage(this.scene, (active & ~STAFF) !== 0),
      staff: staffPage(this.scene, level, (active & STAFF) !== 0),
    };
    const things = (sight && active ? this.standing(sight) : []).flatMap((thing) => {
      const page = thing.staff ? pages.staff : pages.quests;
      return page ? [{ ...thing, page }] : [];
    });
    this.lightsUsed = 0;
    things.forEach((thing, i) => this.thing(i, thing, sight!));
    this.time += scene?.ms ?? 0;
    this.shafts(scene);
    if (sight && active) this.rings(sight, scene!.ms);
    this.clock.done();
    this.glow.done();
    for (const light of this.lights.slice(this.lightsUsed)) light.setVisible(false);
    for (const image of this.images.slice(things.length)) {
      image.setVisible(false);
      this.stand(image, false);
    }
    leaveStaff(this.scene, level, (active & STAFF) !== 0);
    if (!sight?.quest.active) return;
    this.demonstrate(scene!.ms);
    this.marks(sight);
    const near = scene!.covered ? undefined : nearLine(sight);
    if (!near) return;
    const at = toScreen(near.at.x, near.at.y);
    this.near
      .setText(near.text)
      .setPosition(
        at.x,
        at.y + LINE_DOWN + ringLow(rangeOf(nodeOf(near.at))) - ringLow(QUEST_RANGE),
      )
      .setVisible(true);
  }

  private tellDeed(deed: Deed | undefined): void {
    hide(this.box, !deed);
    if (!deed) return;
    for (const [selector, words] of [
      ["b", deed.title],
      ["p", deed.text],
      ["small", deed.next],
    ] as const) {
      const part = this.box.querySelector(selector)!;
      // Written on a change only: the box is read out.
      write(part, words);
    }
  }

  /** Everything there is to see of the quests that are on, done or not. */
  private standing(sight: QuestSight): Omit<Thing, "page">[] {
    const { room, quest } = sight;
    const open = new Set(openSpots(sight));
    return questSpots(room).flatMap((spot) => {
      if (!questOn(quest, spot.quest)) return [];
      const { kind } = nodeOf(spot);
      if (kind === "task") {
        const staff = true;
        // Not `open`: what was too late to do keeps its unfinished look.
        const todo = unfinished(quest, spot);
        const frame = staffFrame(spot, todo);
        const things: Omit<Thing, "page">[] = [{ at: spot, frame, size: 1, staff }];
        const flame = litFrame(frame);
        if (flame) things.push({ at: spot, frame: flame, size: 1, staff, burns: true });
        const strand = strandFrame(spot);
        if (strand && spot.part === 0 && todo) {
          for (let x = PIECE; x < PARTNER_AWAY; x += PIECE) {
            const at = { x: spot.x + x, y: spot.y };
            things.push({ at, frame: strand, size: 1, lies: true, staff });
          }
        }
        return things;
      }
      const things: Omit<Thing, "page">[] = [{ at: spot, frame: "questLock", size: 1 }];
      if (kind === "key") {
        if (!open.has(spot)) return [];
        things[0] = { at: spot, frame: "questKey", size: 1, lies: true };
      } else if (kind === "cage") {
        const cage = open.has(spot) ? "questCage" : "questCageOpen";
        things[0]!.frame = spot.part === 1 ? "questWinch" : cage;
      } else if (spot.part === 0) {
        const frame = open.has(spot) ? "questArch" : "questArchOpen";
        things.push({ at: archAt(spot), frame, size: ARCH_SIZE });
      }
      return things;
    });
  }

  private thing(index: number, thing: Thing, { own, room }: QuestSight): void {
    const { at, frame, size, page, staff, lies = false, burns = false } = thing;
    const glow = (staff && PLACE_GLOWS[Math.floor(((room.level ?? 1) - 1) / 3)]) || GLOW;
    const image = (this.images[index] ??= sprite(this.scene, frame, 0, 0, page));
    const middle = toScreen(at.x, at.y);
    const hides = !lies && !!own && hidesHero(at, 16 * size, own);
    fit(image.setTexture(page, frame), size)
      .setPosition(middle.x, middle.y)
      .setDepth(lies ? LYING_DEPTH : at.x + at.y + (burns ? 0.001 : 0))
      .setTint(burns ? FIRE.glass : 0xffffff)
      .setTint2(burns ? 0 : glow)
      .setAlpha(hides ? HIDING_ALPHA : 1)
      .setLighting(this.lit() && !burns)
      .setVisible(true);
    this.stand(image, !lies && !burns);
    if (burns) this.shine(middle, FIRE);
  }

  /** A real light, as torches have. */
  private shine({ x, y }: Point, fire: Omit<typeof FIRE, "glass">, strength = 1): void {
    if (!this.lit()) return;
    const light = (this.lights[this.lightsUsed++] ??= this.scene.lights.addLight());
    light.setPosition(x, y).setRadius(fire.radius).setColor(fire.color);
    light.setIntensity(fire.intensity * strength).setVisible(true).z = fire.height;
  }

  /** Light from above on what has just been unlocked. */
  private shafts(scene: QuestScene | undefined): void {
    // The end of a run, or the connection is gone: what is done meanwhile is no news.
    if (!scene) {
      this.columns = [];
      this.unlocked.reset();
    }
    const opened = scene ? this.unlocked.update(scene.sight) : [];
    if (this.unlocked.moved) this.columns = [];
    for (const spot of opened) {
      const at = nodeOf(spot).kind === "door" ? archAt(spot) : spot;
      this.columns.push({ at, radius: ringWidth(rangeOf(nodeOf(spot))), age: 0 });
    }
    for (const column of this.columns) {
      const { at, radius } = column;
      const middle = toScreen(at.x, at.y);
      // Before the thing and its flame, behind whoever stands in front of it.
      const bright = this.glow.column(middle, radius, at.x + at.y + 0.002, GOLD, column.age);
      this.shine(middle, COLUMN_FIRE, bright);
      column.age += scene!.ms;
    }
    this.columns = this.columns.filter(({ age }) => age < COLUMN_MS);
  }

  /** Where to stand, how far the work is, and how long a winch or lock stays turned. */
  private rings(sight: QuestSight, ms: number): void {
    const { quest, own } = sight;
    const t = this.time / 1000;
    for (const spot of openSpots(sight)) {
      const same = ([q, n]: readonly number[]): boolean => q === spot.quest && n === spot.node;
      const key = `${sight.room.seed}/${spot.quest}/${spot.node}/${spot.part}`;
      const work = this.clock.at(key, (quest.work.find(same)?.[2] ?? 0) / 10, ms);
      // Of a key only that somebody is about to swap theirs for it.
      if (nodeOf(spot).kind === "key" && work === 0) continue;
      const range = rangeOf(nodeOf(spot));
      const near = !!own && Math.hypot(own.x - spot.x, own.y - spot.y) < range * 3;
      const at = toScreen(spot.x, spot.y);
      // A door fills at both of its locks.
      const fills = nodeOf(spot).partner === "lock" || spot.part === 0;
      const full = fills ? work : 0;
      const way = near ? 0.75 : 0.35;
      this.glow.ring({ at, radius: ringWidth(range), color: GOLD, full, way }, t);
      const left = quest.turned.find((row) => same(row) && row[2] === spot.part)?.[3] ?? 0;
      const turned = this.clock.at(`${key}/turned`, left / 10, ms);
      if (turned === 0) continue;
      const inner = ringWidth(QUEST_RANGE * TURNED);
      this.glow.ring({ at, radius: inner, color: WHITE, full: turned, way: 0, wide: 0.6 }, t);
    }
  }

  private ring({ room, own }: QuestSight, { name, quest, node }: NonNullable<News["sound"]>): void {
    const spot = questSpots(room).find((s) => s.quest === quest && s.node === node);
    const away = spot && own ? Math.hypot(own.x - spot.x, own.y - spot.y) : HEARING_RANGE;
    if (away < HEARING_RANGE) this.hear(name, 1 - away / HEARING_RANGE);
  }

  private begin({ room, own }: QuestSight, step: { quest: number; node: number }): void {
    const spot = questSpots(room).find((s) => s.quest === step.quest && s.node === step.node);
    if (!spot || !own) return;
    const at = { x: spot.x + (isPair(nodeOf(spot)) ? PARTNER_AWAY / 2 : 0), y: spot.y };
    if (Math.hypot(own.x - at.x, own.y - at.y) > DEMO_SEEN) return;
    this.demo = { at, ms: 0, quest: step.quest };
  }

  /** Gold and only outlines: it hurts nobody. */
  private demonstrate(ms: number): void {
    const { demo } = this;
    if (!demo) return;
    demo.ms += ms;
    if (demo.ms >= DEMO_MS) this.demo = undefined;
    const parts = DEMOS[demo.quest] ?? [];
    const each = DEMO_MS / Math.max(parts.length, 1);
    const grown = Math.min((demo.ms % each) / each, 1);
    for (const outline of parts[Math.floor(demo.ms / each)] ?? []) {
      this.floor.lineStyle(5, GOLD, 1);
      this.floor.strokePoints(outline(demo.at, 1), false);
      this.floor.lineStyle(2, GOLD, 0.6);
      this.floor.strokePoints(outline(demo.at, grown), false);
    }
  }

  private marks(sight: QuestSight): void {
    const { room } = sight;
    const reads = readsLocks(sight);
    let used = 0;
    const label = (text: string, x: number, y: number): void => {
      const name = (this.labels[used++] ??= this.text(16).setOrigin(0.5, 0));
      name.setText(text).setPosition(x, y).setVisible(true);
    };
    for (const spot of openSpots(sight)) {
      const { kind } = nodeOf(spot);
      if (kind === "cage") continue;
      const { x, y } = toScreen(spot.x, spot.y);
      if (kind === "task") {
        label(thingName(spot), x, y - nameUp(spot));
        continue;
      }
      const top = y - SIGN_UP[kind === "door" ? "lock" : "key"];
      const mark = kind === "key" || reads ? markOf(room, spot) : undefined;
      this.sign(x, top, SIGN, mark);
      label(
        mark === undefined ? "?" : markName(mark),
        x,
        mark === undefined ? top - 10 : top + SIGN,
      );
    }
  }

  /** Beside the names: who has a key; its mark is only for the one who has it. */
  carried(
    { room, quest, own }: QuestSight,
    slot: number,
    name: { x: number; y: number; displayWidth: number; displayHeight: number },
  ): void {
    heldBy(quest, slot).forEach((key, i) => {
      const x = name.x + name.displayWidth / 2 + CARRIED + 4 + i * (2 * CARRIED + 3);
      const y = name.y - name.displayHeight / 2;
      if (slot === own?.slot) this.sign(x, y, CARRIED, keyMark(room, key));
      else this.keySign(x, y);
    });
  }

  private keySign(x: number, y: number): void {
    const g = this.signs;
    g.fillStyle(DARK, 0.9).fillCircle(x, y, CARRIED);
    g.lineStyle(2.5, GOLD, 1).strokeCircle(x - 3, y, 3);
    g.lineBetween(x, y, x + 7, y).lineBetween(x + 5, y, x + 5, y + 4);
  }

  private sign(x: number, y: number, r: number, mark: number | undefined): void {
    const g = this.signs;
    g.fillStyle(DARK, 0.92).fillCircle(x, y, r);
    g.lineStyle(2, GOLD, 1).strokeCircle(x, y, r);
    const shape = mark === undefined ? undefined : MARK_SHAPES[mark];
    if (!shape) return;
    const place = (points: readonly Point[]): Phaser.Math.Vector2[] =>
      points.map((p) => new Phaser.Math.Vector2(x + p.x * r * 0.68, y + p.y * r * 0.68));
    g.fillStyle(WHITE, 1);
    for (const part of shape.fill) g.fillPoints(place(part), true);
    g.fillStyle(DARK, 1);
    for (const part of shape.cut) g.fillPoints(place(part), true);
  }

  /** One line for each quest, under the goal. */
  private track(sight: QuestSight | undefined): void {
    const lines = sight ? trackerLines(sight) : [];
    const key = JSON.stringify(lines);
    if (key === this.shown) return;
    this.shown = key;
    this.lines = lines.map(({ text }) => text);
    hide(this.tracker, lines.length === 0);
    // Kept while their words change, or a click could fall between two buttons.
    while (this.tracker.children.length > lines.length) this.tracker.lastElementChild!.remove();
    lines.forEach(({ quest, text }, i) => {
      let button = this.tracker.children[i] as HTMLButtonElement | undefined;
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.title = "Click to go where something can be done";
        this.tracker.append(button);
      }
      button.dataset["quest"] = String(quest);
      button.textContent = text;
    });
  }

  private text(size: number): Phaser.GameObjects.Text {
    return this.scene.add
      .text(0, 0, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: `${size}px`,
        color: "#f4ecd8",
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setDepth(SIGN_DEPTH + 1)
      .setVisible(false);
  }
}

export const questMarks = (sight: QuestSight, told: boolean): MapMark[] =>
  questPlaces(sight, told).map(({ elite, ...at }) => ({ ...at, color: elite ? GOLD : WHITE }));

/** How far below its middle a ring on the floor reaches, on the screen. */
const ringLow = (range: number): number =>
  toScreen(range * Math.SQRT1_2, range * Math.SQRT1_2).y - toScreen(0, 0).y;

function arc({ x, y }: Point, share: number, radius = QUEST_RANGE): Phaser.Math.Vector2[] {
  return Array.from({ length: Math.ceil(40 * share) + 1 }, (_, i) => {
    const angle = (Math.min(i / 40, share) - 0.25) * Math.PI * 2;
    const at = toScreen(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    return new Phaser.Math.Vector2(at.x, at.y);
  });
}
