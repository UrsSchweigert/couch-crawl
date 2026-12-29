# Spend caps and ledger

The agent must stay inside these caps and record every paid batch. Caps are set by the owner; the agent may lower its own usage but never raise a cap.

**Every new cost is confirmed with the owner first** (rule set 2026-12-22). Before anything new that costs money (a resource, a service, a subscription, a first batch with a paid API), the agent presents a plan: what, why, one-off and monthly estimate, and the cap it would need. The owner confirms, the cap is raised by that amount, and only then is it created. This also applies where a cap below still has room.

| Service | Cap | Notes |
| --- | --- | --- |
| PixelLab | The smallest paid subscription, and nothing beyond what it includes (owner, 2026-12-21) | No top-ups and no upgrade without the owner. The plan's price and included credits are not recorded yet: the agent could not reach pixellab.ai on 2026-12-21. Read the current plan and credit balance before the first batch, record them here, and estimate cost before every batch |
| fal.ai | 20 EUR per calendar month | Images, sound effects, music and speech (use widened on 2026-12-21 with D18; the amount is unchanged) |
| AWS | 11 EUR per calendar month, budget alert at 5 EUR (owner, 2026-12-22; raised from 10 on 2026-12-23 for the account service) | What `infra/aws/PLAN-M1.md` names, the account service and both panels (`docs/specs/accounts-booking.md`), invitation mails through SES at about 0.10 USD per 1,000 (owner, 2026-12-22; at most 100 a day), and the pictures of sessions in a private S3 bucket, deleted after 30 days, under 0.05 EUR a month (#66; owner, 2026-12-23: "money is a go"; the cap stays). Backup of the account table and an alarm on the account service: 0.40 USD a month, 0.48 with 19% VAT (#128; owner, 2026-12-26: yes to under 0.50 EUR); not there before the owner has run `infra/aws/setup_watch.py` |
| AWS render server | 5 EUR per calendar month, on top (owner, 2026-12-22). December 2026 only: 12 EUR (owner, 2026-12-23) | Spot c7i only, exists while rendering (`infra/aws/render.py`); graphics servers are at quota 0. The raise for December covers the fidelity pass on the four bosses (#71), which comes before their films (#67); from January 5 EUR again |
| Anything else paid | 0 EUR | Open a `needs-human` issue |

Model usage for the agent itself is limited by the workflow: schedule, `timeout-minutes` and `--max-turns` in `.github/workflows/drive.yml`.

## Ledger

| Date | Service | Calls | Estimated cost | Task |
| --- | --- | --- | --- | --- |
| 2026-12-22 | fal.ai | 68 (48 sound clips, 20 icons), run by the owner | about 1.27 USD | Fiend sounds and ability icons |
| 2026-12-22 | fal.ai | 6 music loops, confirmed by the owner, run by the owner | about 0.23 USD | Dungeon and surface music |
| 2026-12-22 | fal.ai | 3 Taunt screams (owner asked), run by the owner | about 0.01 USD | Warrior Taunt sound |
| 2026-12-22 | fal.ai | 153 sound clips for six new fiends and four bosses, 6 boss music loops; confirmed by the owner, run by the owner | about 0.53 USD | Fiend and boss audio |
| 2026-12-22 | AWS | first test render of one fiend on a spot c7i.8xlarge | about 0.20 USD | Render server trial |
| 2026-12-22 | AWS | floor 0 tiles at double resolution, three short spot renders | about 0.10 USD (estimate) | Sharper tiles, owner asked |
| 2026-12-22 | AWS | the other floors at double resolution, one spot c7i.8xlarge for 10 min | about 0.15 USD (estimate) | Sharper tiles, owner asked |
| 2026-12-22 | AWS | all fiends and bosses at double resolution, one spot c7i.8xlarge for 35 min | about 0.45 USD (estimate) | Sharper bosses, owner asked |
| 2026-12-22 | fal.ai | 18 dungeon sound clips (owner authorized; run by the owner) | about 0.05 USD | Door, barrel, drip, rat, bog bubble, frost wind |
| 2026-12-22 | AWS | game server deployed (t4g.small, 20 GB disk, stops when idle) | about 2 USD a month fixed, plus running hours (estimate from PLAN-M1) | Owner asked to deploy |
| 2026-12-22 | AWS SES | invitation mails: setup and one test mail | about 0 (0.10 USD per 1,000 mails) | Owner approved |
| 2026-12-23 | fal.ai | 1 sound clip from GitHub, to test the `art-fal` workflow | under 0.01 USD | Owner asked for fal.ai in cloud work |
| 2026-12-23 | AWS | test render of `stairs` from GitHub, one spot c7i.4xlarge | about 0.10 USD (estimate) | Owner asked for rendering from the cloud |
| 2026-12-23 | AWS | Warrior stills with gear layers (#65), one spot c7i.8xlarge for 2.5 min (run 51317506682) | about 0.04 USD (estimate, at 0.80 USD an hour) | Owner authorized the package (up to 3.50 EUR) |
| 2026-12-23 | AWS | Cleric and Ranger stills and swing frames of all three with gear layers (#65), one spot c7i.8xlarge for 8.5 min (run 51320958577) | about 0.11 USD (estimate, at 0.80 USD an hour) | Owner authorized the package (up to 3.50 EUR) |
| 2026-12-23 | fal.ai | 2 image edits of the website team picture (nano-banana-pro and nano-banana), owner asked | about 0.19 USD (estimate) | Livelier faces and poses on the website |
| 2026-12-23 | fal.ai | 1 image edit (nano-banana-pro): the stained glass frame of the website, owner asked | about 0.15 USD (estimate) | Website window frame |
| 2026-12-23 | AWS | Warrior, Cleric and Ranger with all gear layers and movements (#65), one spot c7i.8xlarge for 53 min (run 51325292267) | about 0.71 USD (estimate, at 0.80 USD an hour) | Owner authorized the package (up to 3.50 EUR); the three runs together about 0.86 USD |
| 2026-12-23 | AWS | 6 stills of the introduction of Old Clapper (#67), one spot c7i.8xlarge for 6.5 min (run 51397931273) | about 0.09 USD (estimate, at 0.80 USD an hour) | Owner approved up to 3 EUR for the boss films, one boss first |
| 2026-12-24 | AWS | the introduction of Old Clapper, 72 pictures, one spot c7i.8xlarge for 36.5 min (run 51483070870) | about 0.49 USD (estimate, at 0.80 USD an hour) | Owner asked ("do the movies"), December render limit 12 EUR (#67) |
| 2026-12-24 | AWS | the introduction of Mother Morel, 72 pictures, one spot c7i.8xlarge for 35 min (run 51503617402) | about 0.47 USD (estimate, at 0.80 USD an hour) | Owner approved the boss films, December render limit 12 EUR (#67) |
| 2026-12-24 | AWS | the introduction of the Hoarfrost Hog, 72 pictures, one spot c7i.8xlarge for 41 min (run 51508878019) | about 0.54 USD (estimate, at 0.80 USD an hour) | Owner approved the boss films, December render limit 12 EUR (#67) |
| 2026-12-24 | AWS | the introduction of the Lantern King, 72 pictures, one spot c7i.8xlarge for 35 min (run 51514852755) | about 0.47 USD (estimate, at 0.80 USD an hour) | Owner approved the boss films, December render limit 12 EUR (#67) |
| 2026-12-24 | fal.ai | 12 sound clips: hit sounds of the four bosses, 0.5 s each (#82) | about 0.01 USD (12 x 0.5 s at 0.002 USD a second) | Owner approved ("i approve. fal money and render money"), estimated at 0.05 USD before |
| 2026-12-24 | AWS | the landmarks of the four places and the pictures of `crypt`, `stairs`, `mossworks`, `icehouse` and `finale` again, 154 pictures, one spot c7i.8xlarge for 13 min (run 51572006460) | about 0.18 USD (estimate, at 0.80 USD an hour) | Owner approved ("i approve. fal money and render money"), #93 |
| 2026-12-24 | fal.ai | 5 quiet sounds of 12 s for the four places, the Crypt's made twice (#93); three calls before them did not get through | about 0.12 USD (60 s at 0.002 USD a second) | Owner approved ("i approve. fal money and render money"), estimated at under 0.10 USD before |
| 2026-12-24 | AWS | the village of floor 0, its people and the host's ghost (`village`, `villagers`, `hostghost`), 70 pictures, one spot c7i.8xlarge for 3.5 min (run 51608651213) | about 0.05 USD (estimate, at 0.80 USD an hour) | Owner approved ("i approve. fal money and render money"), #94 |
| 2026-12-24 | AWS | voice chat on the game server (#97): no new fixed cost, outgoing traffic only; approved by the owner ("yes") before anything was created | under 0.10 USD a session of 10, about 0.40 at most (estimate) | #97 |
| 2026-12-24 | fal.ai | 6 sound clips, one each: an elite"s shake, burrs, a lamp blown out, relief, the Supper bell"s warning and its fall (#92) | about 0.01 USD (7 s at 0.002 USD a second) | Owner approved ("i approve. fal money and render money"), about 6 clips in the spec of #92 |
| 2026-12-24 | fal.ai | 2 sound clips of 1 s, one each: poisoned and confused (#102) | under 0.01 USD (2 s at 0.002 USD a second) | Owner approved ("i approve. fal money and render money"); the same allowance as for #92 |
| 2026-12-25 | none | 15 pictures of the five shrines (#83), drafts included, rendered in the cloud session with Blender 5.2.3 from PyPI (`bpy`, the version of the render server), about a minute a run | 0 USD | Nothing paid. The render workflow only renders scripts that are on `main` |
| 2026-12-25 | none | 57 pictures of the things of the secrets (#78), 19 for each place, with drafts, and those of `quests` again, rendered in the cloud session with Blender 5.2.3 from PyPI, two to three minutes a place | 0 USD | Nothing paid |
| 2026-12-25 | none | 12 pictures of the things of Afternoons Off (#74), with drafts, rendered in the cloud session with Blender 5.2.3 from PyPI, under two minutes a run | 0 USD | Nothing paid |
| 2026-12-25 | none | 35 pictures of the things of the other three quests of the King's Staff (#75), with drafts, rendered in the cloud session with Blender 5.2.3 from PyPI, under a minute a floor | 0 USD | Nothing paid |
| 2026-12-25 | fal.ai | 4 sound clips of 2.2 s: the screams of the four bosses (#78) | about 0.02 USD (8.8 s at 0.002 USD a second) | Owner approved ("i approve. fal money and render money") |
| 2026-12-26 | AWS | four room backgrounds for the lead's app (`room_crypt`, `room_moss`, `room_ice`, `room_hall`) at 1290 by 2796, one spot c7i.8xlarge, run of under 9 minutes (run 51895700597) | about 0.12 USD (estimate, at 0.80 USD an hour) | Owner asked ("yes, fix both and render them on AWS"), December render limit 12 EUR (#111) |
| 2026-12-26 | none | the cage of Free the Fifty, shut and open (#117), with drafts, and the other 5 pictures of `quests` again, rendered in the cloud session with Blender 5.2.3 from PyPI, under two minutes a run | 0 USD | Nothing paid. Owner approved the render server; two pictures did not need it, and it has the same Blender version |
| 2026-12-26 | none | the gates of the Sealed Doors, shut and open, lock pillar, key and winch (#118), with drafts, rendered in the cloud session with Blender 5.2.3 from PyPI, under two minutes a run | 0 USD | Nothing paid |
| 2026-12-26 | none | the website's scene before the King (`site-king`) again, with the King's look of #71, rendered in the cloud session with Blender 5.2.3 from PyPI | 0 USD | Nothing paid |
| 2026-12-26 | AWS | backup of the account table (point-in-time recovery), one CloudWatch count and alarm, one SNS topic (#128), switched on by the owner, who approved it | about 0.40 USD a month (0.48 with VAT), plus under 0.01 USD for the rehearsal | Alerts and backup |
| 2026-12-26 | AWS | capacity test (#120) on a temporary t4g.small: a five-minute trial (run 51986808656) and the two-hour run; approved by the owner ("yes", under 1 EUR of server hours) | about 0.30 USD (estimate) | Capacity test |
| 2026-12-26 | AWS | capacity test (#120): the two-hour run again with the machine's credit mode unlimited, within the same approval | about 0.35 USD (estimate, surplus credits included) | Capacity test |
| 2026-12-26 | AWS | connection test of a team lead (#124): no new service or resource, only hours of the game server at about 0.03 EUR; at most 30 minutes a test, 3 tests a day for each lead and 6 in all; approved by the owner ("keep 124, build it") after being told the cost | 0 so far; under 0.10 EUR a day and 3 EUR a month if all are used every day (estimate) | #124; the AWS cap of 11 EUR stays |
| 2026-12-27 | AWS | the game server in credit mode "unlimited" (#120): processor time above 40% of one processor is billed instead of refused; approved by the owner ("Switch it on"), who switched the running server the same day (AWS answered success); `create.py` gives it to a new or replaced one | about 0.01 to 0.02 USD for a session of ten (AWS list price, not yet seen on a bill); nothing while the server is off | #120; the AWS cap of 11 EUR stays |
| 2026-12-27 | AWS | the nine fiends, remodelled, on one spot c7i.8xlarge (run 52172486381), 21 minutes; approved by the owner ("you may use the render server", "push both and render") | about 0.30 USD (estimate, at 0.80 USD an hour) | Their claws and wings broke the graphics memory budget, so six are rendered again |
| 2026-12-28 | AWS | six of the fiends again, trimmed to the graphics memory limit, one spot c7i.8xlarge (run 52211365065), 17 minutes; same approval | about 0.22 USD (estimate, at 0.80 USD an hour) | All nine are in the atlases |
| 2026-12-28 | none | the website's scenes with the remodelled fiends (`site-team`, `site-jobs`), rendered in the cloud session with Blender 5.2.3 from PyPI; the server run 52225693193 refused the ids and started nothing | 0 USD | Nothing paid |
| 2026-12-29 | fal.ai | hero art try-out asked for by the owner: 16 calls (9 `fal-ai/nano-banana-pro/edit`, 7 `fal-ai/bytedance/seedream/v4.5/edit`) | about 2.83 USD (estimate; the price pages could not be opened, the Seedream price is unconfirmed) | Pictures at first outside the repository; since the owner's yes the same day in `docs/art/keyart/` and on the website |
