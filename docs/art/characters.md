# Animated heroes and fiends: research (2026-12-22)

**Built (M1-16):** the Warrior and the three M1 fiends, with all motion written in code and no CC0 files; see "The pipeline" in `README.md`. The research below is as it was before that.

**Recommendation:** build heroes and fiends in Blender by script from separate solid parts, in the dungeon's own material recipe. Move two-legged figures with CC0 motion files and odd-shaped fiends with motion written in code. Render to sprites as today. This costs nothing in fees, keeps decision D6, and a trial of it already looked at home in the game.

The PixelLab route the owner asked about is possible, but only its still images help. Its animation cannot be moved onto a Blender model in any useful way (see "PixelLab first, then Blender").

Prices and terms were read on 2026-12-22 from the pages linked. No paid call was made.

## What was tried

A free experiment outside the repository, on the owner's M1 Pro:

- **An armoured warrior**, own design: pot helm with a comb, layered shoulder plates, fur collar, cloak, round shield. About 100 lines of Python place solid parts on the bones of a CC0 skeleton, which brings 70-odd motions. Run, sword swing and idle in 8 directions.
- **A Mudling**, own design: a mud clod with slates on its back, heavy fists and ember eyes. No skeleton file; waddle and slam are formulas.
- **Both in a scratch copy of the game** under `?stress`, with the real lighting: 10 heroes and 100 enemies.

| Finding | Measured |
| --- | --- |
| Look | Surface detail matches the walls and barrels; far above the placeholders |
| Picture size, trimmed | Warrior 12,700 pixels a frame, Mudling 7,500 |
| Render time, colour and normal map | About 1.1 s a frame on the graphics chip, on a very busy computer. The first frame of a session took minutes |
| Player colours | A second, white picture of the cloth only, tinted in the game. Six colours looked right from front and back |
| Characters in the same atlas as the room | 48 draw calls, no measurable extra work |
| Characters in a second atlas | 116 draw calls, 0.9 ms more CPU work (3.0 to 3.9 ms) |

Frame rate stayed at the 60 a second limit in all cases. A weak laptop was not tested.

What the trial got wrong, and the real version must fix:

- **Fiends blend into the room.** Slate backs and brown mud are the dungeon's own colours. Fiends need a hue the crypt does not have, and a lighter rim.
- **Heroes vanish in the dark** beyond the own hero's light. Figures need a minimum brightness, as `docs/art/README.md` already notes.
- **The cloak is stiff.** It needs a few bones or a formula for its swing.
- Player colour is weak from the front. Put more cloth there; the ring on the floor stays the main sign.

## The options

