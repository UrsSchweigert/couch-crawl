/** How large the landmarks of the places look (tools/blender/landmarks.py), for seeThrough.ts. No Phaser. */

export interface Size {
  /** Half its width, in the measure of seeThrough.ts. */
  half: number;
  /** Pixels from its ground point to its top. */
  tall: number;
}

const SIZES: Readonly<Record<string, Size>> = {
  statue: { half: 20, tall: 157 },
  gardenTree: { half: 34, tall: 190 },
  iceStack: { half: 25, tall: 139 },
};

/** Undefined for a common wall, pillar or door. */
export const landmarkSize = (frame: string): Size | undefined => SIZES[frame];
