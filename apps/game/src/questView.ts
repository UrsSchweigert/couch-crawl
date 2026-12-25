/** Cages, winches, sealed doors and keys on the floor, and the lines about them. */
import Phaser from "phaser";
import {
  BOSSES,
  EnemyType,
  PARTNER_AWAY,
  QUEST_RANGE,
  STAFF,
  keyMark,
  markOf,
  nodeOf,
  questSpots,
  type Point,
} from "@couch-crawl/sim";
import { fit, leaveStaff, questPage, sprite, staffPage } from "./art";
import { FONT } from "./fonts";
import { MARK_SHAPES } from "./questMarks";
import {
  MARKS,
  NewsQueue,
  QuestNews,
  archAt,
  heldBy,
  nearLine,
  openSpots,
  questOn,
  questPlaces,
  readsLocks,
  thingName,
  trackerLines,
  unfinished,
  type QuestSight,
} from "./questText";
import { hidesHero } from "./seeThrough";
import { PIECE, nameUp, staffFrame, strandFrame } from "./staffLooks";
import { toScreen } from "./view";

const RING_DEPTH = -4.8;
const LYING_DEPTH = -4.7;
/** Over the figures, under the panels. */
const SIGN_DEPTH = 99990;
const GOLD = 0xf0c766;
const WHITE = 0xf4ecd8;
const DARK = 0x17110f;
/** The arch is wider than a canvas is meant for. */
const ARCH_SIZE = 1.35;
/** Never quite dark: they have to be found. */
const GLOW = 0xa09a90;
/** How see-through a thing is with the own hero behind it. */
const HIDING_ALPHA = 0.45;
/** Middle of the sign over each thing, in screen pixels above its ground point. */
const SIGN_UP = { lock: 92, key: 44 };
/** Radius of the round sign with a mark, and of the one beside a name. */
const SIGN = 17;
const CARRIED = 10;
/** The line about a thing is below its ring, clear of who stands there. */
const LINE_DOWN = 100;
/** After the practice bells: the first two attacks of the boss, once, in gold and at true size. */
const DEMO_SEEN = 300;
const DEMO_MS = 3000;
const [TOLL, LITTLE] = BOSSES[EnemyType.Clapper]!.cycle;
/** Of the little bells, from the middle of the demonstration. */
const DEMO_BELLS = [
  { x: -90, y: -50 },
  { x: 80, y: -70 },
  { x: 10, y: 90 },
];

export interface QuestScene {
  sight: QuestSight;
  /** Something lies over the game: news can wait. */
  covered: boolean;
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
}

export class QuestView {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly signs: Phaser.GameObjects.Graphics;
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly near: Phaser.GameObjects.Text;
  private readonly news = new QuestNews();
  private readonly queue = new NewsQueue();
  private readonly panel = document.querySelector<HTMLElement>("#news")!;
  private readonly tracker = document.querySelector<HTMLElement>("#quests")!;
  private shown = "";
  private demo: { at: Point; ms: number } | undefined;
  /** The lines under the goal, as they are shown. */
  lines: readonly string[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
    private readonly stand: (image: Phaser.GameObjects.Image, on: boolean) => void,
    /** A click on the line of a quest. */
    follow: (quest: number) => void,
  ) {
    this.floor = scene.add.graphics().setDepth(RING_DEPTH);
    this.signs = scene.add.graphics().setDepth(SIGN_DEPTH);
    this.near = this.text(19).setOrigin(0.5, 0).setWordWrapWidth(330).setAlign("center");
    this.tracker.onclick = (event) => {
      const line = (event.target as Element).closest<HTMLButtonElement>("button");
      if (!line) return;
      // Or the space bar would press it again.
      line.blur();
      follow(Number(line.dataset["quest"]));
    };
  }

  /** A line is being said, or waits under what covers the game. */
  get talking(): boolean {
    return this.panel.textContent !== "";
  }

  /** Something to say right away, such as why a click leads nowhere. */
  say(text: string): void {
    this.queue.clear();
    this.queue.add({ kind: "own", text });
  }

