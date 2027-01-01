# Painted key art of the classes and the Lantern King (2026-12-29, 2027-01-01)

Made with AI image models from our own figures. The owner saw them and said: "i like them use them - also on the webpage". They are pictures for the website and for advertising, **not** sprites and not what the game looks like: wherever they are shown, the page says that they are paintings.

| File | Size | Shows |
| --- | --- | --- |
| `warrior.webp`, `cleric.webp`, `ranger.webp` | 2720 x 4080 | One class each, in action |
| `battlemage.webp`, `rogue.webp` | 2720 x 4080, 1696 x 2528 | The two new classes (#168), in action |
| `group.webp` | 4096 x 2736 | Warrior, Cleric and Ranger together |
| `king.webp` | 6144 x 3072 | The three against the Lantern King |
| `costume-*.webp` | 1374 x 2048 | All five standing: the costume sheets that the action pictures were made from |
| `layout-king.webp` | 2048 x 1143 | The sketch that the King's picture was made from: a collage of our own pictures |
| `prompts/` | | The prompts, word for word |

WebP at quality 95 (costume sheets and sketch 88), made from the PNG files, which are not kept.

## How they were made

1. The game's own Blender figures, rendered large, went as the reference into `fal-ai/nano-banana-pro/edit`, which painted the standing heroes (`prompts/costume-*`; `-fix` are second passes that corrected details).
2. These went as costume sheets into `fal-ai/bytedance/seedream/v4.5/edit`, with pose, camera and light described in words (`warrior-action`, `cleric-action2`, `ranger-action`, `group-action`; `cleric-hand` repainted one hand).
3. Retouched by script, without a model:
   - Warrior: mirrored, so that the sword is in the right hand and the shield on the left arm, as in the game. His light therefore comes from the right.
   - Ranger: a second set of feathers at the arrow's point removed.
   - Cleric: the repainted hand blended in, cracks like those of plaster removed from the robe.
   - All four: scribbles that looked like a signature removed from the floor.

The King's picture, the same day, after the owner asked "could you also to try to imagine the picture with the king using the same characters?":

1. `fal-ai/nano-banana-pro/edit` with a still of our own film for the King and `group.webp` for the heroes (`king-action2`), then again from the layout sketch (`king-final`).
2. Two details by the same model: the hall goes on to the left (`king-extend2`), the plate with the seven-armed star on the floor (`king-star2`).
3. By script: the sketch, putting both details into the picture, the upper half of the bowstring drawn to the Ranger's fingers.

The King follows our model: a hovering colossus of stone without legs, hood, crown of stolen flames, horns with lanterns, the eye in his chest, a night-blue cloak.

No game, studio or artist is named in any prompt. 24 calls, about 4.15 USD (`ops/SPEND.md`).

## The Battlemage and the Rogue (2027-01-01)

The same way, for the app's start screen (owner: "Yes, paint them"): our own large pictures `site-battlemage` and `site-rogue` with the Ranger's costume sheet for the style into `fal-ai/nano-banana-pro/edit` (`prompts/costume-battlemage`, `costume-rogue`), these into `fal-ai/bytedance/seedream/v4.5/edit` (`battlemage-action`, `rogue-action`). In the Rogue's a second person stood at the edge; one more edit took them out and gave her scarf its long end (`rogue-alone`), which is why she is smaller in pixels. No retouching. 5 calls, about 0.53 USD. The owner has not seen them yet. On the website since 2027-01-01, each in the window of its class (`key-battlemage-*`, `key-rogue-*`); the app takes the 800 ones from there.

**Open:** the terms of both models for commercial use have not been checked. That is for the owner (`ops/HUMAN_TODO.md`).

## In the app for gamers

The title shows `key-king-2000.webp`, the cards of a new run `key-<class>-800`, all five: the website's copies, 384 KB together, cropped by `apps/solo/src/solo.css` (`docs/specs/solo-app.md`, "Start").

## The website's copies

`apps/site/img/key-*`, scaled down with Pillow (Lanczos, WebP, method 6); the number in the name is the width. Group: 720 at quality 78 and 1200 at 76. Each hero: 480 at 78 and 800 at 76. King: 1400 and 2000 at 76. Where they stand and why: `apps/site/README.md`, "Paintings".
