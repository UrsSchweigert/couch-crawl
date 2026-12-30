/** The name, the health and the one line of a boss fight, over the game; of four bosses a bar each. */
import { EnemyType } from "@couch-crawl/sim";
import type { BossPanel, HallBar, HallPanel } from "./bossText";
import { language } from "./language";
import { hide, style, write } from "./onPage";
import clapperFace from "./theme/faces/clapper.webp?no-inline";
import hogFace from "./theme/faces/hog.webp?no-inline";
import kingFace from "./theme/faces/king.webp?no-inline";
import morelFace from "./theme/faces/morel.webp?no-inline";

const FACES: Readonly<Record<number, string>> = {
  [EnemyType.Clapper]: clapperFace,
  [EnemyType.Morel]: morelFace,
  [EnemyType.Hog]: hogFace,
  [EnemyType.King]: kingFace,
};

/** Of one of four: a bar with its name; on a phone its face, in a ring that is its health. */
interface Row {
  item: HTMLElement;
  face: HTMLImageElement;
  name: HTMLElement;
  bar: HTMLElement;
}

const percent = (health: number): string => `${Math.round(health * 1000) / 10}%`;

export class BossView {
  private readonly panel = document.querySelector<HTMLElement>("#boss")!;
  private readonly name = this.panel.querySelector<HTMLElement>("b")!;
  private readonly bar = this.panel.querySelector<HTMLElement>("i")!;
  private readonly line = this.panel.querySelector<HTMLElement>("p")!;
  /** Made in the hall of all four, which few ever see. */
  private list: HTMLElement | undefined;
  private rows: Row[] = [];

  /** Once per drawn frame. */
  show(state: BossPanel | undefined): void {
    this.panel.classList.remove("several");
    hide(this.panel, state === undefined);
    if (!state) return;
    write(this.name, state.name);
    style(this.bar, "width", percent(state.health));
    this.panel.classList.toggle("shielded", state.shielded);
    this.say(state.line, state.secrets ? language() : "en");
  }

  /** The same where several fight at once. */
  several(state: HallPanel | undefined): void {
    hide(this.panel, state === undefined);
    if (!state) return;
    this.panel.classList.add("several");
    this.panel.classList.remove("shielded");
    if (!this.list) this.line.before((this.list = document.createElement("ul")));
    while (this.rows.length < state.bars.length) this.rows.push(this.row(this.list));
    state.bars.forEach((bar, i) => this.fill(this.rows[i]!, bar));
    this.say(state.line, "en");
  }

  private row(list: HTMLElement): Row {
    const item = document.createElement("li");
    const face = document.createElement("img");
    face.alt = "";
    const name = document.createElement("span");
    const rim = document.createElement("s");
    const bar = document.createElement("i");
    rim.append(bar);
    item.append(face, name, rim);
    list.append(item);
    return { item, face, name, bar };
  }

  private fill({ item, face, name, bar }: Row, boss: HallBar): void {
    const url = FACES[boss.type] ?? "";
    if (face.getAttribute("src") !== url) face.src = url;
    write(name, boss.name);
    style(bar, "width", percent(boss.health));
    style(item, "--share", String(Math.round(boss.health * 200) / 200));
    for (const kind of ["next", "shielded", "fallen"] as const) {
      item.classList.toggle(kind, boss[kind]);
    }
  }

  private say(line: string, lang: string): void {
    write(this.line, line);
    this.line.lang = lang;
    hide(this.line, line === "");
  }
}
