/**
 * Switches off what `?measure=why` wants to know the cost of (why.ts), and times the page and the
 * graphics chip. Made only there: it changes the renderer in ways the game itself never does.
 */
import Phaser from "phaser";
import { AIR_DEPTH, FLOOR_EFFECT_DEPTH } from "./effects";
import { TEXTURE } from "./effectsTexture";
import { AIR } from "./livingTexture";
import type { Run } from "./measure";
import { FIGURE_PAGES } from "./pages";
import { RING_LIGHT } from "./ringTexture";
import { CAST_DEPTH, SHADE_DEPTH } from "./scenery";
import type { Sharpness } from "./sharpness";
import { SHRINE_LIGHT } from "./shrineTexture";
import { Costs, FEW_LIGHTS, SMALLER, type Cut, type WhyPart } from "./why";

/** As far as they are used here, of what Phaser's types leave out. */
interface Buffer {
  dataBuffer: ArrayBuffer;
  viewU8: Uint8Array;
  bufferType: number;
  bufferUsage: number;
  bind(): void;
  update(bytes?: number, offset?: number): void;
}
interface Inside {
  renderNodes: { getNode(name: string): { vertexBufferLayout: { buffer: Buffer } } };
  glWrapper: { updateBindingsFramebuffer(state: object): void };
}
type Thing = Phaser.GameObjects.GameObject & {
  depth: number;
  blendMode: number;
  texture?: Phaser.Textures.Texture;
};

const FIENDS = new Set(Object.values(FIGURE_PAGES).flat());
const { ADD } = Phaser.BlendModes;
/** Graphics of the blows (effects.ts) lie within so much of these depths. */
const LAYERS = 0.2;
const near = (depth: number, at: number): boolean => depth >= at && depth < at + LAYERS;

/** Which things in the room a cut leaves out. */
const LEFT_OUT: Partial<Record<Cut, (thing: Thing, key: string) => boolean>> = {
  shadows: ({ depth }) => depth === SHADE_DEPTH || depth === CAST_DEPTH,
  glows: ({ blendMode }, key) =>
    key.startsWith(RING_LIGHT) ||
    key.startsWith(SHRINE_LIGHT) ||
    (blendMode === (ADD as number) && key !== TEXTURE && key !== AIR),
  effects: (thing, key) =>
    key === TEXTURE ||
    thing instanceof Phaser.GameObjects.Particles.ParticleEmitter ||
    (thing instanceof Phaser.GameObjects.Graphics &&
      (near(thing.depth, FLOOR_EFFECT_DEPTH) || near(thing.depth, AIR_DEPTH))),
  air: (_, key) => key === AIR,
  // With the shadows they cast, which are the same pictures.
  fiends: (_, key) => FIENDS.has(key),
  panels: (thing, key) => thing instanceof Phaser.GameObjects.Text || key === "minimap",
};

