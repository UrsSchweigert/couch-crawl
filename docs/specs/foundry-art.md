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

Nothing goes on a page that floors 1 to 10 load. What is shared and rendered already is lifted from the packed pages
of the Crypt and the last hall (`LIFTED` in `pack.py`). The pages come last in `PAGES`, since a page in front of the
others would move them.

Packed on 2027-01-01, in original pages with the normals: `foundry` 21 MiB, `casting` 16, `hotbramblet` 22,
`hotfrostling` 23, `hotbogbelly` 27, `hotrimespitter` 25, `hotsnowroller` 78. Together 8.3 MB of download. What a floor
holds then: `limits.md`, "Atlas pages".

In the game (`slag.ts`, `places.ts`): the melt lights the room itself, a light every seven cells, and no torch hangs on a
wall. A kerb runs along every edge of a lake, also along a wall. Without lighting (a slow computer) the stone is warm
instead of blue, and the melt stays as bright as rendered.

## Rendering

Rendered on 2027-01-01, run 53138904901 of "Render on AWS": artifact `frames` (150 MB, 2061 files), which GitHub
deletes on 2027-04-01. They are packed; whoever wants to pack them anew downloads them before then, or a second render
costs again.

Measured with four threads on 2027-01-01, with these entries and the real `render.py`: a floor 9 to 12 seconds, a
wall 4, a thing 3 to 5, a frame of a fiend about 3. That is 195 pictures of stone and things (117 for
`foundry`, 78 for `casting`) and 832 frames of fiends. On one spot c7i.8xlarge about 25 minutes and 0.35 USD,
or about an hour and a half on a machine with four cores.

The entries stood in `tools/art/waiting.json`, which the render scripts read beside the manifest
(`tools/art/README.md`), and are in the manifest since. The workflow "Render on AWS" renders them from `main`:

| Input | Value |
| --- | --- |
| `ids` | `foundry casting hotbramblet hotfrostling hotbogbelly hotrimespitter hotsnowroller` |
| `type` | `c7i.8xlarge` |
| `hours` | `1` |
| `only` | empty |
| `draft` | off |

`crypt` and `finale` do not go along: their pictures are rendered already and stand in the packed pages. The
new pages need some of them (doors, torches, chains, barrel, crate; the King's plates). `pack.py` takes those
from the renders, which are not kept, so with the game's wiring it has to learn to lift them from
`crypt.webp` and `final.webp`, whose `.json` files have the boxes of every picture.

With the wiring the entries move from `waiting.json` to `manifest.json`.
