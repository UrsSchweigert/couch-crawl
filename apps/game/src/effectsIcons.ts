/**
 * A picture on each HUD button, laid over the slots of hud.ts: the rendered ones in
 * `public/assets/icons/`, and where there is none, or until it is loaded, chunky toy shapes
 * drawn in code. The layout numbers are the same as in hud.ts.
 */
import Phaser from "phaser";
import { ICONS, hudSlots, type IconName } from "./hudState";
import type { OwnState } from "./hud";

const SIZE = 64;
/** Screen pixels: between the slot's top edge and its label. */
const SHOWN = 36;
const SLOT = 72;
const GAP = 8;
const OUTLINE = "#14121c";

type C = CanvasRenderingContext2D;

/** Fills and outlines a shape, so it reads on the dark button. */
function piece(c: C, color: string, path: () => void): void {
  c.beginPath();
  path();
  c.closePath();
  c.lineWidth = 6;
  c.strokeStyle = OUTLINE;
  c.stroke();
  c.fillStyle = color;
  c.fill();
}

function polygon(c: C, color: string, points: ReadonlyArray<readonly [number, number]>): void {
  piece(c, color, () => points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y))));
}

const DRAW: Record<IconName, (c: C) => void> = {
  // A sword inside a turning arrow.
  sweep: (c) => {
    piece(c, "#ffd45a", () => {
      c.arc(32, 32, 27, -0.2, 4.4);
      c.arc(32, 32, 19, 4.4, -0.2, true);
    });
    polygon(c, "#ffd45a", [
      [21, 0],
      [39, 9],
      [23, 21],
    ]);
    polygon(c, "#eef2ff", [
      [28, 36],
      [41, 17],
      [47, 17],
      [46, 23],
      [33, 41],
    ]);
    polygon(c, "#b98a4a", [
      [22, 33],
      [38, 45],
      [34, 49],
      [19, 37],
    ]);
    polygon(c, "#b98a4a", [
      [27, 41],
      [32, 45],
      [24, 53],
      [20, 49],
    ]);
  },
  // A shield that shoves, with the push running off it.
  backOff: (c) => {
    polygon(c, "#7fb8ff", [
      [8, 10],
      [36, 10],
      [36, 36],
      [22, 56],
      [8, 36],
    ]);
    polygon(c, "#ffd45a", [
      [19, 19],
      [26, 19],
      [26, 41],
      [19, 41],
    ]);
    for (const [y, long] of [
      [14, 12],
      [30, 18],
      [46, 12],
    ] as const) {
      polygon(c, "#eef2ff", [
        [42, y - 3],
        [42 + long, y - 3],
        [46 + long, y],
        [42 + long, y + 3],
        [42, y + 3],
      ]);
    }
  },
  // An open mouth of a horn, and the shout that comes out of it.
  taunt: (c) => {
    polygon(c, "#b98a4a", [
      [4, 26],
      [14, 24],
      [14, 40],
      [4, 38],
    ]);
    polygon(c, "#ffd45a", [
      [14, 23],
      [34, 9],
      [34, 55],
      [14, 41],
    ]);
    for (const [radius, width] of [
      [12, 6],
      [23, 6],
    ] as const) {
      piece(c, "#eef2ff", () => {
        c.arc(33, 32, radius + width, -0.8, 0.8);
        c.arc(33, 32, radius, 0.8, -0.8, true);
      });
    }
  },
  // A round red flask with a cork.
  potion: (c) => {
    polygon(c, "#cfd8ee", [
      [25, 12],
      [39, 12],
      [39, 28],
      [25, 28],
    ]);
    piece(c, "#cfd8ee", () => c.arc(32, 40, 19, 0, Math.PI * 2));
    piece(c, "#e0455e", () => c.arc(32, 40, 14, -0.1, Math.PI + 0.1));
    polygon(c, "#b98a4a", [
      [24, 4],
      [40, 4],
      [38, 13],
      [26, 13],
    ]);
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(25, 34, 4, 0, Math.PI * 2);
    c.fill();
  },
  // A boot mid hop, with speed lines.
  dodge: (c) => {
    polygon(c, "#b98a4a", [
      [30, 6],
      [46, 8],
      [44, 30],
      [58, 38],
      [58, 48],
      [28, 46],
    ]);
    polygon(c, "#eef2ff", [
      [27, 48],
      [59, 50],
      [57, 57],
      [27, 54],
    ]);
    for (const [x, y] of [
      [4, 16],
      [10, 30],
      [4, 44],
    ] as const) {
      polygon(c, "#7ff0ff", [
        [x, y],
        [x + 16, y],
        [x + 16, y + 5],
        [x, y + 5],
      ]);
    }
  },
  // A heart with a cross on it.
  mend: (c) => {
    piece(c, "#7ddc5a", () => {
      c.moveTo(32, 58);
      c.bezierCurveTo(-4, 34, 6, 4, 24, 8);
      c.quadraticCurveTo(30, 10, 32, 18);
      c.quadraticCurveTo(34, 10, 40, 8);
      c.bezierCurveTo(58, 4, 68, 34, 32, 58);
    });
    cross(c, 32, 31, 11);
  },
  // A ring on the floor with a cross in it.
  circle: (c) => {
    piece(c, "#7ddc5a", () => c.ellipse(32, 40, 29, 18, 0, 0, Math.PI * 2));
    piece(c, "#2c5a24", () => c.ellipse(32, 40, 20, 11, 0, 0, Math.PI * 2));
    cross(c, 32, 26, 14);
  },
  // A burst of light.
  flash: (c) => {
    piece(c, "#8fd0ff", () => {
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        const r = i % 2 === 0 ? 29 : 15;
        c.lineTo(32 + Math.cos(angle) * r, 32 + Math.sin(angle) * r);
      }
    });
    piece(c, "#ffffff", () => c.arc(32, 32, 9, 0, Math.PI * 2));
  },
  // Three arrows fanning out.
  volley: (c) => {
    for (const angle of [-0.5, 0.5, 0]) {
      c.save();
      c.translate(32, 60);
      c.rotate(angle);
      polygon(c, "#f0dcae", [
        [-2, 0],
        [2, 0],
        [2, -40],
        [-2, -40],
      ]);
      polygon(c, "#eef2ff", [
        [0, -56],
        [8, -38],
        [-8, -38],
      ]);
      c.restore();
    }
  },
  // A net of rope.
  snare: (c) => {
    c.strokeStyle = OUTLINE;
    for (const [width, color] of [
      [9, OUTLINE],
      [4, "#e0c08a"],
    ] as const) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.beginPath();
      c.arc(32, 32, 25, 0, Math.PI * 2);
      for (const at of [-12, 0, 12]) {
        const half = Math.sqrt(25 * 25 - at * at);
        c.moveTo(32 + at, 32 - half);
        c.lineTo(32 + at, 32 + half);
        c.moveTo(32 - half, 32 + at);
        c.lineTo(32 + half, 32 + at);
      }
      c.stroke();
    }
  },
  // A hood with nobody in it.
  stealth: (c) => {
    piece(c, "#b070ff", () => {
      c.moveTo(32, 3);
      c.quadraticCurveTo(58, 16, 55, 58);
      c.lineTo(9, 58);
      c.quadraticCurveTo(6, 16, 32, 3);
    });
    piece(c, "#14121c", () => c.ellipse(32, 36, 14, 18, 0, 0, Math.PI * 2));
    c.fillStyle = "#ffffff";
    for (const x of [26, 38]) {
      c.beginPath();
      c.arc(x, 34, 3, 0, Math.PI * 2);
      c.fill();
    }
  },
};