export class WhyProbe {
  /** One for each part, in their order. */
  readonly costs: Costs[] = [];
  private cuts: readonly Cut[] = [];
  private readonly gl: WebGLRenderingContext | undefined;
  private readonly inside: Inside;
  /** Buffers that were given fresh memory, no longer of their full size. */
  private readonly shrunk = new Set<Buffer>();
  private starts = -1;
  private shaders = 0;
  private pictures = 0;
  private began = 0;
  private handing = 0;
  private fight = 0;
  private lastWork = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly sharpness: Sharpness,
    private readonly run: Run<WhyPart>,
  ) {
    const { renderer, cameras, events, game } = scene;
    this.inside = renderer as unknown as Inside;
    if (renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.gl = renderer.gl;
      this.countNew(this.gl);
      this.freshMemory();
    }
    const manager = cameras as unknown as {
      getVisibleChildren(children: Thing[], camera: unknown): Thing[];
    };
    const visible = manager.getVisibleChildren.bind(manager);
    manager.getVisibleChildren = (children, camera) => {
      const tests = this.cuts.flatMap((cut) => LEFT_OUT[cut] ?? []);
      const all = visible(children, camera);
      if (!tests.length) return all;
      return all.filter((thing) => !tests.some((out) => out(thing, thing.texture?.key ?? "")));
    };
    events.on(Phaser.Scenes.Events.PRE_UPDATE, () => this.begin());
    events.on(Phaser.Scenes.Events.PRE_RENDER, () => (this.handing = performance.now()));
    game.events.on(Phaser.Core.Events.POST_RENDER, () => this.end());
  }

  /** From now on exactly these are switched off. */
  apply(cuts: readonly Cut[]): void {
    this.cuts = cuts;
    const has = (cut: Cut): boolean => cuts.includes(cut);
    this.sharpness.limit(has("to720") ? SMALLER.to720 : has("to1080") ? SMALLER.to1080 : undefined);
    const { lights, cameras, game } = this.scene;
    const most = has("fewLights") ? FEW_LIGHTS : game.config.maxLights;
    Object.assign(lights, { maxLights: most });
    // Drawn into a picture first, whose edges the chip does not smooth, then copied to the screen.
    cameras.main.setForceComposite(has("edges"));
    document.body.classList.toggle("bare", has("panels"));
    if (!has("uploads")) this.fullMemory();
  }

  /** What the simulation took in this frame. */
  fought(ms: number): void {
    this.fight = ms;
  }

  private get now(): Costs {
    return (this.costs[this.run.done.length] ??= new Costs());
  }

  /** Before the frame counts: what is known now is about the one before. */
  private begin(): void {
    const { run } = this;
    if (run.starts !== this.starts) {
      this.starts = run.starts;
      this.costs[run.done.length] = new Costs();
    }
    if (run.part && run.phase === "counting") {
      const { rawDelta } = this.scene.game.loop;
      this.now.frame(rawDelta, this.lastWork, this.shaders, this.pictures);
    }
    this.shaders = 0;
    this.pictures = 0;
    this.began = performance.now();
  }

  private end(): void {
    const done = performance.now();
    this.lastWork = done - this.began;
    if (!this.run.part) return;
    if (this.run.phase === "counting") {
      const planned = this.handing - this.began - this.fight;
      this.now.work(this.fight, Math.max(planned, 0), done - this.handing);
    } else if (this.run.phase === "after" && this.gl) {
      // Reading a pixel back is the one thing for which every browser waits for the chip.
      this.inside.glWrapper.updateBindingsFramebuffer({ bindings: { framebuffer: null } });
      this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4));
      this.now.wait(performance.now() - done);
    }
  }

  /** Counts shaders and pictures that are handed to the chip: both can hold up a frame. */
  private countNew(gl: WebGLRenderingContext): void {
    const counted = (name: keyof WebGLRenderingContext, count: () => void): void => {
      const plain = (gl[name] as (...args: unknown[]) => unknown).bind(gl);
      Object.assign(gl, {
        [name]: (...args: unknown[]) => {
          count();
          return plain(...args);
        },
      });
    };
    counted("linkProgram", () => this.shaders++);
    for (const name of ["texImage2D", "compressedTexImage2D", "texSubImage2D"] as const) {
      counted(name, () => this.pictures++);
    }
  }

  /**
   * Phaser writes every batch of a frame to the start of the same buffer, while the chip may still
   * read the last one from it. With "uploads" each gets memory of its own instead.
   */
  private freshMemory(): void {
    const { buffer } = this.inside.renderNodes.getNode("BatchHandlerQuad").vertexBufferLayout;
    const kind = Object.getPrototypeOf(buffer) as Buffer;
    const plain = kind.update;
    const { gl, shrunk } = this;
    const fresh = (): boolean => this.cuts.includes("uploads");
    kind.update = function (this: Buffer, bytes?: number, offset?: number): void {
      if (!fresh() || offset || bytes === undefined || this.bufferType !== gl!.ARRAY_BUFFER) {
        plain.call(this, bytes, offset);
        return;
      }
      shrunk.add(this);
      this.bind();
      gl!.bufferData(this.bufferType, this.viewU8.subarray(0, bytes), this.bufferUsage);
    };
  }

  private fullMemory(): void {
    for (const buffer of this.shrunk) {
      buffer.bind();
      this.gl!.bufferData(buffer.bufferType, buffer.dataBuffer, buffer.bufferUsage);
    }
    this.shrunk.clear();
  }
}
