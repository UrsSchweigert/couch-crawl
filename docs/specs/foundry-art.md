# Pictures of the Old Foundry (#164)

Floors 11 and 12 and the Casting Hall (`foundry.md`). The models are `tools/blender/foundry.py` (stone and
things), `foundryfiends.py` (five fiends) and `molten.py` (iron, coke and melt, for both). **Drafts only
(2027-01-01):** the owner looks at them first, nothing has been rendered for the game.

## The look

| What | How |
| --- | --- |
| Floors 11 and 12 | Cool grey basalt, so that the slag, the heroes and the red of a warning stand out from it; some flags are riveted iron plates, some worn brick. Walls of sooty brick under an iron coping, tied with iron posts |
| The Casting Hall | Pale fireclay in large quiet slabs, squares of five tiles between cold bronze runnels; walls of heavy blocks with furnace mouths. The only light of melt is at its rim: no slag on its floor |
| Slag | Yellow and orange with black crust. Never the pinkish red of a warning (`0xff1f4b`) |
| Fiends | Joints, size and movement of the known ones, so that everybody knows what they do; the body is made of what lies about. Narrow glowing eyes, a fire behind the teeth |

| Fiend | Its coat |
| --- | --- |
| Bramblet | Gunmetal in barbed wire, nails for thorns, hot at their tips |
| Frostling | Melt under black crust, shards of slag glass for icicles; its eyes alone are still cold |
| Bogbelly | Scorched copper with rivets, a furnace for a belly behind bars, chimneys for warts |
| Rime Spitter | Ash-grey, feathers singed at their ends, a brass beak, an iron collar with a piece of chain |
| Snowroller | Violet tempered steel, a ball of slag in iron hoops for its snowball |

## Frames

- **Slag** is laid in cells of half a tile, like walls. `slag00` to `slag33` are a patch of four by four cells
  that repeats; they are as large as a cell and need no cutting (`diamond` in `pack.py` is for whole tiles).
- **Kerbs** lie on the border between a cell of slag and the floor: `slagKerb{x|y}{0|1}{a|b}`. The ground point
  is the middle of the border; `x` runs along x; `0` has the slag on the side of growing y (or x), `1` on the
  other; `a` and `b` are looks. `slagPost` goes on every corner where a kerb ends or turns, after the kerbs.
  All are 9 hundredths of a tile high: they can be drawn with the things that lie on the floor.
- **`slagBridgex`, `slagBridgey`**: an iron plate of one tile over a runnel one cell wide, which is a gap in
  the blocked cells. Only needed if the floors have such gaps.
- **Trap:** `trapSlagArmed`, `trapSlagUp`, one tile. **Light:** `lampFoundry` (about 64 screen pixels up), in
  the hall `castFontLit` (about 70) and `castFontUnlit` in place of the King's braziers.
- **Standing:** `pigs`, `cokeHeap`, `lampRack`, `anvil`, `mouldBoxes`. **Pillar:** `pillar` is a shaft furnace.
  **Spread:** `castingBed`, three cells by two. **On walls:** `tools`, `hoist`; in the hall `furnaceMouth`
  (`wallRow`, two cells). **Lying:** `deadSlag0`, `deadSlag1`.
- Floors, walls, joints and jambs have the crypt's names. They are not recoloured by `stone.py`.
- The melt glows by itself only as far as the game leaves it bright: it needs an `own` brightness
  (`GLOWS` in `places.ts`), and the slag a light here and there.

## Pages

| Page | What is on it | Loaded |
| --- | --- | --- |
| `foundry` | the entry `foundry`, and the doors, barrel, crate and flames that every place's page has (`SHARED` in `pack.py`) | floors 11 and 12 |
| `casting` | the entry `casting`, the King's plates (`finalPlateLit`, `finalPlateUnlit`, copied), flames | floor 13, in place of `final` |
| `hotbramblet`, `hotfrostling`, `hotbogbelly` | a fiend each | floors 11 and 12 |
| `hotrimespitter`, `hotsnowroller` | a fiend each | floor 12 |

Nothing goes on a page that floors 1 to 10 load. `pack.py` needs the two pages in `PAGES` and `TILES`, and a
list of what is shared that does not go by `stone.PAGES`.

If the coats take what the known five take (a guess until they are packed): about 192 MiB in original pages on floor 12
with its stone and 357 with the first three heroes, under the limit of 480; 72 for the three on floor 11.

## Rendering

