/**
 * Hands the lit room to the graphics chip in few pieces. Phaser starts a new draw call, with all
 * lights and a new write to the same buffer, whenever the next lit picture is from another page of
 * the atlas, and changes the shader for every name or health bar between the figures. Here pictures
 * of up to eight pages, lit and unlit, and shapes go in one call. What cannot be seen is left out.
 * The picture is the same (docs/specs/limits.md, "Few draw calls with the lights on").
 */
import Phaser from "phaser";
import {
  LIGHT_VERTEX,
  MOST_LIGHTS,
  NO_PICTURE,
  SLOTS,
  lightFragment,
  outside,
  pack,
} from "./lightShader";

type Context = Phaser.Renderer.WebGL.DrawingContext;
type Texture = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
type Manager = Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager;
const { BatchHandlerQuad } = Phaser.Renderer.WebGL.RenderNodes;

/** What a picture wants of the batch; as far as it is used here. */
interface Options {
  lighting?: { normalGLTexture: Texture; normalMapRotation: number } | null;
  smoothPixelArt?: boolean;
}
type Batch = LitBatch["batch"];
type Shapes = LitBatch["shape"];
/** Of what Phaser's types leave out. */
interface Programs {
  getAddition(name: string): { additions: { fragmentHeader: string } } | null;
  setUniform(name: string, value: unknown): void;
  applyUniforms(program: unknown): void;
  getCurrentProgramSuite(): { program: unknown; vao: unknown } | null;
}
/** So many pictures are written at once: a frame has about 2,000. */
const AT_ONCE = 4096;
/** Tint modes, as Phaser numbers them. */
const FILL = 1;
/** Numbers for each corner: place, place in the picture, `pack`, and the two tints. */
const CORNER = 7;

interface Piece {
  start: number;
  count: number;
  textures: (Texture | undefined)[];
}

class LitBatch extends BatchHandlerQuad {
  private readonly programs = this.programManager as unknown as Programs;
  /** By slot: the picture, its relief, and the piece it was last used in. */
  private readonly pictures: (Texture | undefined)[] = [];
  private readonly reliefs: (Texture | undefined)[] = [];
  private readonly usedIn: number[] = Array<number>(SLOTS).fill(-1);
  private pieces: Piece[] = [];
  /** Goes up with every piece, so that a slot in use is not given away. */
  private piece = 0;
  private start = 0;
  private last = 0;
  private readonly at = new Float32Array(MOST_LIGHTS * 4);
  private readonly color = new Float32Array(MOST_LIGHTS * 4);
  private readonly matrix = new Phaser.GameObjects.Components.TransformMatrix();
  private readonly spot = new Phaser.Math.Vector2();

  constructor(manager: Manager, tint: string) {
    super(manager, {
      name: "LitBatch",
      shaderName: "LIT",
      vertexSource: LIGHT_VERTEX,
      fragmentSource: lightFragment(tint),
      shaderAdditions: [],
      instancesPerBatch: AT_ONCE,
    } as Phaser.Types.Renderer.WebGL.RenderNodes.BatchHandlerConfig);
    const from = (first: number): number[] => Array.from({ length: SLOTS }, (_, i) => first + i);
    this.programs.setUniform("uPictures[0]", from(0));
    this.programs.setUniform("uReliefs[0]", from(SLOTS));
  }

  /** The slot of a picture in the piece under way; begins another piece if all are taken. */
  private slot(picture: Texture, relief: Texture | undefined): number {
    const { pictures, reliefs, usedIn } = this;
    const fits = (i: number): boolean =>
      pictures[i] === picture && (relief === undefined || reliefs[i] === relief);
    let found = fits(this.last) ? this.last : -1;
    for (let i = 0; found < 0 && i < SLOTS; i++) if (fits(i)) found = i;
    if (found < 0) {
      // The one that has not been used for longest.
      found = 0;
      for (let i = 1; i < SLOTS; i++) if (usedIn[i]! < usedIn[found]!) found = i;
      if (usedIn[found] === this.piece) this.cut();
      pictures[found] = picture;
      reliefs[found] = relief;
    }
    usedIn[found] = this.piece;
    this.last = found;
    return found;
  }

  private get memory(): { viewF32: Float32Array; viewU32: Uint32Array } {
    return this.vertexBufferLayout.buffer as { viewF32: Float32Array; viewU32: Uint32Array };
  }

