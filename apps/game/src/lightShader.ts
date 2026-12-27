/**
 * The shader of the lit room (oneBatch.ts), and how a picture's place in it is packed into one
 * number. No Phaser, so it is tested in Node.
 */

/** Pictures one draw call can take from, each with its relief: together the 16 WebGL promises. */
export const SLOTS = 8;
/** For shapes that are drawn without a picture. */
export const NO_PICTURE = SLOTS;
export const MOST_LIGHTS = 16;

const TURN = Math.PI * 2;
/** Room for a turn of a half circle each way, and nothing at a border of the next number. */
const MIDDLE = 4;
const STEP = 8;

/**
 * Which of the pictures, how far it is turned, and whether it is lit: below 0 it is not. As one
 * number, for that is what a corner has room for. A picture that is not turned loses nothing.
 */
export function pack(slot: number, lit: boolean, turned = 0): number {
  if (!lit) return -(slot * STEP + MIDDLE);
  const turn = Math.abs(turned) > Math.PI ? turned - TURN * Math.round(turned / TURN) : turned;
  return slot * STEP + MIDDLE + turn;
}

/** The same sums as in the shader. */
export function unpack(packed: number): { slot: number; lit: boolean; turned: number } {
  const size = Math.abs(packed);
  const slot = Math.floor(size / STEP);
  return { slot, lit: packed > 0, turned: size - slot * STEP - MIDDLE };
}

/** Whether nothing of four corners can be in a picture of this size. */
export function outside(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  width: number,
  height: number,
): boolean {
  return (
    (x0 <= 0 && x1 <= 0 && x2 <= 0 && x3 <= 0) ||
    (y0 <= 0 && y1 <= 0 && y2 <= 0 && y3 <= 0) ||
    (x0 >= width && x1 >= width && x2 >= width && x3 >= width) ||
    (y0 >= height && y1 >= height && y2 >= height && y3 >= height)
  );
}

export const LIGHT_VERTEX = `
#pragma phaserTemplate(shaderName)
precision highp float;
uniform mat4 uProjectionMatrix;
uniform float uCameraTurn;
attribute vec2 inPosition;
attribute vec2 inTexCoord;
attribute float inTexDatum;
attribute vec4 inTintEffect;
attribute vec4 inTint;
varying vec2 outTexCoord;
varying vec4 outTintEffect;
varying vec4 outTint;
/* Which picture, whether it is lit, and the sine and cosine of its turn. */
varying vec4 outPlace;
void main ()
{
    gl_Position = uProjectionMatrix * vec4(inPosition, 1.0, 1.0);
    outTexCoord = inTexCoord;
    outTint = inTint;
    outTintEffect = inTintEffect * vec4(1.0, 1.0, 1.0, 255.0);
    float size = abs(inTexDatum);
    float slot = floor(size / ${STEP}.0);
    float back = -(size - slot * ${STEP}.0 - ${MIDDLE}.0) - uCameraTurn;
    outPlace = vec4(slot, step(0.0, inTexDatum), sin(back), cos(back));
}
`;

const fromSlot = (sampler: string, slots: number): string =>
  Array.from(
    { length: slots },
    (_, i) => `    if (outPlace.x < ${i}.5) return texture2D(${sampler}[${i}], outTexCoord);\n`,
  ).join("");

/**
 * What the light of this game does unlike Phaser's, once for both shaders: Phaser's own, which
 * scenery.ts changes with LIGHT_PATCHES, and the one below.
 *
 * Phaser's lights fall off in a circle on the screen. The floor is seen at 30 degrees, so a pool of
 * light on it is an ellipse twice as wide as high: stretch the vertical distance.
 */
export const STRETCH = "lightDir.y *= 2.0;";
/** Pixels out of a light's reach skip it: with torches about, that is most of the cost. */
export const SKIP = "if (dot(lightDir, lightDir) >= reach * reach) continue;";
/** Light reaches a little round the edges, as if thrown back by the room. */
export const facing = (way: string): string => `max((dot(normal, ${way}) + 0.25) / 1.25, 0.0)`;
/** The rim of a pool is redder than its middle. */
export const RIM = "attenuation * mix(vec3(1.0, 0.76, 0.5), vec3(1.0), attenuation)";
/**
 * Strong light bends towards a limit instead of washing the colours out. Figures also have a floor
 * under their light, carried in the second tint (art.ts); it is black on all else.
 */
export const limited = (ambient: string, light: string): string =>
  `max(${ambient} + ${light} / (1.0 + 0.3 * ${light}), outTintEffect.bgr)`;
/** Phaser's own, and copied from it: how light fades with the distance. */
export const FADE = "clamp(1.0 - distToSurf * distToSurf / (radius * radius), 0.0, 1.0)";

/** Changes to Phaser's light shader, as [original line, replacement]. */
export const LIGHT_PATCHES = [
  [
    "vec3 lightNormal = normalize(lightDir);",
    `${STRETCH}\n` +
      "            float reach = light.radius / res.x * uCamera.w;\n" +
      `            ${SKIP}\n` +
      "            vec3 lightNormal = normalize(lightDir);",
  ],
  [
    "float diffuseFactor = max(dot(normal, lightNormal), 0.0);",
    `float diffuseFactor = ${facing("lightNormal")};`,
  ],
  [
    "finalColor += (attenuation * diffuse) * light.intensity;",
    `finalColor += ${RIM} * diffuse * light.intensity;`,
  ],
  [
    "vec4 colorOutput = vec4(uAmbientLightColor + finalColor, 1.0);",
    `vec4 colorOutput = vec4(${limited("uAmbientLightColor", "finalColor")}, 1.0);`,
  ],
] as const;