Measured with four threads on 2027-01-01, with these entries and the real `render.py`: a floor 9 to 12 seconds, a
wall 4, a thing 3 to 5, a frame of a fiend about 3. That is 195 pictures of stone and things (117 for
`foundry`, 78 for `casting`) and 832 frames of fiends. On one spot c7i.8xlarge about 25 minutes and 0.35 USD.
`crypt` and `finale` go along, because `pack.py` copies doors, barrel, crate and the King's plates from their
renders, which are not kept. The same pictures take about an hour and a half on a machine with four cores.

## Entries for the manifest

They go into `tools/art/manifest.json` together with the game's wiring: the atlas tests ask for the pictures
of every figure listed there. The render server reads the manifest on
`main`, so it can only start once they are there (`render.py` knows the scripts already).

```json
[
  {
    "id": "foundry",
    "kind": "tile",
    "milestone": "M4",
    "script": "foundry.py",
    "prompt": "floors 11 and 12: cool grey basalt with riveted iron plates and worn brick, walls of sooty brick under an iron coping; cells of yellow and orange slag under black crust with basalt kerbs; a round iron drain that throws slag; a casting ladle full of melt between two trestles; a brick shaft furnace for a pillar; stacked pigs of iron, a heap of coke, a rack of unlit lamps, an anvil, moulding boxes, a bed of sand with the prints of lamps; tools and a hoist on the walls",
    "sharp": 2,
    "status": "pending"
  },
  {
    "id": "casting",
    "kind": "tile",
    "milestone": "M4",
    "script": "foundry.py",
    "prompt": "the Casting Hall: large pale fireclay slabs in squares between cold bronze runnels, walls of heavy dark blocks with furnace mouths, melt behind bars and a pipe above; a crucible of seething melt in a bronze cradle, lit and cold",
    "sharp": 2,
    "status": "pending"
  },
  {
    "id": "hotbramblet",
    "kind": "enemy",
    "milestone": "M4",
    "script": "foundryfiends.py",
    "prompt": "small and spiky: a ball of gunmetal wound in rusty barbed wire, bristling with nails that glow orange at their tips, narrow yellow eyes under a scowl, uneven fangs before a fire, clawed fists",
    "scale": 0.652,
    "sharp": 2,
    "samples": 24,
    "directions": 8,
    "animations": {
      "walk": 8,
      "attack": 8,
      "die": 4
    },
    "status": "pending"
  },
  {
    "id": "hotfrostling",
    "kind": "enemy",
    "milestone": "M4",
    "script": "foundryfiends.py",
    "prompt": "small and round: an imp of orange melt under rafts of black crust, plates of crust on its back, horns of black slag glass with hot tips, narrow ice-blue eyes, melt dripping from its brow, uneven fangs",
    "scale": 0.668,
    "sharp": 2,
    "samples": 24,
    "directions": 8,
    "animations": {
      "walk": 8,
      "attack": 8,
      "die": 4
    },
    "status": "pending"
  },
  {
    "id": "hotbogbelly",
    "kind": "enemy",
    "milestone": "M4",
    "script": "foundryfiends.py",
    "prompt": "low and wide: a fat toad of scorched copper with brass rivets, a furnace for a belly glowing behind iron bars, short chimneys on its back, slit yellow eyes under heavy brows, a turned-down mouth of fangs",
    "scale": 0.782,
    "sharp": 2,
    "samples": 24,
    "directions": 8,
    "animations": {
      "walk": 8,
      "attack": 8,
      "die": 4
    },
    "status": "pending"
  },
  {
    "id": "hotrimespitter",
    "kind": "enemy",
    "milestone": "M4",
    "script": "foundryfiends.py",
    "prompt": "hunched ash-grey vulture: singed feathers with embers at their ends, a sooty ruff, a bare scalded head with a long hooked brass beak, an iron collar with a piece of chain, glowing spurs, dragging wings in rags",
    "scale": 0.788,
    "sharp": 2,
    "samples": 24,
    "directions": 8,
    "animations": {
      "walk": 8,
      "attack": 8,
      "die": 4
    },
    "status": "pending"
  },
  {
    "id": "hotsnowroller",
    "kind": "enemy",
    "milestone": "M4",
    "script": "foundryfiends.py",
    "prompt": "big and round: a four-legged brute of violet tempered steel with a sooty bone scowl, hot horns and yellow eyes, carrying a huge ball of black slag with glowing cracks in two riveted iron hoops",
    "scale": 0.853,
    "sharp": 2,
    "samples": 24,
    "directions": 8,
    "animations": {
      "walk": 8,
      "attack": 8,
      "charge": 4,
      "die": 4
    },
    "status": "pending"
  }
]
```