  /** Ends the piece under way. */
  private cut(): void {
    const count = this.instanceCount - this.start;
    if (count > 0) {
      const textures: (Texture | undefined)[] = Array<undefined>(SLOTS * 2).fill(undefined);
      for (let i = 0; i < SLOTS; i++) {
        if (this.usedIn[i] !== this.piece) continue;
        textures[i] = this.pictures[i];
        textures[i + SLOTS] = this.reliefs[i];
      }
      this.pieces.push({ start: this.start, count, textures });
    }
    this.start = this.instanceCount;
    this.piece++;
  }

  private begin(context: Context): void {
    // This draws what another handler has collected.
    if (this.instanceCount === 0) this.manager.setCurrentBatchNode(this, context);
  }

  private filled(context: Context): void {
    this.instanceCount++;
    if (this.instanceCount === this.instancesPerBatch) this.run(context);
  }

  /** Written out, corner by corner: this runs for every picture of every frame. */
  override batch(
    context: Context,
    texture: Texture,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    u: number,
    v: number,
    wide: number,
    high: number,
    mode: number,
    tl: number,
    bl: number,
    tr: number,
    br: number,
    options: Options,
    tl2 = 0,
    bl2 = 0,
    tr2 = 0,
    br2 = 0,
  ): void {
    this.begin(context);
    const { lighting } = options;
    const slot = this.slot(texture, lighting?.normalGLTexture);
    const place = pack(slot, !!lighting, lighting?.normalMapRotation);
    const { viewF32, viewU32 } = this.memory;
    let i = this.instanceCount * this.floatsPerInstance;
    for (let corner = 0; corner < 4; corner++) {
      // Below left, above left, below right, above right.
      const below = corner === 0 || corner === 2;
      const left = corner < 2;
      viewF32[i] = left ? (below ? x1 : x0) : below ? x3 : x2;
      viewF32[i + 1] = left ? (below ? y1 : y0) : below ? y3 : y2;
      viewF32[i + 2] = left ? u : u + wide;
      viewF32[i + 3] = below ? v + high : v;
      viewF32[i + 4] = place;
      const second = left ? (below ? bl2 : tl2) : below ? br2 : tr2;
      viewU32[i + 5] = ((mode << 24) | (second & 0xffffff)) >>> 0;
      viewU32[i + 6] = left ? (below ? bl : tl) : below ? br : tr;
      i += CORNER;
    }
    this.filled(context);
  }

  /** Shapes come as triangles: each is a picture whose last two corners are one. */
  shape(
    context: Context,
    corners: readonly number[],
    at: ArrayLike<number>,
    colors: readonly number[],
  ): void {
    const place = pack(NO_PICTURE, false);
    for (let c = 0; c < corners.length; c += 3) {
      this.begin(context);
      const { viewF32, viewU32 } = this.memory;
      let i = this.instanceCount * this.floatsPerInstance;
      for (let which = 0; which < 4; which++) {
        const corner = corners[c + Math.min(which, 2)]!;
        viewF32[i] = at[corner * 2]!;
        viewF32[i + 1] = at[corner * 2 + 1]!;
        viewF32[i + 2] = 0;
        viewF32[i + 3] = 0;
        viewF32[i + 4] = place;
        viewU32[i + 5] = FILL << 24;
        viewU32[i + 6] = colors[corner]!;
        i += CORNER;
      }
      this.filled(context);
    }
  }

  override run(context: Context): void {
    if (this.instanceCount === 0) return;
    this.onRunBegin(context);
    this.cut();
    (this.vertexBufferLayout.buffer as unknown as { update(bytes: number): void }).update(
      this.instanceCount * this.bytesPerInstance,
    );
    const suite = this.programs.getCurrentProgramSuite();
    if (suite) {
      this.lights(context);
      this.programs.applyUniforms(suite.program);
      const renderer = this.manager.renderer as unknown as {
        drawElements(...of: unknown[]): void;
      };
      for (const { start, count, textures } of this.pieces) {
        renderer.drawElements(
          ...[context, textures, suite.program, suite.vao],
          ...[count * this.indicesPerInstance, start * this.bytesPerIndexPerInstance],
          this.topology,
        );
      }
    }
    this.pieces = [];
    this.start = 0;
    this.instanceCount = 0;
    this.onRunEnd(context);
  }

