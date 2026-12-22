# Art pipeline

Sprites are rendered from Blender by script (`tools/blender/`), listed in `manifest.json`, using the style lock in `style.json`; fal.ai is used for key art. The look and the commands are described in `docs/art/README.md`, "The pipeline". See the `generate-art` skill and `docs/06-asset-generation.md`. No human cleans up the results (decision D18); a cleanup script does.

- Keys come from the environment: `PIXELLAB_API_KEY`, `FAL_KEY` (GitHub Actions secrets). Never commit them.
- Outputs go to `apps/game/public/assets/` with one atlas JSON per sheet (`atlas`, `fiends`, one for each hero, one for each place).
- Every paid batch is recorded in `ops/SPEND.md`.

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

`sharp` (heroes and tiles) is how many pixels a side stand for one of a fiend's. `kind` is `tile`, `character` or `enemy`; `animations` maps a clip to its frames for each direction and must match `CLIPS` in `apps/game/src/anim.ts` (a test checks). The prompt names silhouette and colour first. `tile` entries need only id, kind, milestone, script, prompt and status.
