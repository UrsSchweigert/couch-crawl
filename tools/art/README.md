# Art pipeline

Sprites are rendered from Blender by script (`tools/blender/`), listed in `manifest.json`, using the style lock in `style.json`; fal.ai is used for key art. The look is described in `docs/art/`. See the `generate-art` skill and `docs/06-asset-generation.md`. No human cleans up the results (decision D18); a cleanup script does.

- Keys come from the environment: `PIXELLAB_API_KEY`, `FAL_KEY` (GitHub Actions secrets). Never commit them.
- Outputs go to `apps/game/public/assets/` with one atlas JSON per sheet.
- Every paid batch is recorded in `ops/SPEND.md`.
- Without keys, the game uses placeholder shapes drawn in code and assets stay `pending` in the manifest.

Manifest entry shape:

```json
{
  "id": "hero-warrior",
  "kind": "character",
  "prompt": "stocky armoured warrior with a round shield, teal cloak",
  "size": 48,
  "directions": 8,
  "animations": ["idle", "walk", "attack", "hurt", "down"],
  "status": "pending"
}
```

The generation script does not exist yet; it is task M1-16 (issue #20).
