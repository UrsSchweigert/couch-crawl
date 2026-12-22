# Art direction study (2026-12-22)

The owner chose look **D**: a lit toy diorama, rendered from Blender into isometric sprites, lit by torches in the game, with decoration that moves (decision D6).

| File | Shows |
| --- | --- |
| `mock_D_prerendered_lit_1920.png` | The chosen look |
| `mock_biome_life.gif` | The crypt biome with flicker, embers, fog, plants and critters |
| `mock_comparison.png` | A to D: pixel art and pre-rendered looks compared |
| `mock_comparison_nonpixel.png` | D to G: toy, clay, toon and flat looks compared |

The mock scenes are composed outside the game, and their torch light is simulated. The same look was then tried in the game (below). The scripts that made them are in `tools/blender/study/`. They are experiments, not the asset pipeline (task M1-16).

## Lighting in the game (M1-10a)

- One atlas and one matching normal atlas (`tools/blender/spike_tiles.py` with the builders in `stonework.py`, then `pack_spike.py`), stored as WebP. With lighting on, Phaser draws one texture per call, so everything lit must share an atlas.
- The client patches four lines of Phaser's light shader (`LIGHT_PATCHES` in `apps/game/src/scenery.ts`): the vertical distance counts twice, which gives elliptical pools on the floor; light reaches a little round edges; the rim of a pool is redder than its middle; strong light bends towards a limit instead of washing out. Check them when Phaser is updated; the console warns if a line is gone.
- Canvas 1280 by 720, linear filtering, tiles 160 pixels wide.
- Lighting goes off by itself when the mean frame time of 120 frames is over 22 ms, and the L key or `?lights=off` switches it by hand. `?stress` fills the room with 10 heroes and 100 enemies; `?perf` shows frame times.
- Known limits of the spike: a browser that caps itself at 30 frames a second (energy saver) also switches lighting off. Without WebGL the unlit room is not toned down.
- Enemy sprites are not mirrored: a flipped sprite is lit from the wrong side, so M1-16 renders the directions.
- Open for M1-16: figures in dark corners are hard to see; characters should stay partly unlit, as in the mock.

## Biomes and their life

| Biome | Living details | Props and hazards |
| --- | --- | --- |
| Overgrown crypt | Torch flicker, embers, dust in the light, ground fog, ferns, glowing fungi, rats, dripping water | Braziers, urns, roots; spike traps, collapsing floor |
| Ember forge | Pulsing lava glow, heat shimmer, sparks, smoke, swinging chains, fire beetles | Anvils, bellows, crucibles; lava vents, steam jets |
| Frozen archive | Snow, breath mist, glinting ice, drifting paper, moths, icicles | Bookshelves, frozen statues; slippery ice, falling icicles |
| Sunken garden | Ripples, fireflies, reeds, fish shadows, petals, frogs | Fountains, lily pads, vines; poison spores, deep water |

Rules for decoration:

- It runs on each client only, placed from the dungeon seed so that everybody sees the same room. It never touches the simulation or the network.
- Hazards are gameplay: they belong in the simulation, only their picture is decoration.
- Each effect is small (a changing light value, one scrolling fog texture, plants of a few frames, critters without collision). Cap particles and visible lights, and lower the detail when frames get slow.

## Walls, doors and the light radius

Which piece stands on a cell follows from the walls around it (`apps/game/src/wallShape.ts`, `wallFrame` in `decor.ts`):

- Straight walls are cut from a run of masonry eight cells long, one run for each direction, so stones lie across the edges of cells. Each cell of a run has two looks with the same joints, the second more ruined; which one a stretch of wall gets is drawn from the floor's seed.
- Corners, junctions and ends are dressed stones laid crosswise, with a cap. The cell beside a door ends in a post. A single cell is a pillar.
- Every wall cell puts a round soft shadow on the floor; together they make an even band. Figures and standing things use the same shadow.
- A door leaf is rendered every 15 degrees from its hinge.

The floor is a patch of five by five tiles whose flagstones lie across the edges of tiles. Slow changes of brightness, stains, moss and litter hide that it repeats.

A wall or door turns see-through only if its sprite covers the own hero's figure (`seeThrough.ts`); what hangs on it fades with it.

The room is almost dark (ambient) beyond the own hero's light. Braziers in corners and torches on walls make their own pools and are not placed by doors. With lighting off (L, or a slow machine) there is no light radius.

## Decoration of the crypt

`apps/game/src/decor.ts` places everything from the walls and the floor's seed, so all players see the same: torches, banners (a gold armchair on red, the dungeon's own sign), chains and cobwebs on walls; broken urns, stumps of columns and candles against walls, closer than a hero can get, so nobody walks through them; stains, moss, rubble, bones and drains flat on the floor. None of it stops anybody.

To change a sprite, edit its builder in `tools/blender/stonework.py`, render only that one with `ONLY='barrel.*|stump'` before the Blender command, and pack again. The rendered sprites in `tools/blender/out/` are not in git, so the first run on a computer must render everything (a few minutes).

## Breakables, finds and traps

These frames are placed by the simulation, not by `decor.ts`. Barrels and crates never appear as decoration, so whatever looks breakable is. Their wood is lighter and their fittings are brass.

| Frame | Shows | Size on the floor |
| --- | --- | --- |
| `barrel`, `crate` | Intact, to be broken | about 26 world units wide |
| `barrelBroken`, `crateBroken` | Splinters; flat, drawn under figures | about 28 |
| `dropPotion`, `dropGold`, `dropItem` | Red flask, heap of coins, blue bundle with a gold ribbon | 9 to 15 |
| `trapSpikesArmed` | A plate flush with the floor, with nine holes; drawn only for the class that sees traps | 40 by 40 |
| `trapSpikesUp` | The same plate with the spikes out | 40 by 40 |

Draw finds without lighting: the atlas holds plain colours, which the room's darkness would swallow.
