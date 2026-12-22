# Art direction study (2026-12-22)

The owner chose look **D**: a lit toy diorama, rendered from Blender into isometric sprites, lit by torches in the game, with decoration that moves (decision D6).

| File | Shows |
| --- | --- |
| `mock_D_prerendered_lit_1920.png` | The chosen look |
| `mock_biome_life.gif` | The crypt biome with flicker, embers, fog, plants and critters |
| `mock_comparison.png` | A to D: pixel art and pre-rendered looks compared |
| `mock_comparison_nonpixel.png` | D to G: toy, clay, toon and flat looks compared |

The mock scenes are composed outside the game, and their torch light is simulated; Phaser's lighting has not been tested yet. The scripts that made them are in `tools/blender/study/`. They are experiments, not the asset pipeline (task M1-16).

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