function cross(c: C, x: number, y: number, size: number): void {
  const wide = size * 0.38;
  polygon(c, "#ffffff", [
    [x - wide, y - size],
    [x + wide, y - size],
    [x + wide, y - wide],
    [x + size, y - wide],
    [x + size, y + wide],
    [x + wide, y + wide],
    [x + wide, y + size],
    [x - wide, y + size],
    [x - wide, y + wide],
    [x - size, y + wide],
    [x - size, y - wide],
    [x - wide, y - wide],
  ]);
}

/** The key of the drawn picture. */
export function iconKey(name: IconName): string {
  return `icon-${name}`;
}

/** Relative, like the atlas, so it works under any base path. */
export const iconPath = (name: IconName): string => `assets/icons/${name}.png`;

/** These have a rendered picture; the others keep the drawn one. */
const RENDERED: readonly IconName[] = ["sweep", "backOff", "potion", "dodge"];

const renderedKey = (name: IconName): string => `${iconKey(name)}-rendered`;

/** Fetches the rendered pictures; each takes the place of the drawn one when it arrives. */
function loadIcons(scene: Phaser.Scene): void {
  for (const name of RENDERED) {
    if (!scene.textures.exists(renderedKey(name))) {
      scene.load.image(renderedKey(name), iconPath(name));
    }
  }
  scene.load.start();
}

function makeIcons(scene: Phaser.Scene): void {
  for (const name of ICONS) {
    if (scene.textures.exists(iconKey(name))) continue;
    const texture = scene.textures.createCanvas(iconKey(name), SIZE, SIZE);
    if (!texture) continue;
    texture.context.lineJoin = "round";
    DRAW[name](texture.context);
    texture.refresh();
  }
}

/** The same picture for the page: the rendered one, or the drawn one. */
export function iconImage(name: IconName): HTMLElement {
  if (RENDERED.includes(name)) {
    const image = document.createElement("img");
    image.src = iconPath(name);
    image.alt = "";
    return image;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d");
  if (context) {
    context.lineJoin = "round";
    DRAW[name](context);
  }
  return canvas;
}

export class HudIcons {
  private readonly images: Phaser.GameObjects.Image[];

  /** Same arguments as `Hud`, and created after it. */
  constructor(
    private readonly scene: Phaser.Scene,
    width: number,
    height: number,
    depth: number,
  ) {
    makeIcons(scene);
    const left = (width - (5 * SLOT + 4 * GAP)) / 2;
    const top = height - SLOT - GAP;
    this.images = Array.from({ length: 5 }, (_, i) =>
      scene.add
        .image(left + i * (SLOT + GAP) + SLOT / 2, top + 4 + SHOWN / 2, iconKey(ICONS[i]!))
        .setDisplaySize(SHOWN, SHOWN)
        .setScrollFactor(0)
        // Over the button, under its words and seconds.
        .setDepth(depth + 0.5),
    );
    loadIcons(scene);
  }

  draw(state: OwnState | undefined): void {
    const slots = state ? hudSlots(state) : [];
    this.images.forEach((image, i) => {
      const slot = slots[i];
      image.setVisible(slot !== undefined);
      if (!slot) return;
      const rendered = renderedKey(slot.icon);
      const key = this.scene.textures.exists(rendered) ? rendered : iconKey(slot.icon);
      if (image.texture.key !== key) image.setTexture(key).setDisplaySize(SHOWN, SHOWN);
      image.setAlpha(slot.cooling > 0 || slot.starved ? 0.35 : 1);
    });
  }
}
