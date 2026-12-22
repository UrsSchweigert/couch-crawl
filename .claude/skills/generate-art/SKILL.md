---
name: generate-art
description: Render or generate art assets from tools/art/manifest.json, with Blender first and paid models only where needed, within the spend cap. Use for any task that needs sprites, tiles, icons or key art.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, WebFetch
---

# Generate art

1. Read `docs/06-asset-generation.md`, `tools/art/README.md`, `tools/art/style.json` and `ops/SPEND.md`. If the remaining budget for the month is below the estimated cost of the batch, stop and open a `needs-human` issue.
2. Render with Blender (`tools/blender/`) wherever it can do the job; that costs nothing. Steps 4 and 8 apply only to paid model calls, and a first paid batch needs the owner's confirmation (`ops/SPEND.md`). If a needed key is not set, do not fail the task: add or keep placeholder art (coloured shapes drawn in code), record the asset as `pending` in the manifest, and note it in the log.
3. Add or change entries in `tools/art/manifest.json`. Every entry has an id, kind (`character`, `enemy`, `tile`, `object`, `icon`), prompt, size, directions and animations.
4. Before the first call of a kind, read the current API reference: `https://api.pixellab.ai/v2/llms.txt`. Do not rely on remembered endpoints.
5. Always pass the style lock (palette, tile size, view, reference image) from `tools/art/style.json`.
6. Generate only entries whose content hash changed. Write outputs to `apps/game/public/assets/` with an atlas JSON per sheet.
7. Look at the result (read the PNG). Reject and retry at most twice per asset; after that keep the best one and mark it `needs-cleanup`.
8. Record the batch in `ops/SPEND.md`: date, number of calls, estimated cost.
9. Never print or log the API keys.
