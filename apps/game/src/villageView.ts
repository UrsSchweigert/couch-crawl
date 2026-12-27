/** The names over the people of the village, and the bubble with what one of them says. */
import type Phaser from "phaser";
import type { Point, Room } from "@couch-crawl/sim";
import { FONT } from "./fonts";
import { say } from "./keymap";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./sharpness";
import { toScreen } from "./view";
import { talkHints, talkOf } from "./villageText";
import { fill } from "./language";
import { TALK_REACH, people, type Speech } from "./villageTalk";

/** Pixels over the feet, for the name and for the bubble; Pip is small. */
const NAME_UP = 112;
const PIP_UP = 86;
/** World units from which the name shows. */
const SEEN = 330;
const BUBBLE_WIDTH = 380;
const MARGIN = 14;
/** Pixels at the top that the hint of the first minute takes. */
const HINT = 92;

export class VillageView {
  private readonly names: Phaser.GameObjects.Text[] = [];
  private readonly bubble: Phaser.GameObjects.Text;
  private readonly tail: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
  ) {
    this.tail = scene.add.graphics().setDepth(depth);
    this.bubble = scene.add
      .text(0, 0, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: "19px",
        color: "#f4e8cc",
        backgroundColor: "#1a1316f2",
        padding: { x: 16, y: 12 },
        wordWrap: { width: BUBBLE_WIDTH },
        lineSpacing: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(depth + 1)
      .setVisible(false);
  }

  /** Once per frame. `middle`: the world position in the middle of the screen. */
  draw(
    room: Room,
    own: Point | undefined,
    middle: Point,
    speech: Speech | undefined,
    covered: boolean,
  ): void {
    const folk = covered || !own ? [] : people(room);
    let used = 0;
    for (const person of folk) {
      const away = Math.hypot(person.x - own!.x, person.y - own!.y);
      if (away > SEEN || speech?.who === person.kind) continue;
      const at = toScreen(person.x, person.y);
      const { name } = talkOf(person.kind);
      this.name(used++)
        .setText(away <= TALK_REACH ? `${name}\n${say(talkHints().talk)}` : name)
        .setPosition(at.x, at.y - (person.kind === "child" ? PIP_UP : NAME_UP))
        .setVisible(true);
    }
    for (const name of this.names.slice(used)) name.setVisible(false);
    this.tail.clear();
    this.bubble.setVisible(!!speech && !covered);
    if (!speech || covered) return;
    const { name, text, nth, of } = speech;
    const { more, again } = talkHints();
    const hint = say(fill(nth < of ? more : again, { nth, of }));
    this.bubble.setText(`${name}\n${text}\n${hint}`);
    const at = toScreen(speech.at.x, speech.at.y);
    const top = at.y - (speech.who === "child" ? PIP_UP : NAME_UP);
    // All of it stays on the screen.
    const centre = toScreen(middle.x, middle.y);
    const { width, height } = this.bubble;
    const [wide, high] = [(SCREEN_WIDTH - width) / 2 - MARGIN, SCREEN_HEIGHT / 2 - HINT];
    const x = Math.min(Math.max(at.x, centre.x - wide), centre.x + wide);
    const y = Math.max(top - 10, centre.y - high + height);
    this.bubble.setPosition(x, y);
    this.tail
      .fillStyle(0x1a1316, 0.95)
      .fillTriangle(at.x - 9, y - 1, at.x + 9, y - 1, at.x, y + 12);
  }

  private name(index: number): Phaser.GameObjects.Text {
    return (this.names[index] ??= this.scene.add
      .text(0, 0, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: "17px",
        color: "#ffe2a8",
        align: "center",
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1)
      .setDepth(this.depth));
  }
}
