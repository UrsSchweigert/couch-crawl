# Art pipeline

Sprites are rendered from Blender by script (`tools/blender/`), listed in `manifest.json`, using the style lock in `style.json`; fal.ai is used for key art. The look and the commands are described in `docs/art/README.md`, "The pipeline". See the `generate-art` skill and `docs/06-asset-generation.md`. No human cleans up the results (decision D18); a cleanup script does.

- Keys come from the environment: `PIXELLAB_API_KEY`, `FAL_KEY` (GitHub Actions secrets). Never commit them.
- Outputs go to `apps/game/public/assets/` with one atlas JSON per sheet (`atlas`, one for each place, hero, fiend and boss).
- Every paid batch is recorded in `ops/SPEND.md`.

`waiting.json` lists, in the same shape, what may be rendered before the game can load it. `tools/blender/render.py` and `infra/aws/render.py` read both lists (`entries.py`); `pack.py` and the atlas tests only the manifest. An entry moves to the manifest together with the game's wiring and is never in both (`test/waiting.test.ts`). `python3 infra/aws/render.py <ids> --plan` prints what a render server would render, for nothing.

Manifest entry shape, in the order the milestones need them:

```json
{
  "id": "mudling",
  "kind": "enemy",
  "milestone": "M1",
  "script": "fiends.py",
  "prompt": "small and wide: a round clod of teal bog clay ...",
  "scale": 0.68,
  "samples": 32,
  "directions": 8,
  "animations": { "walk": 8, "attack": 8, "die": 4 },
  "status": "done"
}
```

`sharp` is how many times 320 pixels a side the canvas has; everything is at 2 but the landmarks (1.5) and the host's ghost (1.25, so that it fits into the graphics memory of every floor). `canvas` (the village) renders on a canvas so many times as large, for things that do not fit the usual one; the ground point keeps its share of it. `kind` is `tile`, `character` or `enemy`; `animations` maps a clip to its frames for each direction and must match `CLIPS` in `apps/game/src/anim.ts` (a test checks). The prompt names silhouette and colour first. `tile` entries need only id, kind, milestone, script, prompt and status.
