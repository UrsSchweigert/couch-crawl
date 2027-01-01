# Combat sound clips

Two sources: the clips of the fiends (`mudling-`, `puffcap-`, `boulderback-`, `bramblet-`,
`bogbelly-`, `stumphorn-`, `frostling-`, `rimespitter-`, `snowroller-`) and bosses (`clapper-`,
`morel-`, `hog-`, `finalboss-`) and the `taunt-` screams,
`burr-shake`, `burrs`, `snuffed`, `relief`, `poisoned`, `confused`, `bell-warning`, `bell-fall`, the `slag-` clips, `brace`, `guardian`, `inspire`, `new-dawn`, `fire-arrow`, `arrow-rain` and the clips of the Battlemage and the Rogue, generated for this game, and the rest, from another project of the owner.

## Fiend and boss clips

- Generator: ElevenLabs Sound Effects v2 through fal.ai, endpoint `fal-ai/elevenlabs/sound-effects/v2`
- Generated: 2026-12-22, the `-hit` clips of the bosses 2026-12-24
- Prompts and settings: `tools/fal/prompts.json` (`prompt_influence` 0.6, `mp3_44100_128`); input was text only
- Processing: silence trimmed at both ends, short fades, loudest 50 ms set to about -16 dBFS with
  a -2 dBFS peak ceiling, mono, re-encoded with LAME at 80 kbit/s. In the clips of the newer fiends and of the bosses the
  peaks are bent softly under the ceiling, so that they reach the same loudness. `npm run audio:check` measures
  them on macOS or with ffmpeg. The agent cannot hear them; the owner has not judged the bosses' hit clips yet.
- Licence: confirmed by the owner, see below

## Burrs, a dark lamp, poison, confusion and the Supper bell

