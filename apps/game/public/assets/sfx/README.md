# Combat sound clips

The owner's own clips, copied at their request from their repository
`github.com/UrsSchweigert/DerSchweigert`, folder `sites/ffm/static/game/sfx/`. The facts below
come from `sites/ffm/mobile/THIRD-PARTY-LICENSES.md` there.

- Generator: ElevenLabs Sound Effects through fal.ai, endpoint `fal-ai/elevenlabs/sound-effects/v2`
- Generated: 2026-11-11
- Settings: `prompt_influence` 0.6 (0.65 to 0.75 for regenerated clips); loudness-normalised to RMS 0.09 with a -1 dBFS peak ceiling; `mp3_44100_96`
- Input: text prompts only, no input audio, no voice model, no reference recording

## Licence: to be confirmed before the game is sold

ElevenLabs' Terms of Use (<https://elevenlabs.io/terms-of-use>) govern the output. Commercial
use needs a paid ElevenLabs plan on the account that generated the clips; free-tier output is
non-commercial only. The plan of that account has not been confirmed (`ops/HUMAN_TODO.md`).

## Use in the game

`apps/game/src/soundClips.ts` maps sounds to families: `sword-slash` own attack, `hero-hurt`
own hero hurt, `heal-bloom` own hero healed, `dragon-roar` Boulderback charge (quiet),
`win-pop` floor cleared, `game-over` party down, `fiend-slimeling` Mudling, `fiend-toadlord`
Puffcap, `fiend-bonehead` Boulderback. Files are `<family>-<variant>.mp3`.

## Prompts

The `fiend-` files drop that prefix in this table.

| Family | Variant 1 | Variant 2 | Variant 3 |
| --- | --- | --- | --- |
| `sword-slash` | Fast sword slash whoosh, sharp steel blade swishing through air, dry close-up, arcade game hit sound effect, no reverb | Quick katana swipe, thin metallic swish cutting air, crisp and punchy, video game sound effect, dry, no music | Heavy sword slash, bright metallic ring with a fast air swish, short and dry, no reverb tail, game sound effect |
| `hero-hurt` | Short cartoon body hit thud, soft cloth impact with a quick breathy wince, dry, no gore, game sound effect | Quick padded impact with a low thump and a brief gasp, close and dry, arcade game damage sound | Dull body blow, cloth and leather thud with a short breath, no reverb, video game hurt sound |
| `heal-bloom` | Warm healing bloom: soft bell bloom with an airy rising swell and a gentle sparkle, 1 second, cartoon fantasy, no voices | Soft magical restoration chime, warm glassy bloom swelling upward, gentle, dry, game heal sound | Light green shimmer of energy blooming with a soft low thump and a warm chime, cartoon heal, no voices |
| `dragon-roar` | Powerful dragon roar, deep rumbling bellow with a rasp, cinematic but cartoonish, no words, no music | Huge beast roar, low growling bellow rising into a raspy roar, dry, fantasy game, no words | Monster roar with a crackling flame breath edge, deep and wide, short, cartoon fantasy, no words |
| `win-pop` | Big confetti cannon pop with a bright crack and paper flutter, celebration, loud, short | — | — |
| `game-over` | Slow sad descending sting, three low notes over a dark drone, loss screen, cartoon, no voices | — | — |
| `slimeling-hit` | Wet squelchy slime impact, quick gooey blorp, short and dry, game hit sound | Bubbly wet pop of a soft gooey blob, immediate, close-miked, short, arcade game sound | Wet gooey splat with a bubbly pop, immediate, loud, close-miked |
| `slimeling-death` | Slime monster dissolving with a wet splat and a fading gurgle, short, cartoon, no gore | Gooey creature defeated, squelching collapse and bubbly fade out | Wet splat then a soft gurgling bubble fade, cartoon slime defeat, dry |
| `toadlord-hit` | Chunky amphibian thud with a low croak, short and dry, game hit sound | Low squishy croak and a soft wet thump, immediate and loud, close, short | Heavy wet thump on a big toad, short croak, video game impact |
| `toadlord-death` | Large toad defeated, deep deflating croak and a wet flop, cartoon, no gore | Big amphibian sinking with a long low croak and a soft splat | Deflating toad sigh with a bubbly wet thud, cartoon defeat, dry |
| `bonehead-hit` | Dry bone crack and rattle impact, short and snappy, skeletal hit sound | Hollow bone knock with a quick clatter, close and dry, game impact | Sharp skeletal clack with a light rattle, arcade hit sound |
| `bonehead-death` | A pile of dry wooden sticks tumbling and settling onto a table, playful clatter, cartoon, no music, no voices | A long playful rattle of many wooden sticks tumbling across a table and settling slowly, cartoon, no music, no voices | Bony clatter cascade ending in a dry knock, cartoon skeleton defeat |
