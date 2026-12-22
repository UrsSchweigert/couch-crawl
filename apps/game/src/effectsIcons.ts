/**
 * A picture on each HUD button, laid over the slots of hud.ts: the rendered ones in
 * `public/assets/icons/`, and where there is none, or until it is loaded, chunky toy shapes
 * drawn in code. The layout numbers are the same as in hud.ts.
 */
import Phaser from "phaser";
import { hudSlots } from "./hudState";
import type { OwnState } from "./hud";

export const ICONS = ["sweep", "backOff", "taunt", "potion", "dodge"] as const;
export type IconName = (typeof ICONS)[number];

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
};

/** The key of the drawn picture. */
export function iconKey(name: IconName): string {
  return `icon-${name}`;
}

/** Relative, like the atlas, so it works under any base path. */
export const iconPath = (name: IconName): string => `assets/icons/${name}.png`;

/** These have a rendered picture; the others keep the drawn one. */
const RENDERED: readonly IconName[] = ["sweep", "backOff", "potion", "dodge"];

/** Fetches the rendered pictures and puts each on its button when it arrives. */
function loadIcons(scene: Phaser.Scene, images: readonly Phaser.GameObjects.Image[]): void {
  ICONS.forEach((name, i) => {
    if (!RENDERED.includes(name)) return;
    const key = `${iconKey(name)}-rendered`;
    const show = (): void => {
      images[i]!.setTexture(key).setDisplaySize(SHOWN, SHOWN);
    };
    if (scene.textures.exists(key)) return show();
    scene.load.once(`filecomplete-image-${key}`, show);
    scene.load.image(key, iconPath(name));
  });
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

export class HudIcons {
  private readonly images: Phaser.GameObjects.Image[];

  /** Same arguments as `Hud`, and created after it. */
  constructor(scene: Phaser.Scene, width: number, height: number, depth: number) {
    makeIcons(scene);
    const left = (width - (5 * SLOT + 4 * GAP)) / 2;
    const top = height - SLOT - GAP;
    this.images = ICONS.map((name, i) =>
      scene.add
        .image(left + i * (SLOT + GAP) + SLOT / 2, top + 4 + SHOWN / 2, iconKey(name))
        .setDisplaySize(SHOWN, SHOWN)
        .setScrollFactor(0)
        // Over the button, under its words and seconds.
        .setDepth(depth + 0.5),
    );
    loadIcons(scene, this.images);
  }

  draw(state: OwnState | undefined): void {
    const slots = state ? hudSlots(state.grit, state.ready) : [];
    this.images.forEach((image, i) => {
      const slot = slots[i];
      image.setVisible(slot !== undefined);
      if (slot) image.setAlpha(slot.cooling > 0 || slot.starved ? 0.35 : 1);
    });
  }
}