- `burr-shake-1`, `burrs-1`, `snuffed-1`, `relief-1`, `bell-warning-1`, `bell-fall-1`: one clip each (#92)
- `poisoned-1`, `confused-1`: one clip each (#102)
- Generator, settings and processing as for the fiend clips; prompts in `tools/fal/prompts.json`
- Generated: 2026-12-24. Measured only: the agent cannot hear them, and the owner has not judged them yet.
- Licence: confirmed by the owner, see below

## The fourth abilities and the ultimates

- `brace-1`, `guardian-1`, `inspire-1`, `new-dawn-1`, `fire-arrow-1`, `arrow-rain-1`: one clip each (#167)
- Generator, settings and processing as for the fiend clips; prompts in `tools/fal/prompts.json`
- Generated: 2026-12-31, two of each to choose from, the burning arrow four times. Chosen by their
  length, loudness and spectrum only: the agent cannot hear them, and the owner has not judged them yet.
- Until a clip is loaded, and where it fails, the sound of the same name in `soundSynth.ts` plays.
- Licence: confirmed by the owner, see below

## The Battlemage and the Rogue

- `orb-1` to `orb-3`, `twin-cut-1` to `twin-cut-3`, and one clip each: `moon-cast-1` (Pillar and Moonrise begin),
  `pillar-1`, `moonrise-1` (they strike), `tide-1`, `beam-1`, `mark-1`, `lunge-1`, `trip-1`, `soot-1`,
  `quick-hands-1`, `everywhere-1` (#168)
- Generator and settings as for the fiend clips; prompts in `tools/fal/prompts.json`. Generated: 2027-01-01, two of
  each to choose from, five of the two basic attacks.
- Most of the moonlight came as pure hiss or as a rumble no laptop can play. So `orb`, `moon-cast`, `pillar`,
  `moonrise`, `tide`, `beam`, `mark` and `soot` are filtered and mixed with the sound of the same name in
  `soundSynth.ts`, and `everywhere` is put together from the cuts of `twin-cut`, one for each of its eight blows.
- Chosen by length, loudness and spectrum only: the agent cannot hear them, and the owner has not judged them yet.
- Licence: confirmed by the owner, see below

## The Old Foundry

- `slag-bubble-1` to `-3` (now and then on floors 11 and 12), `slag-hiss-1` and `slag-burst-1` (a fallen elite
  there is about to burst, and bursts), `bed-foundry` (the quiet sound of the place) (#164)
- Generator, settings and processing as for the fiend clips; prompts in `tools/fal/prompts.json`. Generated:
  2027-01-01, two of the last three to choose from. The bed's rumble lies below what a laptop plays, so three
  of the bubbles are mixed into it, far away.
- Chosen by length, loudness and spectrum only: the agent cannot hear them, and the owner has not judged them yet.
- Licence: confirmed by the owner, see below

## Taunt screams

- `taunt-1` to `taunt-3`: the Warrior's angry scream, chosen by the owner, 1.2 s each
- Generator: ElevenLabs Sound Effects v2 through fal.ai, endpoint `fal-ai/elevenlabs/sound-effects/v2`
- Generated: 2026-12-22; prompt and settings in `tools/fal/prompts.json`; input was text only
- Louder than the other clips (peak at full scale), so the game plays them at half gain
- The three take turns across all Warriors one hears, so two tanks do not sound the same
- Licence: confirmed by the owner, see below

## The owner's other clips

The owner's own clips, copied at their request from their repository
`github.com/UrsSchweigert/DerSchweigert`, folder `sites/ffm/static/game/sfx/`. The facts below
come from `sites/ffm/mobile/THIRD-PARTY-LICENSES.md` there.

- Generator: ElevenLabs Sound Effects through fal.ai, endpoint `fal-ai/elevenlabs/sound-effects/v2`
- Generated: 2026-11-11
- Settings: `prompt_influence` 0.6 (0.65 to 0.75 for regenerated clips); loudness-normalised to RMS 0.09 with a -1 dBFS peak ceiling; `mp3_44100_96`
- Input: text prompts only, no input audio, no voice model, no reference recording

## Licence

ElevenLabs' Terms of Use (<https://elevenlabs.io/terms-of-use>) govern the output. Commercial
use needs a paid ElevenLabs plan on the account that generated the clips; free-tier output is
non-commercial only. On 2026-12-29 the owner stated: "sound and music is mine to use".

## Use in the game

`apps/game/src/soundClips.ts` maps sounds to families: `sword-slash` own attack, `hero-hurt`
own hero hurt, `heal-bloom` own hero healed, `taunt` a Warrior taunting (own or near), `brace`, `fire-arrow` and `arrow-rain` own, `guardian`, `inspire`, `new-dawn`, `mark`, `pillar` and `moonrise` own or near, the rest of the Battlemage's and the Rogue's own, `win-pop` floor cleared, `game-over` party down,
and per fiend `-notice`, `-windup`, `-attack`, `-hit`, `-death`, plus `-charge` for the three that
charge. Bosses have the same (`-notice`: it wakes), `morel` and `hog` also `-charge`, `finalboss` also
`-shield` (his shield goes up again), and are louder. A blow on a boss is too small a share of its
health to show in a snapshot, so its `-hit` comes with the picture of the blow.
Boss clips are loaded only when the boss is there.
Files are `<family>-<variant>.mp3`.

## Prompts

Of the owner's other clips; the fiend prompts are in `tools/fal/prompts.json`.

| Family | Variant 1 | Variant 2 | Variant 3 |
| --- | --- | --- | --- |
| `sword-slash` | Fast sword slash whoosh, sharp steel blade swishing through air, dry close-up, arcade game hit sound effect, no reverb | Quick katana swipe, thin metallic swish cutting air, crisp and punchy, video game sound effect, dry, no music | Heavy sword slash, bright metallic ring with a fast air swish, short and dry, no reverb tail, game sound effect |
| `hero-hurt` | Short cartoon body hit thud, soft cloth impact with a quick breathy wince, dry, no gore, game sound effect | Quick padded impact with a low thump and a brief gasp, close and dry, arcade game damage sound | Dull body blow, cloth and leather thud with a short breath, no reverb, video game hurt sound |
| `heal-bloom` | Warm healing bloom: soft bell bloom with an airy rising swell and a gentle sparkle, 1 second, cartoon fantasy, no voices | Soft magical restoration chime, warm glassy bloom swelling upward, gentle, dry, game heal sound | Light green shimmer of energy blooming with a soft low thump and a warm chime, cartoon heal, no voices |
| `win-pop` | Big confetti cannon pop with a bright crack and paper flutter, celebration, loud, short | — | — |
| `game-over` | Slow sad descending sting, three low notes over a dark drone, loss screen, cartoon, no voices | — | — |

## Sounds of the dungeon

`door-creak`, `barrel-break`, `rat-scurry`, `water-drip`, `bog-bubble` and `frost-wind`, three
variants each: the same model, generated 2026-12-22 (not normalised; the family gains even them
out). Prompts in `tools/fal/prompts.json`.

## The quiet sound of each place

`bed-crypt`, `bed-moss`, `bed-ice`, `bed-final` and `bed-foundry` (above): one file each, looped under the music
(`apps/game/src/music.ts`). The same model, generated 2026-12-24, brought to the same loudness
(about -27 LUFS) and to 64 kbit/s with ffmpeg; the Crypt's is cut to 9.5 s, before it fades. Prompts
in `tools/fal/prompts.json`.

## The screams of the bosses

`clapper-scream`, `morel-scream`, `hog-scream` and `finalboss-scream`: heard by everybody when a
secret is found that weakens them (`apps/game/src/screams.ts`), one after the other, loaded on the
floors of their place. The same model, generated 2026-12-25; silence cut off, peaks bent, brought to
the loudness of the other boss clips, mono at 80 kbit/s. Prompts in `tools/fal/prompts.json`.
