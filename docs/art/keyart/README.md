# Painted key art of the three classes (2026-12-29)

Made with AI image models from our own figures. The owner saw them and said: "i like them use them - also on the webpage". They are pictures for the website and for advertising, **not** sprites and not what the game looks like: wherever they are shown, the page says that they are paintings.

| File | Size | Shows |
| --- | --- | --- |
| `warrior.webp`, `cleric.webp`, `ranger.webp` | 2720 x 4080 | One class each, in action |
| `group.webp` | 4096 x 2736 | All three together |
| `costume-*.webp` | 1374 x 2048 | The same three standing: the costume sheets that the action pictures were made from |
| `prompts/` | | The prompts, word for word |

WebP at quality 95 (costume sheets 88), made from the PNG files, which are not kept.

## How they were made

1. The game's own Blender figures, rendered large, went as the reference into `fal-ai/nano-banana-pro/edit`, which painted the standing heroes (`prompts/costume-*`; `-fix` are second passes that corrected details).
2. These went as costume sheets into `fal-ai/bytedance/seedream/v4.5/edit`, with pose, camera and light described in words (`warrior-action`, `cleric-action2`, `ranger-action`, `group-action`; `cleric-hand` repainted one hand).
3. Retouched by script, without a model:
   - Warrior: mirrored, so that the sword is in the right hand and the shield on the left arm, as in the game. His light therefore comes from the right.
   - Ranger: a second set of feathers at the arrow's point removed.
   - Cleric: the repainted hand blended in, cracks like those of plaster removed from the robe.
   - All four: scribbles that looked like a signature removed from the floor.

No game, studio or artist is named in any prompt. 16 calls, about 2.83 USD (`ops/SPEND.md`).

**Open:** the terms of both models for commercial use have not been checked. That is for the owner (`ops/HUMAN_TODO.md`).

## The website's copies

`apps/site/img/key-*`, scaled down with Pillow (Lanczos, WebP, method 6); the number in the name is the width. Group: 1200 at quality 76 and 2000 at 72. Each hero: 480 at 78 and 800 at 76. Where they stand and why: `apps/site/README.md`, "Paintings".
