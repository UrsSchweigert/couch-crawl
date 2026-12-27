/** Hands the lights of a scene to a shader of lightShader.ts. */
import Phaser from "phaser";
import { MOST_LIGHTS } from "./lightShader";

type Context = Phaser.Renderer.WebGL.DrawingContext;
/** Of what Phaser's types leave out. */
export interface Programs {
  getAddition(name: string): { additions: { fragmentHeader: string } } | null;
  setUniform(name: string, value: unknown): void;
  applyUniforms(program: unknown): void;
  getCurrentProgramSuite(): { program: unknown; vao: unknown } | null;
}

const matrix = new Phaser.GameObjects.Components.TransformMatrix();
const spot = new Phaser.Math.Vector2();
const at = new Float32Array(MOST_LIGHTS * 4);
const colors = new Float32Array(MOST_LIGHTS * 4);

/** As Phaser's `updateLightingUniforms`, in two writes instead of four for each light. */
export function setLights(
  from: Phaser.Renderer.WebGL.WebGLRenderer,
  context: Context,
  programs: Programs,
): void {
  const { width, height } = context;
  const camera = context.camera as Phaser.Cameras.Scene2D.Camera & {
    matrixCombined: Phaser.GameObjects.Components.TransformMatrix;
    rotation: number;
  };
  const renderer = from as unknown as {
    setProjectionMatrixFromDrawingContext(context: Context): void;
    projectionMatrix: { val: Float32Array };
  };
  renderer.setProjectionMatrixFromDrawingContext(context);
  const { lights } = camera.scene;
  const found = lights.getLights(camera) as unknown as { light: Phaser.GameObjects.Light }[];
  const count = Math.min(found.length, MOST_LIGHTS);
  for (let i = 0; i < count; i++) {
    const { light } = found[i]!;
    const { scrollFactorX, scrollFactorY, color } = light;
    const { matrixCombined, scrollX, scrollY } = camera;
    matrix.copyWithScrollFactorFrom(matrixCombined, scrollX, scrollY, scrollFactorX, scrollFactorY);
    matrix.transformPoint(light.x, light.y, spot);
    at.set([spot.x, height - spot.y, (light.z ?? 0) * camera.zoom, light.radius], i * 4);
    colors.set([color.r, color.g, color.b, light.intensity], i * 4);
  }
  const { r, g, b } = lights.ambientColor;
  programs.setUniform("uProjectionMatrix", renderer.projectionMatrix.val);
  programs.setUniform("uResolution", [width, height]);
  programs.setUniform("uCameraTurn", camera.rotation);
  programs.setUniform("uZoom", camera.zoom);
  programs.setUniform("uAmbient", [r, g, b]);
  programs.setUniform("uLightCount", count);
  programs.setUniform("uLightAt[0]", at);
  programs.setUniform("uLightColor[0]", colors);
}
