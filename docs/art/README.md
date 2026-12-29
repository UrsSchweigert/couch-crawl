# Art direction study (2026-12-22)

The owner chose look **D**: a lit toy diorama, rendered from Blender into isometric sprites, lit by torches in the game, with decoration that moves (decision D6).

| File | Shows |
| --- | --- |
| `mock_D_prerendered_lit_1920.png` | The chosen look |
| `mock_biome_life.gif` | The crypt biome with flicker, embers, fog, plants and critters |
| `mock_comparison.png` | A to D: pixel art and pre-rendered looks compared |
| `mock_comparison_nonpixel.png` | D to G: toy, clay, toon and flat looks compared |

The mock scenes are composed outside the game, and their torch light is simulated. The same look was then tried in the game (below). The scripts that made them are in `tools/blender/study/`. They are experiments; the asset pipeline is described below (`study/gen.py` also gives the pipeline its camera and builders).

## Painted key art

[`keyart/`](keyart/README.md): the three classes as paintings made with AI models, for the website and advertising, not for the game.

## Backgrounds of the lead's phone app

`tools/blender/rooms.py` (`room_crypt`, `room_moss`, `room_ice`, `room_hall` in the manifest, kind `scene`, not packed for the game): one large room of each place, 1290 by 2796 pixels, seen at the game's angle but closer, with nobody in it. The corner of the room and most of its few props are in the upper third; the floor below is quiet, for the controls lie over it, and dark enough for light text. `PERCENT=33 SAMPLES=24` makes a draft.

`python3 tools/art/lead_app.py` (needs Pillow) makes what the pages use (`apps/admin/src/session/art`): the rooms at 1080 pixels width, 61 to 164 KB each, of which a page loads the one it shows; and each class standing and lying, cut out of the game's atlas with the first weapon, 2 to 7 KB, with the cloth as a layer of its own that the page tints in the player's colour. Run it again when the heroes or the rooms change.

## Lighting in the game (M1-10a)

- One atlas and one matching normal atlas for the room and the figures (see "The pipeline"), stored as WebP. With lighting on, Phaser draws one texture per call, so everything lit must share an atlas.
- The client patches four lines of Phaser's light shader (`LIGHT_PATCHES` in `apps/game/src/scenery.ts`): the vertical distance counts twice, which gives elliptical pools on the floor; light reaches a little round edges; the rim of a pool is redder than its middle; strong light bends towards a limit instead of washing out. Check them when Phaser is updated; the console warns if a line is gone.
- Canvas 1280 by 720, linear filtering, tiles 160 pixels wide.
- When the mean frame time of 120 frames is over 22 ms the game gives up one thing at a time, and looks again: first the light is worked out for every fourth pixel each way (`smallLight.ts`, hardly to be seen), then the picture gets less sharp, then the light goes off. The L key or `?lights=off` switches the light by hand, and by hand it is always the full one. `?stress` fills the room with 10 heroes and 100 enemies; `?perf` shows the times of the last frames, `?measure` measures frame times by itself, `&figures` shows them in a session (`docs/specs/limits.md`, "Frame rate").
- Known limits of the spike: a browser that caps itself at 30 frames a second (energy saver) also switches lighting off. Without WebGL the unlit room is not toned down.
- Enemy sprites are not mirrored: a flipped sprite is lit from the wrong side, so M1-16 renders the directions.
- Figures have a minimum brightness, so heroes are found beyond the own hero's light: a second tint (`setTint2`, unused by the normal tint mode) carries the floor value into the patched light shader (`HERO_GLOW`, `FIEND_GLOW` in `apps/game/src/art.ts`). The room has none.

## The pipeline (M1-16)

`tools/art/manifest.json` lists what is rendered, in the order it is needed; `tools/art/style.json` is the style lock. All of it is Blender by script, with no paid service and no third-party model or motion.

```
blender -b --factory-startup -P tools/blender/render.py -- 160   # out/<id>/, not in git
python3 tools/blender/pack.py                                    # apps/game/public/assets/atlas/
```