| Option | Look reachable | Work | Cost | Verdict |
| --- | --- | --- | --- | --- |
| **Scripted parts in Blender, CC0 or coded motion** | Same as the dungeon | A script for each figure, then rounds of looking and correcting | None | **Recommended** |
| CC0 characters as they are | Good motion; flat, toy-like colours, and other games use the same figures | Lowest | None | Motion only; bodies as a fallback for fiends |
| Image-to-3D service | Possibly richer shapes; painted textures that differ between figures | Clean-up of each mesh | About 0.25 to 1.52 USD a try | Keep for large bosses, if scripts fall short |
| PixelLab sprites as the final art | Pixel art, 256 pixels at most | Low | See below | Conflicts with D6 |
| Live 3D in the browser | Smooth turning, little texture memory | A second renderer beside Phaser; lighting and depth sorting rebuilt | None | Conflicts with D6; riskiest on weak laptops |
| Skeletal 2D (such as Spine) | Paper-doll look; a rig for each of the 8 directions | High | [Spine Professional 379 USD, list 449](https://esotericsoftware.com/spine-purchase) | No |

The live 3D and skeletal 2D rows are judgement, not measurement.

### Free motion and models

| Source | Licence | Use |
| --- | --- | --- |
| [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers), [Skeletons](https://kaylousberg.itch.io/kaykit-skeletons), [Character Animations](https://kaylousberg.itch.io/kaykit-character-animations) (161 motions) | CC0; licence files of the first two read in the download | Yes. The Adventurers rig was used in the trial |
| [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) (120+, part of it free) and [Ultimate Monsters](https://quaternius.com/packs/ultimatemonsters.html) (50 animated) | CC0 by their pages | Yes, as a second source |
| [Mixamo](https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775) | Free in games, but raw files may not be passed on | No: this repository is public |

CC0 files may be committed to a public repository and used in a paid product without credit. Keep each licence file next to them.

**For the owner to confirm:** D18 allows CC0 packs "for creatures and their animations". The plan uses only their motion for heroes, on our own bodies. If that is not meant, hero motion is written in code too, which is stiffer.

### Image-to-3D services

| Service on fal.ai | Price a try |
| --- | --- |
| [Meshy 7.1, 1 to 4 images](https://fal.ai/models/meshy/v7.1/multi-image-to-3d) | 0.80 USD, textured 1.20, skeleton +0.20, one animation +0.12 |
| [Tripo 2.5](https://fal.ai/models/tripo3d/tripo/v2.5/image-to-3d) | 0.20 USD, textured 0.30 to 0.40 |
| [Trellis 2](https://fal.ai/models/fal-ai/trellis-2) | 0.25 to 0.35 USD |
| [Hunyuan3D 2](https://fal.ai/models/fal-ai/hunyuan3d/v2) | 0.16 USD, textured 0.48 |

- All four are marked for commercial use on fal.ai. [fal's terms](https://fal.ai/terms) do not say who owns the output and do not promise that it is original.
- **Avoid Hunyuan3D:** the [licence of the open model](https://raw.githubusercontent.com/Tencent-Hunyuan/Hunyuan3D-2/main/LICENSE) excludes the European Union. Whether fal has other terms is unknown.
- Meshy's automatic skeleton is described for human shapes only, so most fiends would still need our own.
- Five classes and 30 fiends at three tries each, about 1.55 USD a try with the reference picture, come to about 160 USD. That is many months of the 20 EUR cap.

## PixelLab first, then Blender

**Short answer:** yes for the design, no for the animation. PixelLab can draw a hero from eight sides and animate it. The drawings can guide a Blender model. The movement has to be made again on a skeleton.

From PixelLab's [tool guide](https://api.pixellab.ai/mcp/docs), [API description](https://api.pixellab.ai/v2/openapi.json) and [price page](https://www.pixellab.ai/pixellab-api):

| Question | Answer |
| --- | --- |
| Characters | 8 directions, up to 256 pixels (128 in "pro" mode). Bodies other than people and five kinds of animal are possible, but get no skeleton |
| Camera | About 20 or 35 degrees, or eye level. Our camera is at 30, so sprites would not fit the room; as reference, eye level is best |
| Animation | From text (4 to 40 frames) or from a skeleton of 18 joints. Each direction is a separate job |
| Skeleton tool | Estimates 18 joints from one picture, as flat positions |
| Terms | [You own what you create and may sell it](https://www.pixellab.ai/termsofservice); it may not be used to train other models |

**As a reference for the model**

- *By script:* the agent looks at the front, side and back views and builds the parts to match. This works like any concept picture. It gives a design to aim at, not a shape to import.
- *Through image-to-3D:* Meshy takes up to four views, such as front, both sides and back. Two risks: the service wants views that agree exactly, and generated views need not agree on details such as buckles or the shield; and at 128 pixels there is little detail, so pixel steps may end up in the texture. Neither was tested.

**Why the animation does not transfer**

- The frames are flat pictures. Estimated joints give a place on the picture, not a reliable depth.
- Each direction is generated by itself, so the eight views of a run need not show the same pose at the same moment. They cannot be combined into one movement in space.
- A Blender skeleton makes this unnecessary: one motion gives every direction, exactly matching, and good CC0 motions are free.

**Cost, in US dollars or in "generations" of the subscription**

| For one hero or fiend | Generations | Pay per use |
| --- | --- | --- |
| Reference sheet, 8 directions, 128 pixels, standard "v3" | 3 | about 0.04 to 0.05 |
| The same in "pro" mode | 25 | up to 0.15 |
| 5 animations in 8 directions, from text, up to 8 frames | 40 | about 0.72 to 3.16 |
| 5 animations in 8 directions, from skeletons | about 120 | about 1.76 to 2.48 |
| Sheet turned into a textured 3D model with skeleton (Meshy) | | 1.40 more |

So a hero costs about 0.05 USD as a reference only, about 1.45 USD with a generated model, and up to about 3 USD more for animations we could not use. A fiend costs the same, without the skeleton (0.20 USD less).

### A paid trial, if the owner wants to settle it

| Step | Creates | Cost |
| --- | --- | --- |
| 1 | Warrior, 8 directions, 128 pixels, eye level (PixelLab v3) | 3 generations, about 0.05 USD |
| 2 | Mudling, 8 directions, 128 pixels, "custom" body (PixelLab Pro Flash) | 8 generations, about 0.05 to 0.08 USD |
| 3 | Warrior running, 8 directions, 8 frames (PixelLab, from text) | 8 generations, about 0.15 to 0.65 USD |
| 4 | Warrior as a textured model with skeleton, from four of the views (Meshy 7.1) | 1.40 USD |
| 5 | Mudling as a textured model (Meshy 7.1) | 1.20 USD |

Total **about 3 to 3.50 USD**, 7 USD with one repeat of everything, plus the PixelLab subscription if there is none. Both models would be rendered through our camera beside the scripted ones.

Pass: the generated model looks better at game size than the scripted one, sits in the room's style, and needs no mesh repair. Step 3 only shows whether the directions agree; leave it out to save money. `ops/SPEND.md` requires the owner's yes before this first paid batch.

Advice: do the free first step below first. The trial is worth its price only if the scripted bodies disappoint.

## Frames, memory and download

Eight directions, drawn at 10 to 15 frames a second. Sizes come from the trial; those for the two larger enemies are scaled from the Mudling.

| | Frames for each direction | All directions | Million pixels |
| --- | --- | --- | --- |
| Hero | 33: idle 4, run 8, swing 6, skill 6, dodge 4, down 5 | 264, plus cloth pictures | 5.4 |
| Enemy | 24: walk 8, wind-up and attack 8, recover 4, die 4 | 192 | 1.5 to 3.5, 1.9 assumed on average |

A pixel takes 4 bytes in graphics memory, and the normal map doubles that. About 9 percent of an atlas stays empty. Compressed textures take a quarter of the memory, but the download then grows.

| Loaded at once | Million pixels | Memory, plain | Memory, compressed textures | Download |
| --- | --- | --- | --- | --- |
| Today | 1.2 | 9 MB | | 0.5 MB |
| M1: Warrior, 3 enemies, crypt | 13 | about 115 MB | about 29 MB | 7 MB |
| 1.0, one biome: 5 classes, 10 enemies | 47 | about 415 MB | about 105 MB | 24 MB |
| All 5 classes and 30 enemies at once | 86 | about 755 MB | about 190 MB | 44 MB |

What follows from this:

- **M1 fits one atlas** of 4096 by 4096 with the room, so lighting still draws in one call.
- **For 1.0, load each biome's enemies only for its floors**, and give classes and biomes their own atlas. Phaser draws one lit texture at a time, so this adds draw calls; the trial suggests a cost of about 1 ms.
- **415 MB is too much for office laptops.** Before the third class, choose between normal maps at half size (about 260 MB) and compressed textures. [S3TC](https://web3dsurvey.com/webgl/extensions/WEBGL_compressed_texture_s3tc) works in 99.9 percent of browsers on Windows and 88 percent on macOS, so a plain fallback stays. Phaser's lighting with compressed normal maps is untested.
- Unique pictures for each of the three skills would add about 2 to 3 million pixels a class. Share one skill motion and let effects tell skills apart.
- Mirroring 5 directions into 8 would save over a third, but needs a shader change and swaps sword and shield. Use it for fiends at most.
- Rendering everything for 1.0 is about 7,100 frames, some three hours of computer time.

## Rules the animation must follow

- **Swing hits at once** (`docs/specs/warrior.md`). The picture must start at the strike, not at a wind-up, and end within about 250 ms.
- **Enemy wind-ups last 36 to 60 ticks.** Raise the pose early and hold it; the strike frame falls on the hit. Dying has 18 ticks.
- **Running covers 4.5 tiles a second.** Match the step rate to the speed, or feet slide.
- All needed states are already in the snapshot. Nothing changes in the simulation or the protocol.

## First step: one day

Goal: the Warrior and the Mudling, animated, in the real game.

1. Move the trial's builders into `tools/blender/`, with the CC0 motion file and its licence. Give the Mudling its own hue and both figures a lighter rim.
2. Render the Warrior's idle, run and swing and the Mudling's walk, attack and death in 8 directions: colour, normal map, and cloth for the Warrior. About 300 frames, well under half an hour of rendering.
3. Pack them into the existing atlas, and pick frames from state, direction and time in `art.ts` and `enemyView.ts`. Add the tinted cloth picture over each hero.
4. Give figures a minimum brightness.
5. Compare `?stress` before and after, and look at screenshots.

**Go on if** heroes and fiends can be told apart at a glance with 100 enemies on screen, all ten colours can be told apart, and work grows by less than 1 ms. **Otherwise** try the paid trial above for the bodies; motion, rendering and game code stay the same.

Next: Puffcap and Boulderback, then the Warrior's other motions, then the second class, reusing skeleton and motions.

## Not verified

- Frame time on a weak laptop with integrated graphics.
- PixelLab's subscription price and the account's balance: the price page did not load for the agent, and the account tools were not available to it.
- The quality of any PixelLab or image-to-3D result for our figures.
- The full current terms of Meshy, Tripo and Trellis, and whether output of these services is protected by copyright.
- That the look holds for thin, unarmoured or many-legged bodies. Solid parts suit armour, stone and bone; a robed Sorcerer is the hard case and should be tried before the class list is drawn.