  /** As Phaser's `updateLightingUniforms`, in two writes instead of four for each light. */
  private lights(context: Context): void {
    const { programs, matrix, spot, at, color } = this;
    const { width, height } = context;
    const camera = context.camera as Phaser.Cameras.Scene2D.Camera & {
      matrixCombined: Phaser.GameObjects.Components.TransformMatrix;
      rotation: number;
    };
    const renderer = this.manager.renderer as unknown as {
      setProjectionMatrixFromDrawingContext(context: Context): void;
      projectionMatrix: { val: Float32Array };
    };
    renderer.setProjectionMatrixFromDrawingContext(context);
    const { lights } = camera.scene;
    const found = lights.getLights(camera) as unknown as { light: Phaser.GameObjects.Light }[];
    const count = Math.min(found.length, MOST_LIGHTS);
    for (let i = 0; i < count; i++) {
      const { light } = found[i]!;
      matrix.copyWithScrollFactorFrom(
        ...([camera.matrixCombined, camera.scrollX, camera.scrollY] as const),
        ...([light.scrollFactorX, light.scrollFactorY] as const),
      );
      matrix.transformPoint(light.x, light.y, spot);
      at.set([spot.x, height - spot.y, (light.z ?? 0) * camera.zoom, light.radius], i * 4);
      color.set([light.color.r, light.color.g, light.color.b, light.intensity], i * 4);
    }
    const { r, g, b } = lights.ambientColor;
    programs.setUniform("uProjectionMatrix", renderer.projectionMatrix.val);
    programs.setUniform("uResolution", [width, height]);
    programs.setUniform("uCameraTurn", camera.rotation);
    programs.setUniform("uZoom", camera.zoom);
    programs.setUniform("uAmbient", [r, g, b]);
    programs.setUniform("uLightCount", count);
    programs.setUniform("uLightAt[0]", at);
    programs.setUniform("uLightColor[0]", color);
  }
}

/** One for each renderer. */
export class OneBatch {
  /** Off: everything goes through Phaser's own handlers, as `?measure=why` compares. */
  on = true;
  private readonly lit: LitBatch | undefined;

  /** Where the shader or the chip does not allow it, nothing is changed. */
  constructor(scene: Phaser.Scene) {
    const { renderer } = scene;
    if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
    const manager = renderer.renderNodes;
    const quads = manager.getNode("BatchHandlerQuad") as unknown as { batch: Batch };
    const { programManager } = quads as unknown as { programManager: Programs };
    const tint = programManager.getAddition("Tint")?.additions.fragmentHeader;
    if (!tint?.includes("vec4 applyTint") || renderer.maxTextures < SLOTS * 2) return;
    const lit = new LitBatch(manager, tint);
    this.lit = lit;
    const plain = quads.batch.bind(quads);
    const joined = lit.batch.bind(lit);
    quads.batch = (
      context,
      texture,
      x0,
      y0,
      x1,
      y1,
      x2,
      y2,
      x3,
      y3,
      u,
      v,
      wide,
      high,
      mode,
      tl,
      bl,
      tr,
      br,
      options,
      tl2,
      bl2,
      tr2,
      br2,
    ) => {
      const { width, height } = context;
      if (this.on && outside(x0, y0, x1, y1, x2, y2, x3, y3, width, height)) return;
      const batch = this.takes(context) ? joined : plain;
      batch(
        context,
        texture,
        x0,
        y0,
        x1,
        y1,
        x2,
        y2,
        x3,
        y3,
        u,
        v,
        wide,
        high,
        mode,
        tl,
        bl,
        tr,
        br,
        options,
        tl2,
        bl2,
        tr2,
        br2,
      );
    };
  }

  private takes(context: Context): boolean {
    return this.on && !!context.camera?.scene?.lights.active;
  }

  /** Lets shapes that stand between the figures go with them. Not for large ones: they take more room. */
  join(graphics: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics {
    const { lit } = this;
    if (!lit) return graphics;
    const plain = (graphics.defaultRenderNodes as Record<string, unknown>)["Submitter"] as {
      batch(...shape: [...Parameters<Shapes>, lighting: unknown]): void;
    };
    const node = {
      name: "ShapesAmongFigures",
      batch: (
        context: Context,
        corners: readonly number[],
        at: ArrayLike<number>,
        colors: readonly number[],
        lighting: unknown,
      ): void => {
        if (this.takes(context)) lit.shape(context, corners, at, colors);
        else plain.batch(context, corners, at, colors, lighting);
      },
    };
    return graphics.setRenderNodeRole(
      "Submitter",
      node as unknown as Phaser.Renderer.WebGL.RenderNodes.RenderNode,
    );
  }
}