`render.py` skips an entry whose description and scripts have not changed; `ONLY='mudling_attack_.*'` renders some frames again, `ID=warrior` one entry, `FORCE=1` everything. Run one Blender at a time. A hero is rendered as layers (`layers` in the manifest): the figure without a weapon, three weapons (`w0` to `w2`) and two sets of added armour (`a1`, `a2`), each with the figure cut out of it; a small `.json` beside each frame says which armour hides which weapon. `pack.py` gives each layer a page of its own (`warrior_w1`), and `apps/game/src/heroGear.ts` draws them over the figure. `DIRS=0,1` renders only these directions, so the render server splits such a figure between processes. `stage.py` holds camera, lights and materials for all, `crypt.py` the room's pictures (builders in `stonework.py`), `parts.py` the building blocks of figures, `fiends.py` and the scripts of the places the fiends and their motion, `sculpt.py` the toolkit of the heroes, `warrior.py` and `heroes.py` (Cleric, Ranger) the heroes. `pack.py` needs Pillow and numpy, prints the size of each page and fails over 4096 pixels. Each hero, fiend and boss has a page of its own (`pack.py mudling hog` packs only those); one too large for a page goes on in a second (`hog2`). `atlas` (what every floor uses) and `living` (small plants and critters) are always loaded. `surface`, `crypt`, `moss`, `ice` and `final` hold the stone and props of one place. The game keeps the pages of the floor the party is on, the one before and the next one, loads the neighbours' one by one in the background and frees the rest (`loadFloor` in `apps/game/src/art.ts`, lists in `pages.ts`, decoding beside the game in `pageLoader.ts`). Below floor 0 it frees the heroes nobody plays. A fiend whose page is still on its way is a shadow with its warnings. Each has a normal atlas of half its size. A sprite is drawn from the texture of its page. `tools/art/test/atlas.test.ts` checks the pages against the manifest and the limits of `docs/specs/limits.md`.

