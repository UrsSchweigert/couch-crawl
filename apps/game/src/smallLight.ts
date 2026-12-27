/**
 * The cheaper light: worked out once a frame for every fourth pixel each way, and not for every
 * pixel of every picture. The light itself is soft, so little of it is lost; what a lamp does to the
 * relief of a picture is still worked out in full, but as if all light came from one side. The first
 * thing a computer gets that is too slow with the full light (main.ts); `?measure=why` compares.
 */
import Phaser from "phaser";
import { LIGHT_VERTEX, smallFragment } from "./lightShader";
import { type Programs, setLights } from "./lights";

type Context = Phaser.Renderer.WebGL.DrawingContext;
type Texture = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
type Manager = Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager;
const { BatchHandlerQuad } = Phaser.Renderer.WebGL.RenderNodes;

/** Pixels of the screen for one of the light, each way. */
const COARSE = 4;
const PLAIN = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

class Filler extends BatchHandlerQuad {
  constructor(manager: Manager, what: "strength" | "way") {
    super(manager, {
      name: `SmallLight ${what}`,
      shaderName: `SMALL_${what}`,
      vertexSource: LIGHT_VERTEX,
      fragmentSource: smallFragment(what),
      shaderAdditions: [],
      instancesPerBatch: 1,
    } as Phaser.Types.Renderer.WebGL.RenderNodes.BatchHandlerConfig);
  }

  get ready(): boolean {
    return !!(this.programManager as unknown as Programs).getCurrentProgramSuite();
  }

  fill(context: Context, target: Context): void {
    const { width, height } = target;
    const buffer = this.vertexBufferLayout.buffer as unknown as {
      viewF32: Float32Array;
      update(bytes: number): void;
    };
    buffer.viewF32.fill(0);
    // The whole picture, in the chip's own measure.
    [-1, -1, -1, 1, 1, -1, 1, 1].forEach((value, i) => {
      buffer.viewF32[Math.floor(i / 2) * 7 + (i % 2)] = value;
    });
    buffer.update(this.bytesPerInstance);
    const programs = this.programManager as unknown as Programs;
    const suite = programs.getCurrentProgramSuite();
    if (!suite) return;
    const { renderer } = this.manager;
    setLights(renderer, context, programs);
    programs.setUniform("uProjectionMatrix", PLAIN);
    programs.setUniform("uStep", [context.width / width, context.height / height]);
    programs.applyUniforms(suite.program);
    (renderer as unknown as { drawElements(...of: unknown[]): void }).drawElements(
      ...[target, [], suite.program, suite.vao, this.indicesPerInstance, 0, this.topology],
    );
  }
}

export class SmallLight {
  private readonly parts: { filler: Filler; target: Context }[];
  private last = "";

  constructor(manager: Manager) {
    const { renderer } = manager;
    this.parts = (["strength", "way"] as const).map((what) => ({
      filler: new Filler(manager, what),
      target: new Phaser.Renderer.WebGL.DrawingContext(renderer, {
        width: 4,
        height: 4,
        autoClear: false,
      } as Phaser.Types.Renderer.WebGL.RenderNodes.DrawingContextOptions),
    }));
  }

  /** As LitBatch's. */
  get ready(): boolean {
    return this.parts.every(({ filler }) => filler.ready);
  }

  /** The two pictures for what is being drawn, made anew once a frame. */
  of(context: Context): [Texture, Texture] {
    const [width, height] = [context.width, context.height].map((n) => Math.ceil(n / COARSE)) as [
      number,
      number,
    ];
    const camera = context.camera!;
    const { frame } = camera.scene.game.loop;
    const now = [frame, camera.id, width, height].join();
    const [strength, way] = this.parts.map(({ filler, target }) => {
      if (now !== this.last) {
        if (target.width !== width || target.height !== height) target.resize(width, height);
        filler.fill(context, target);
      }
      return target.texture as unknown as Texture;
    });
    this.last = now;
    return [strength!, way!];
  }
}
