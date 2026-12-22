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

- One atlas and one matching normal atlas (`tools/blender/spike_tiles.py`, then `pack_spike.py`). With lighting on, Phaser draws one texture per call, so everything lit must share an atlas.
- Phaser's lights are round on screen. The client patches the light shader so that the vertical distance counts twice, which gives elliptical pools on the floor (`apps/game/src/scenery.ts`). Check this patch when Phaser is updated.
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

Walls are sixteen autotiled pieces (post plus arms) and a pillar; which one stands on a cell is in `apps/game/src/wallShape.ts`. A door leaf is rendered at 0, 30, 60 and 90 degrees from its hinge. The room is almost dark (ambient) beyond the own hero's light; braziers make their own pools and are not placed by doors. With lighting off (L, or a slow machine) there is no light radius.