- **Fiends** are separate solid parts on joints, moved by formulas; heroes are sculpted (below). Frames are named `<id>_<clip>_<direction>_<index>`; `apps/game/src/anim.ts` picks them from the snapshot (state, action, movement), so nothing in the simulation or protocol changed.
- **Sculpted heroes** (`sculpt.py`; the owner wanted far more detail than the toy look). Bodies, clothes and armour are distance fields in numpy, turned into dense meshes with the OpenVDB that comes with Blender: a plate is the body, a little inflated and cut by planes. One skeleton with soft joints bends them; the feet are placed by a table of a stride and the legs follow; cloaks, robe, sleeves and sashes are hung by a small cloth simulation that runs through each clip. Heroes have their own light (`studio`), taken down again afterwards. `size` and `bright` in `Build` match their height and brightness to each other. A hero takes about 20 minutes.
- **Sharp pictures.** Everything is rendered on a canvas of 640 instead of 320 pixels (`sharp` in the manifest), ground point at the same share of it. `fit()` in `apps/game/src/art.ts` scales an image by the canvas of its frame, so call it after a `setTexture` that may change to another canvas. Shadows and flames, which `pack.py` draws, stay at 320.
- **Player colour.** A hero's cloth is rendered a second time by itself in pale grey (`..._c`) and drawn over the figure, tinted. Warrior: comb, shoulder cloth, surcoat, shield, cloak. Cleric: mantle, stole, hem of the robe. Ranger: hood, shoulder cape, sash.
- **Heroes** share clips, frame counts, scale and ground point, and differ by silhouette. Warrior: broad, plate over mail, helm with a horsehair comb, round shield and sword. Cleric: slender, a floor-long pleated ivory robe, long dark hair under a gold circlet, a staff taller than the head with a crystal in a ring of rays; `swing` is a thrust of the staff with a burst at its tip. Ranger: lean, legs free, pointed hood, long pale bow, quiver over the right shoulder; `swing` draws and releases (the arrow leaves on frame 2, the flying arrow is the game's to draw).
- **Fiends** wear hues the crypt does not have, with a pale rim and glowing eyes: a teal Mudling (small and wide), a violet Puffcap (tall under a crooked bell cap), an indigo Boulderback with cyan crystals and a bone brow (big and low).
- **Fiends are mean, never cute** (a player's word on the Icehouse's first bird, a round penguin; owner, 2026-12-27). Each has narrow eyes that slant under a scowl (`eye`, `scowl` in `fiends.py`), uneven fangs (`fangs`), claws (`claws`) and hides with deep shade in the hollows (`GRIM`, `GNARLED`, `WARTY`). No round eyes, button noses, ball-shaped hands or empty smiles. No blood or gore either: the players are at work. The Rime Spitter is a hunched frost vulture now, with a hooked beak, a pale ruff and torn wings that spread before it spits. The website's scenes (`site.py`) use the crypt's three; its pictures and film show the new fiends since 2026-12-28. Google's store banner and the guides show them too. The scales in the manifest are chosen so that the pages stay inside the graphics memory of floors 7 and 9 (`tools/art/test/atlas.test.ts`): a frame one or two pixels larger can cost a page a whole row, about 2 MiB, so pack and test after any change of shape.
- **Timing.** A Swing hits when it is pressed, so its picture pulls back for 35 ms only, strikes in four frames, holds the follow-through and recovers: 370 ms in all, less than the 500 ms between blows; walking on cuts the recovery. The flat of the blade is turned towards the camera in every direction, and the arc effect runs with the blade, from the hero's right to the left. A windup raises early and holds; the strike frames play at the start of the recovery, on the hit.

## Places and bosses (the run, docs/specs/run.md)

`redress.py` repaints the crypt's fiends and renders figures; `clapper.py`, `mossworks.py`, `icehouse.py` and `final.py` build on it. `landmarks.py` makes the large pieces a place is known by (`cellar`, `garden`, `fair`, `lamps` in the manifest); each says on how many cells it stands. The bosses' cloth, chains, fur and small metalwork come from `regalia.py`: cloth is one sheet that moves by shape keys, which `sway` sets in a pose; chains swing with a joint, or are laid link by link between two places (`lay`). Floors and walls of a place are the crypt's frames, recoloured by script (`stone.py`, "The stone of a place"):

| Place | Page | Floor | Walls | Props | Light | Trap | Fiends (moves like) | Boss |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Crypt | `crypt` | sandy slabs without moss | sandy blocks | as built | braziers | spikes | as built | `clapper` |
| Mossworks | `moss` | earth and grass over slabs | brick under hanging moss | `fern`, `planter`, `mushroom` | `lampMoss` | `trapBogArmed`, `trapBogUp` | `bramblet` (mudling), `bogbelly` (puffcap), `stumphorn` (boulderback) | `morel` |
| Icehouse | `ice` | mid-grey snow, bare ice | snow caps, icicles | `iceBlock`, `frozenCrate`, `iciclePillar` | `lanternIce` | `trapFrostArmed`, `trapFrostUp` | `frostling` (mudling), `rimespitter` (puffcap), `snowroller` (boulderback) | `hog` |
| Last arena | `final` | violet slabs, gold in some joints | violet blocks | `finalPlateUnlit`, `finalPlateLit`, `finalBrazierUnlit`, `finalBrazierLit` | the braziers | | | `finalboss` |

- A fiend of a place has the clips and frame counts of the one it moves like.
- `clapper`: walk 6, attack 6, die 4. `morel`, `hog`: walk 6, attack 6, charge 4, die 4. `finalboss`: idle 4, walk 6, attack 6, shielded 4, down 4. A boss's attack is frames 0 to 2 for the warning, 3 on the hit, 4 and 5 after it.
- `slowPatch` (on `moss`) is a flat patch of radius 40 world units; scale it for other radii.
- Figures render with `use_persistent_data` off (`redress.py`): with it on, parts came out black now and then.

## Four places at a glance

Told apart by brightness first, then colour, then shape (owner, 2026-12-24, #93). All of it is in `apps/game/src/places.ts` (`light`, `echo`, `life`).

| | Crypt: the cellar | Mossworks: the garden | Icehouse: the winter fair | Last Hall: the stolen lamps |
| --- | --- | --- | --- | --- |
| At a glance | dark, amber, cluttered | dim green dusk, overgrown | bright, pale, open | black and violet, small lamps |
| Dark beyond the lamp (`ambient`) | `0x1c1310` | `0x4a7470` | `0x465674` | `0x140c22` |
| The own hero's light: colour, reach, strength | `0xffcc98`, 430, 1.85 | `0xe8f0d0`, 520, 2.2 | `0xf4f4ff`, 560, 1.1 | `0xe8d0ff`, 465, 1.6 |
| In the air | dust at the fires | fireflies, rising spores | steady snow, breath of heroes | candles only |
| Echo | 2.6 s | 0.5 s, hardly any | 1.4 s, bright | 3.2 s |
| Always heard, quietly (`bed-...`) | a draught, creaks | water, crickets, frogs | wind | the hum of lamps |
| In place of some lone pillars | `statue`, one in a chamber | `gardenTree`, one in a chamber | `iceStack`, two in a chamber | |
| By and on the walls | furniture under sheets (`sheet0`, `sheet1`) | | `drift`, `flags` | `wallLamps` in a row |
| On the floor | `rug` | `pool` | | nothing |
| Rooms (`FURNISHINGS` in `packages/sim/src/floor.ts`) | a quarter of the chambers smaller (11 cells instead of 15), nooks | low planted beds instead of inner walls | up to ten pairs of chambers joined into halls, rows of pillars | one large hall |
| Large things that block (`landmarks` of a room) | `cask` | `bedx`, `bedy`, `tableShrooms` | `stall` | |

- Candles and the lamps on the walls of the Last Hall glow (a halo, and a minimum brightness of their own) without being a light: lights cost frame time.
- Kept readable: no scenery in warning red, no glow in healing green, no landmark that looks breakable. In the Icehouse and the Mossworks the warnings have a dark edge and a stronger fill (`warningEdge`), since red alone looks pink on snow and brown on grass. The minimum brightness of heroes and fiends is the same everywhere.
- With lighting off only the stone and the landmarks are left of this.
- Landmarks (`landmarks.py`) are rendered at `sharp` 1.5 instead of 2, to spare graphics memory. A tall one in front of the own hero turns see-through like a wall (`landmarks.ts` says how large each looks).

### The stone of a place

`tools/blender/stone.py` recolours the crypt's 75 rendered floors, walls and pillar when `pack.py` packs them; it needs no Blender and always gives the same pictures. What covers a floor (grass, snow, wear) comes from noise that repeats with the patch of five by five tiles, so tiles join without a seam. What lies on walls covers all that faces up in the normal map and runs down from there. All four floors keep the same slabs, and all of it is multiplied with `STONE_TINT` in the game.

The page of a place also has copies of what stands between its walls on every floor: doors, torches, chains, barrels, crates and the like (`SHARED` in `pack.py`). The game takes a picture from the place's page first (`pageOf` in `art.ts`). Walls and doors on two pages took 120 to 150 draw calls a frame; with the copies it is 26 to 30 in the Crypt (25 before there were pages for places), 26 to 28 in the Mossworks (57 to 69 before), 30 in the Icehouse (63 to 71 before) and 16 in the Last Hall, landmarks included.
- `?seed=11` on the dev server gives the same floors every time, to compare pictures.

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
- Built so far (`living.ts`, below): the Crypt, the Mossworks and the Icehouse, lightly the yard. The table is the wish list for further places.
- Each effect is small (a changing light value, one scrolling fog texture, plants of a few frames, critters without collision). Cap particles and visible lights, and lower the detail when frames get slow.

## Walls, doors and the light radius

Which piece stands on a cell follows from the walls around it (`apps/game/src/wallShape.ts`, `wallFrame` in `decor.ts`):

- Straight walls are cut from a run of masonry eight cells long, one run for each direction, so stones lie across the edges of cells. Each cell of a run has two looks with the same joints, the second more ruined; which one a stretch of wall gets is drawn from the floor's seed.
- Corners, junctions and ends are dressed stones laid crosswise, with a cap. The cell beside a door ends in a post. A single cell is a pillar.
- Every wall cell puts a round soft shadow on the floor; together they make an even band. Standing things use the same shadow. Figures cast their own picture as a shadow (apps/game/src/shadows.ts) and keep a small round one at the feet.
- A door leaf is rendered every 15 degrees from its hinge.

The floor is a patch of five by five tiles whose flagstones lie across the edges of tiles. Slow changes of brightness, stains, moss and litter hide that it repeats.

A wall or door turns see-through only if its sprite covers the own hero's figure (`seeThrough.ts`); what hangs on it fades with it.

How dark the room is beyond the own hero's light (ambient), and how far that light reaches, belongs to the place ("Four places at a glance"). Braziers in corners and torches on walls make their own pools and are not placed by doors. With lighting off (L, or a slow machine) there is no light radius.

## Floor 0 and the stairs

Floor 0 is a walled yard above ground in warm afternoon light (`surface.py`, `apps/game/src/surface.ts`): meadow, an old paved way to the stairs, walls come down to all heights, and trees, bushes and rocks around it. There is no light radius: a bright sky colour and one sun at the top left of the view (`SKY`, `SUN` in `scenery.ts`), and shadows (`cast`) fall away from it. Trees stay well away from the walls on the viewer's side, or they would hide the yard.

The stairs (`stairs.py`, `apps/game/src/stairs.ts`) stop nobody; figures are drawn higher or lower on them. The way down is a long opening, under an iron grate and dim while packs guard it, open with a green light and rising motes after. The way up climbs to an archway full of daylight. A ring marks where to stand, in as many parts as heroes are needed, one lit for each who is there; a sign close by says the same. On the minimap an arrow head points down (green) or up (gold).

## Decoration of the crypt

`apps/game/src/decor.ts` places everything from the walls and the floor's seed, so all players see the same: torches, banners (a gold armchair on red, the dungeon's own sign), chains and cobwebs on walls; broken urns, stumps of columns and candles against walls, closer than a hero can get, so nobody walks through them; stains, moss, rubble, bones and drains flat on the floor. None of it stops anybody.

### What lives there

`apps/game/src/living.ts` places it from the floor's seed, for the whole party alike; `critters.ts` moves the animals, on each client by itself; `livingView.ts` draws. Flames, their embers, cobwebs, moss, ferns and giant mushrooms were there before and are not part of it.

| Place | Small plants | Critters | In the air | Fog |
| --- | --- | --- | --- | --- |
| Crypt | roots out of the walls, weeds, brown toadstools | rats, beetles | moths and dust at the fires | grey violet |
| Mossworks | the same and clover, twice as many | frogs, beetles | fireflies, spores | pale green |
| Icehouse | frost over the floor, frozen straw | white mice | moths at the lanterns, snow, breath | pale blue |
| Yard (floor 0) | the meadow has its own | a few sparrows that fly off | butterflies at the flowers | none |
| Last hall | nothing: it must not distract from the puzzles | | | |

- Critters sit beside fires and lamps, run to a crack in the wall (sparrows fly off) when a hero is within about 55 to 85 units, and return after 14 quiet seconds. Rats and mice are heard (`scurry`).
- No plant or home is by a find, trap, door or stairs, no fog over traps and stairs, and critters and fog keep out of the arenas of bosses. All of that lies under every figure, find, mark and warning (`LIVING_DEPTH` in `scenery.ts`). Only moths, fireflies, butterflies and snow, a few pixels each, fly over the room; the insects keep to places without finds.
- Plants and critters are rendered (`tools/blender/living.py`, page `living`, always loaded, 2 MiB): critters in eight directions, the rat pale so that the game can tint it brown or leave it as a mouse. `pack.py` bends the normals of leaves upwards, or they would be black when lit from behind. Moths, motes and fog are painted in `livingTexture.ts`.
- Measured on an M1 Pro: 4 to 13 draw calls and 0.05 ms a frame. With lighting off there is no fog, snow, spore, dust, breath, moth or firefly.

### Holiday surprises

One festive scene a floor around a holiday, each on a small page of its own (`fest-<id>`), built in `tools/blender/holidays.py`: what there is, where and when is in `docs/specs/holidays.md`.

Cage, winch, keys and arch of the quests are on the page `quests`, built in `tools/blender/quests.py`; the six marks on keys and locks are drawn in code (`apps/game/src/questMarks.ts`). The cage and the beggar in it are in `tools/blender/cage.py` (#117): rusted iron on the crypt's stones, and a figure sculpted with the heroes' body. The Sealed Doors with their lock pillars and key, and the winch, are in `gates.py` (#118), of the same stone, iron and brass; thin iron before the dark is paler there (`PALE_IRON`), or it is lost at the game's size. All are in the heroes' light (`studio`) and brighter than life (`BRIGHT_AS`), because the game shows them in the dark.

The things of the King's Staff are on `staff1` to `staff9`, a page for each floor, at `sharp` 1.5: each still to be done and `...Done`, and what joins the two things of a pair (`staffCord`, `staffYarn`, `staffTwine`, `staffHawser`, `staffRunner`, `staffTrack`, `staffRibbon`), pieces of 40 units that the game lays end to end. `tools/blender/staff.py` has the pages, the shared parts and the Crypt; `staff_moss.py`, `staff_ice.py` and `staff_king.py` the rest; `theme` gives them the wood, metal and cloth of their place. What they show: `docs/specs/story.md`, "As built".

The five shrines are on the page `shrines`, built in `tools/blender/shrines.py` at `sharp` 1.5 like the landmarks: waiting, their light alone (`...Glow`, added on top and pulsed by the game) and spent (`...Spent`). The auras are painted in code (`apps/game/src/shrineTexture.ts`); looks and limits are in `docs/specs/shrines.md`.

The Supper bell is on the page `bell`, built in `tools/blender/bell.py` at `sharp` 1.5: five pictures of its swing, one standing, and a piece of chain. The game turns each picture a little about the eye of the yoke, so that five are enough. Loaded on floor 3 only.

The small things of every floor are on the page `smalls`, built in `tools/blender/smalls.py` at `sharp` 2 about their ground point: burrs in three pictures, the dead lamp and the hook it hangs from on a hero, and the net, flat on the floor with its rim 1.2 units out (`NET_RADIUS`): the game makes it as wide as it holds. The arrow flies to the right with its tip at the ground point and is turned and shortened to its flight; its feathers are a white overlay (`OVERLAYS` in pack.py) in the colour of the bow. The embers of the hall are two lumps of coal split by fire, with drawn flames behind them. What fiends spit has four pictures each, tumbling: a spined spore (crypt), peat with slime (moss), a clot of ice (`spatFrame`). Dropped gear is a small chest of old planks and black iron in the light of the floor, bare, with moss or with snow by the place (`chestFrame`). It has no colour that tells anything: gold pips under it do (`lootView.ts`). It has the shadows of a barrel (`Scenery.stand`); a coal on the floor shines, so it has only the soft one. They are drawn 18 to 40 pixels large, so they are modelled for that size: few thick parts, light against dark. `apps/game/src/smalls.ts` shows them, from one page and in the draw call of the figures; until the page is there they are drawn in code. The page stays for the session.

What the bosses throw is on `throws-clapper`, `throws-morel`, `throws-hog` and `throws-king`, built in `tools/blender/throws.py` at `sharp` 1.5 from the parts of the bosses themselves; each is loaded on its boss's floor only. Little bells and husks tumble in 12 and 8 pictures; the ice turns point first to where it goes; the King's hammer has five pictures, 20 degrees apart, about the end of its handle, and the game turns what lies between. All are smaller than the red circle they belong to, which alone says where and when it hits (`apps/game/src/throwMotion.ts`).

The things of a floor's secret are on `secrets-crypt`, `secrets-moss` and `secrets-ice`, one model each in the colours and growth of the place, built in `tools/blender/hideaways.py` at `sharp` 1.5. The slime is a skin dropped onto the stones by ray casting (`slime`), so it follows them and breaks at joints; `...Glow` is its light alone, `...Shape` a lamp or chest in side and rim light, both added by the game. Of a lit lamp and one in witchfire `pack.py` keeps only the glass, which the game lays over the cold one. The witchfire is painted in code (`apps/game/src/witchTexture.ts`); see `docs/specs/secrets.md`.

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