/** What all the shaders here know of the lights. */
const LIGHTS = `
precision highp float;
uniform vec2 uResolution;
uniform float uZoom;
/* Where on the screen, how high, how far it reaches. */
uniform vec4 uLightAt[${MOST_LIGHTS}];
uniform vec4 uLightColor[${MOST_LIGHTS}];
uniform int uLightCount;
`;

/** Goes through the lights at a pixel; `each` has the way to one and its strength there. */
const everyLight = (pixel: string, each: string): string => `
    float res = min(uResolution.x, uResolution.y) * uZoom;
    for (int index = 0; index < ${MOST_LIGHTS}; ++index)
    {
        if (index >= uLightCount) break;
        vec4 at = uLightAt[index];
        vec3 lightDir = vec3((at.xy / res) - (${pixel} / res), at.z / res);
        ${STRETCH}
        float reach = at.w / res * uZoom;
        ${SKIP}
        float distToSurf = length(lightDir) * uZoom;
        float radius = reach * uZoom;
        float attenuation = ${FADE};
        vec4 color = uLightColor[index];
        vec3 strength = ${RIM} * color.rgb * color.a;
        ${each}
    }`;

const EXACT = `
vec3 lightOn (vec3 normal)
{
    vec3 sum = vec3(0.0);
    ${everyLight("gl_FragCoord.xy", `sum += strength * ${facing("normalize(lightDir)")};`)}
    return sum;
}
`;

/** Pictures a draw call can take from when the light comes from two pictures of its own. */
export const SLOTS_SMALL = SLOTS - 1;

/** The light as a small picture has it: how strong, and from where on the whole. */
const FROM_SMALL = `
uniform sampler2D uStrength;
uniform sampler2D uWay;
/* From a pixel of the screen to a place in the small pictures. */
uniform vec2 uToSmall;
vec3 lightOn (vec3 normal)
{
    vec2 at = gl_FragCoord.xy * uToSmall;
    vec3 kept = texture2D(uStrength, at).rgb;
    kept *= kept;
    vec3 way = texture2D(uWay, at).rgb * 2.0 - 1.0;
    return kept / max(1.0 - kept, 0.004) * ${facing("way")};
}
`;

/** Where the light comes from: worked out for each pixel as ever, or the cheaper one of smallLight.ts. */
export type LightFrom = "exact" | "small";

/**
 * The sums of Phaser's own light shader with the changes above (LIGHT_PATCHES), so that a
 * room looks the same with either. What is left out cannot be seen: nothing is worked out where a
 * picture is transparent, or black like the shadows, for light does not change either.
 * `tint`: Phaser's function of that name.
 */
export function lightFragment(tint: string, from: LightFrom = "exact"): string {
  const slots = from === "exact" ? SLOTS : SLOTS_SMALL;
  return `
#pragma phaserTemplate(shaderName)
${LIGHTS}
uniform vec3 uAmbient;
uniform sampler2D uPictures[${slots}];
uniform sampler2D uReliefs[${slots}];
varying vec2 outTexCoord;
varying vec4 outTintEffect;
varying vec4 outTint;
varying vec4 outPlace;
vec4 picture ()
{
${fromSlot("uPictures", slots)}    return vec4(1.0);
}
vec4 relief ()
{
${fromSlot("uReliefs", slots)}    return vec4(0.5, 0.5, 1.0, 1.0);
}
${tint}
${from === "exact" ? EXACT : FROM_SMALL}
void main ()
{
    vec4 color = picture();
    if (color.a == 0.0)
    {
        gl_FragColor = vec4(0.0);
        return;
    }
    color = applyTint(color);
    if (outPlace.y > 0.5 && color.r + color.g + color.b > 0.0)
    {
        vec3 bump = relief().rgb * 2.0 - 1.0;
        vec3 normal = normalize(vec3(
            outPlace.w * bump.x - outPlace.z * bump.y,
            outPlace.z * bump.x + outPlace.w * bump.y,
            bump.z
        ));
        vec3 light = lightOn(normal);
        color.rgb *= ${limited("uAmbient", "light")};
    }
    gl_FragColor = color;
}
`;
}

/** Fills a small picture with the light, once a frame: `what` is one of the two FROM_SMALL reads. */
export const smallFragment = (what: "strength" | "way"): string => `
#pragma phaserTemplate(shaderName)
${LIGHTS}
/* Pixels of the screen for one here. */
uniform vec2 uStep;
varying vec2 outTexCoord;
varying vec4 outTintEffect;
varying vec4 outTint;
varying vec4 outPlace;
void main ()
{
    vec3 sum = vec3(0.0);
    vec3 way = vec3(0.0);
    float all = 0.0;
    vec2 pixel = gl_FragCoord.xy * uStep;
    ${everyLight(
      "pixel",
      `sum += strength;
        float much = dot(strength, vec3(0.3, 0.6, 0.1));
        way += normalize(lightDir) * much;
        all += much;`,
    )}
    gl_FragColor = vec4(${
      what === "strength" ? "sqrt(sum / (1.0 + sum))" : "way / max(all, 0.0001) * 0.5 + 0.5"
    }, 1.0);
}
`;
