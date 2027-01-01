# Music

Generated on 2026-12-22 with fal.ai, `fal-ai/stable-audio-3/medium/text-to-audio`, from the prompts in `tools/fal/prompts.json`. Encoded to AAC at 96 kbit/s, not cut: `apps/game/src/music.ts` cross-fades each track's end into its start while playing.

The owner chose `surface-3` for floor 0 and `dungeon-3` for the first dungeon floor; `dungeon-1` (floors 4 to 6) and `dungeon-2` (floors 7 to 9) follow on deeper floors, and the last hall
takes `dungeon-3` again (`docs/specs/run.md`). `boss-1` plays while a floor boss is awake and alive,
`finale-1` during the final boss; `boss-2`, `boss-3`, `finale-2` and `finale-3` are kept for later. 
`foundry-1` plays on floors 11 and 12 and in the Casting Hall until the fight (#164): the same model,
generated 2027-01-01, the steadier of two; less below 100 Hz than it came with, so that a laptop plays the rest, cut
to 60.5 s before it fades, and as loud as the others. Measured only: the owner has not judged it yet. A
track is downloaded only when first needed. `surface-1` and `surface-2` are kept for later.

The model page says commercial use is allowed. On 2026-12-29 the owner stated: "sound and music is mine to use".