  /** Once per drawn frame; undefined while there is no floor. */
  draw(scene: QuestScene | undefined): void {
    this.floor.clear();
    this.signs.clear();
    this.near.setVisible(false);
    for (const label of this.labels) label.setVisible(false);
    const sight = scene?.sight;
    if (scene)
      for (const news of this.news.update(scene.sight)) {
        this.queue.add(news);
        if (news.demo) this.begin(scene.sight, news.demo);
      }
    if (!sight?.quest.active) this.queue.clear();
    const line = this.queue.now(scene && !scene.covered ? scene.ms : 0);
    if (this.panel.textContent !== line) this.panel.textContent = line;
    this.panel.hidden = line === "" || !!scene?.covered;
    this.track(sight);
    const active = sight?.quest.active ?? 0;
    const level = sight?.room.level ?? 0;
    const pages = {
      quests: questPage(this.scene, (active & ~STAFF) !== 0),
      staff: staffPage(this.scene, level, (active & STAFF) !== 0),
    };
    const things = (sight && active ? this.standing(sight) : []).flatMap(({ staff, ...thing }) => {
      const page = staff ? pages.staff : pages.quests;
      return page ? [{ ...thing, page }] : [];
    });
    things.forEach((thing, i) => this.thing(i, thing, sight!));
    for (const image of this.images.slice(things.length)) {
      image.setVisible(false);
      this.stand(image, false);
    }
    leaveStaff(this.scene, level, (active & STAFF) !== 0);
    if (!sight?.quest.active) return;
    this.rings(sight);
    this.demonstrate(scene!.ms);
    this.marks(sight);
    const near = scene!.covered ? undefined : nearLine(sight);
    if (!near) return;
    const at = toScreen(near.at.x, near.at.y);
    this.near
      .setText(near.text)
      .setPosition(at.x, at.y + LINE_DOWN)
      .setVisible(true);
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
        const things: Omit<Thing, "page">[] = [
          { at: spot, frame: staffFrame(spot, todo), size: 1, staff },
        ];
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

  private thing(index: number, thing: Thing, { own }: QuestSight): void {
    const { at, frame, size, page, lies = false } = thing;
    const image = (this.images[index] ??= sprite(this.scene, frame, 0, 0, page).setTint2(GLOW));
    const middle = toScreen(at.x, at.y);
    const hides = !lies && !!own && hidesHero(at, 16 * size, own);
    fit(image.setTexture(page, frame), size)
      .setPosition(middle.x, middle.y)
      .setDepth(lies ? LYING_DEPTH : at.x + at.y)
      .setAlpha(hides ? HIDING_ALPHA : 1)
      .setLighting(this.lit())
      .setVisible(true);
    this.stand(image, !lies);
  }

  /** Where to stand, how far the work is, and how long a winch or lock stays turned. */
  private rings(sight: QuestSight): void {
    const { quest, own } = sight;
    for (const spot of openSpots(sight)) {
      const same = ([q, n]: readonly number[]): boolean => q === spot.quest && n === spot.node;
      const work = quest.work.find(same)?.[2] ?? 0;
      // Of a key only that somebody is about to swap theirs for it.
      if (nodeOf(spot).kind === "key" && work === 0) continue;
      const near = !!own && Math.hypot(own.x - spot.x, own.y - spot.y) < QUEST_RANGE * 3;
      this.floor.lineStyle(2, WHITE, near ? 0.6 : 0.25);
      this.floor.strokePoints(arc(spot, 1), false);
      const turned = quest.turned.find((row) => same(row) && row[2] === spot.part)?.[3] ?? 0;
      if (turned > 0) {
        this.floor.lineStyle(4, WHITE, 0.95);
        this.floor.strokePoints(arc(spot, turned / 10), false);
      }
      // A door fills at both of its locks.
      if (work === 0 || (nodeOf(spot).partner !== "lock" && spot.part === 1)) continue;
      this.floor.lineStyle(7, GOLD, 1);
      this.floor.strokePoints(arc(spot, work / 10), false);
    }
  }

  private begin({ room, own }: QuestSight, step: { quest: number; node: number }): void {
    const spot = questSpots(room).find((s) => s.quest === step.quest && s.node === step.node);
    if (!spot || !own) return;
    const at = { x: spot.x + PARTNER_AWAY / 2, y: spot.y };
    if (Math.hypot(own.x - at.x, own.y - at.y) <= DEMO_SEEN) this.demo = { at, ms: 0 };
  }

  /** Gold and only outlines: it hurts nobody. */
  private demonstrate(ms: number): void {
    const { demo } = this;
    if (!demo) return;
    demo.ms += ms;
    if (demo.ms >= DEMO_MS) this.demo = undefined;
    const half = DEMO_MS / 2;
    const first = demo.ms < half;
    const grown = Math.min((demo.ms % half) / half, 1);
    const circles = first
      ? [{ ...demo.at, radius: TOLL!.radius }]
      : DEMO_BELLS.map(({ x, y }) => ({
          x: demo.at.x + x,
          y: demo.at.y + y,
          radius: LITTLE!.radius,
        }));
    for (const { radius, ...at } of circles) {
      this.floor.lineStyle(5, GOLD, 1);
      this.floor.strokePoints(arc(at, 1, radius), false);
      this.floor.lineStyle(2, GOLD, 0.6);
      this.floor.strokePoints(arc(at, 1, radius * grown), false);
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
      label(mark === undefined ? "?" : MARKS[mark]!, x, mark === undefined ? top - 10 : top + SIGN);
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
    this.tracker.hidden = lines.length === 0;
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

export const questMarks = (sight: QuestSight): (Point & { color: number })[] =>
  questPlaces(sight).map(({ x, y, elite }) => ({ x, y, color: elite ? GOLD : WHITE }));

function arc({ x, y }: Point, share: number, radius = QUEST_RANGE): Phaser.Math.Vector2[] {
  return Array.from({ length: Math.ceil(40 * share) + 1 }, (_, i) => {
    const angle = (Math.min(i / 40, share) - 0.25) * Math.PI * 2;
    const at = toScreen(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    return new Phaser.Math.Vector2(at.x, at.y);
  });
}
