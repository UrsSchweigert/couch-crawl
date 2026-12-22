# Ability icons

`sweep`, `backOff`, `pepTalk`, `potion`, `dodge`: 96 x 96 PNG with transparency, shown by
`apps/game/src/effectsIcons.ts` (which draws its own shapes until these have loaded).

- Generator: Ideogram v3 through fal.ai, endpoint `fal-ai/ideogram/v3/generate-transparent`
- Generated: 2026-12-22
- Prompts and settings: `tools/fal/prompts.json`; input was text only
- Candidates used: sweep-4, backOff-1, pepTalk-3, potion-2, dodge-4
- Processing: trimmed, padded to a square, scaled to 96 px; the garbled caption under pepTalk-3
  was cut off

## Licence: to be confirmed before the game is sold

The terms of fal.ai and Ideogram govern the output. Commercial use has not been confirmed for
the account that generated them (`ops/HUMAN_TODO.md`).
