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
  cask: { half: 44, tall: 128 },
  stall: { half: 52, tall: 177 },
  tableShrooms: { half: 30, tall: 106 },
  bedx0: { half: 30, tall: 58 },
  bedy0: { half: 30, tall: 60 },
  bedx1: { half: 30, tall: 80 },
  bedy1: { half: 30, tall: 85 },
  // Of the village (village.py). Nobody gets behind its huts and fences.
  well: { half: 28, tall: 95 },
  washing: { half: 40, tall: 75 },
  barrow: { half: 24, tall: 50 },
  lampPost: { half: 12, tall: 95 },
  tallow: { half: 14, tall: 58 },
  mayor: { half: 14, tall: 62 },
  innkeeper: { half: 14, tall: 58 },
  gardener: { half: 16, tall: 60 },
  icecutter: { half: 14, tall: 62 },
  child: { half: 10, tall: 45 },
};

/** Undefined for a common wall, pillar or door. */
export const landmarkSize = (frame: string): Size | undefined => SIZES[frame];
