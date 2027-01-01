# Warrior (M1-08)

Hold Space and your hero keeps swinging while you walk, hitting everything in front. Keys 1 to 3 are three big, obvious moves: hit all around, shove away, shout the enemies over to you; 4 makes you hard to hurt for a moment, and 5 is the big one: all your friends stand behind your shield. Shift gets you out of trouble for some Grit and Q patches you up. Nothing roots you, and a press that comes a little early still counts.

Units: ticks (60 per second) and world units. Health, damage and Grit are integers. The other classes are in `cleric.md`, `ranger.md` and `new-classes.md` (Battlemage and Rogue); the rules below hold for them too unless they say otherwise. Numbers are in `packages/sim/src/classes.ts`.

## The classes

| | Warrior | Cleric | Ranger | Battlemage | Rogue |
| --- | --- | --- | --- | --- | --- |
| Health | 180 | 85 | 100 | 95 | 140 |
| 1 health every, at rest | none | 6 ticks | none | none | none |
| 1 health every, with an enemy within 400 | none | 15 ticks | none | none | none |
| Resource | Grit, yellow | Mana, blue | Focus, violet | Moonlight, silver | Nerve, copper |

The reference is a party of two of each (owner, 2026-12-22). Who does not choose on the join screen gets what the party lacks: a Warrior, a Cleric, then one for the damage (Ranger, Battlemage or Rogue in turn; owner, 2027-01-01). On floor 0 a player can change class (buttons at the lower left, or C); below it is fixed. A change brings full health and resource, but does not raise a downed hero.

## Actions

| Action | Key | Effect | Range | Half-angle (cos) | Grit | Cooldown |
| --- | --- | --- | --- | --- | --- | --- |
| Swing | Space | 12 damage to every target in the arc | 56 | 60 deg (0.5) | gives 8 | 30 |
| Big Sweep | 1 | 30 damage all around | 80 | all (-1) | 35 | 240 |
| Back Off | 2 | 10 damage, pushes 96 away | 96 | 90 deg (0) | 25 | 360 |
| Taunt | 3 | every enemy around goes for the taunter for 240 ticks | 140 (200 until 2026-12-30) | all (-1) | 30 | 600 |
| Brace | 4 | 40% less damage for 360 ticks (6 s) | | | 30 | 1200 (20 s) |
| Guardian, the ultimate | 5 | for 360 ticks everybody within 160, the Warrior included, takes 50% less damage; fiends within 160 go for the Warrior as after a Taunt | 160 | all (-1) | 0 | 5400 (90 s) |
| Dodge | Shift | 96 distance in 12 ticks, invulnerable 18 ticks; without the Grit only a hop (below) | | | 20 | 60 |
| Potion | Q | heals 40, self only; a supply of up to 3 (below) | | | 0 | 300 (5 s) |

- **Grit** (class resource): 0 to 100, starts at 100. +1 every 12 ticks, +8 once per Swing that hits at least one target.
- Health 180, speed 82/s; the Ranger walks 10 percent faster, the Cleric 10 percent slower (`ClassKit.speed`). A dodge covers the same 96 for everybody. Cooldowns count from the tick the action happens.
- Every effect happens on the tick it starts; there is no wind-up.

## Rules

- **Hit test.** With `d` = centre distance and `u` = unit vector hero to target: hit if `d <= range + target.radius` and (`dot(u, aim) >= cos` or `d <= 12 + target.radius`). Targets at health 0 are ignored, also by aim assist. Damage floors health at 0.
- **Push.** Move the target 96 along `u` (along `aim` if `d = 0`) at once, clamped to the arena by its radius. Survivors only.
- **Holding.** Swing repeats every 30 ticks while held and stops on release. One press is one Swing: pressed while the last one still cools down, it waits and comes as soon as it can (`attackQueued`, one at most). Skills, Dodge and Potion fire once per press (bit set now, not on the previous input).
- **Movement.** Full speed during Swing, skills and Potion. Only Dodge changes movement.
- **One at a time.** Swing and skills set `actionTicks = 12`; neither can start while it is above 0.
- **Early press.** A skill press is kept for 20 ticks (`queuedSkill`, newest press wins, lowest key on a tie) and fires as soon as lock, cooldown and Grit allow. A waiting skill does not block Swing.
- **Relaxed difficulty** (the default, `enemies.md`): a potion also drinks itself at 35 percent of health, as long as there is one.
- **Potions are a supply** (owner, 2026-12-30; #167). A hero starts with 2 and carries up to 3. Every camp fills them up to 3; one on the ground goes to a hero nearby who has fewer than 3 and is kept for later. 5 seconds between two. The number stands on the button.
- **The fourth ability and the ultimate** (#167). They work like the other skills: early press, one action at a time. Ultimates cost nothing but 90 seconds. A Guardian goes with the Warrior and ends when they fall; whoever walks out of it is not covered. Nobody gets up with a Brace, an Inspire or a Guardian from before the fall. All protection is added up, a Brace, a Guardian, an Inspire and the boons, up to the cap of `ARMOUR_CAP`. All numbers are first values, until the balance pass.
- **No waste.** Potion at full health does nothing and costs nothing. Taunt does not fire unless an enemy that the hero can see is in range; until then it only waits as an early press and does not hold up a Swing. Neither does a Guardian while no enemy is within 400.
- **Taunt.** All kinds of enemy, spawning ones too. A taunted enemy targets the taunter even if somebody else is nearer; an attack already under way is finished first. It ends early when the taunter goes down or leaves. The newest Taunt wins. At most 3 enemies still attack one hero at a time (`enemies.md`), so a Taunt takes pressure off the others without swamping the taunter.
- **No healing.** The Warrior heals nobody (owner, 2026-12-22): healing comes from potions and the Cleric. The Warrior gets no health back by themselves, at rest or in a fight, on either difficulty (owner, 2026-12-24); full health on a new floor stays.
- **Damage to heroes** goes through one function: no effect while `invulnTicks > 0`, floor 0.
- **Health 0:** no actions, no Grit gain, no healing from a Potion. Downed and revive are a later spec.

## Dodge and prediction

Dodge lives in `moveHero`, so server and client share it. The input passed to it now includes `buttons`.

1. `dodgeCooldown` counts down. The stick sets `facing`, unless `dodgeTicks > 0`.
2. On a new Dodge press with `dodgeCooldown = 0`, for every class: with 20 of the class resource (`DODGE_COST`), which it takes, `dodgeTicks = 12`, `dodgeCooldown = 60`, `invulnTicks = 18`. With less only a hop: `hopTicks = 18`, no protection, nothing taken.
   The hop goes 6 ticks at three times the walking pace and then stands for 12: just the ground that walking covers, so that nobody gets on faster by it (owner, 2026-12-30: dodging must not speed up walking). A fall, a pause, a film of a boss and being brought to the party end a dodge and a hop.
3. If `dodgeTicks > 0`: move 8 along `facing`, ignore stick speed, then `dodgeTicks - 1`. Otherwise walk. Clamp to the arena as now.

- There is no steering during a dodge. It goes where the hero is moving, or faces when standing.
- The snapshot does not carry dodge state. Whether the dodge can be paid for is decided by the client's own resource when the key is pressed, and kept with that input. The client records `dodgeTicks`, `hopTicks`, `dodgeCooldown`, `dodgeHeld` per input `seq`, restores the record of the acked `seq`, then replays. Server-side skipped or repeated inputs cause small errors that the normal easing absorbs.
- While paused the client must not call `moveHero`, or a predicted dodge would keep moving.
- No other Warrior action moves a hero.

## Simulation data

| Where | Fields |
| --- | --- |
| Hero, used by `moveHero` | `x`, `y`, `facingX`, `facingY`, `dodgeTicks`, `hopTicks`, `dodgeCooldown`, `dodgeHeld`, `stealthTicks`, `strikesHeld`, `invulnTicks` (set here, counted down by `step`; a client ignores it) |
| Hero, server only | `health`, `heroClass`, `aimX`, `aimY`, `resource`, `resourceTicks`, `queuedTarget`, `prevButtons`, `attackCooldown`, `skillCooldown[5]`, `potionCooldown`, `potions`, `braceTicks`, `inspireTicks`, `guardianTicks`, `guarded`, `queuedSkill` (0 to 5), `queuedTicks`, `actionTicks`, `action` |
| Target | `id`, `x`, `y`, `radius`, `health` (`world.enemies`) |

**Order in `step`**, per hero in slot order: count down timers (not those `moveHero` owns) and regenerate Grit; `moveHero`; aim; Potion; store a new skill press; cast the queued skill; else Swing; save `prevButtons`. A timer set to N allows the action again N ticks later. `world.tick` then advances. `hashWorld` includes all new fields and target health.

## Ten heroes and network delay

| Heroes | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hero values (above) | same | same | same | same | same | same | same | same | same | same |
| Party Swing damage per second on one target | 24 | 48 | 72 | 96 | 120 | 144 | 168 | 192 | 216 | 240 |

Enemy health scaling belongs to M1-09. Guide: a basic enemy with 36 health (radius 12) falls to 3 swings.

- Own effects are drawn at full strength; other heroes' arcs and rings at 35 percent in their player colour, under all characters. A fine or grand weapon colours its attacks, for every class and every hero: ice blue or flaming orange in the arc, sparks, light and arrows (`apps/game/src/weaponColors.ts`); the arc's outline stays the player's colour. Damage numbers only for own hits. Taunt is a struck bell, broken brass rings and amber rays; green stays for healing and red for warnings. Everybody near hears it: three recorded screams take turns across all Warriors. No screen shake from other heroes; a boss's slam, hammer, crash, waking and fall shake it a little for everybody near. Every ability also shows where it lands (flash, sparks, a mark on the floor for the heavy ones); the client works this out from what it sees (`apps/game/src/effectsHits.ts`). All effects share one candlelight look: a bright core, a coloured edge, dark smoke, and sparks that cool from gold to rust (`effectsLooks.ts`, `effectsShapes.ts`). The healing circle is a rose window in green and gold light with a cross in its middle for colour-blind players.
- Snapshot entity gets an `action` byte (0 none, 1 Swing, 2 Big Sweep, 3 Back Off, 4 Taunt, 5 Dodge, 6 to 9 the Cleric's, 10 to 13 the Ranger's, 14 to 19 the fourth abilities and ultimates), held for `actionTicks` (Dodge: `dodgeTicks`, which takes priority). It shares a byte with the entity kind, so entities stay 10 bytes (118 per packet); protocol version goes up.
- A reliable `self` message, sent on change, carries `resource`, the server ticks at which the five skills, Potion and Dodge are ready, the number of potions, and the ticks at which Stealth, the fourth ability and the ultimate end, for the HUD.
- What a Brace, an Inspire or a Guardian does for a hero is told to everybody in the party's list (`Aid` in `abilities.ts`), and drawn on the floor under them: six iron plates for a Brace, three for whoever a Guardian covers, a warm ring for an Inspire, and the whole reach of the Guardian (`apps/game/src/aidView.ts`).
- The own hero animates on the key press if the last `self` state allows it; damage, healing and pushes appear when the server confirms. The server never rewinds: it uses positions at the tick the input is applied. Wide arcs, the early-press window and 18 ticks of invulnerability give room for delay.

## Acceptance criteria (headless)

1. Holding Attack for 120 ticks deals exactly 48 damage to a target in range ahead; a target behind the hero takes none.
2. Two targets in the arc both lose 12; Grit rises by 8 once, plus regeneration, capped at 100.
3. Each skill applies its table damage or effect, cost and cooldown; holding its key casts once.
4. A press 19 ticks or less before the cooldown ends fires; 20 ticks before does not.
5. Back Off moves a target 96 away and never outside the arena.
6. Dodge moves 96 in 12 ticks; damage is ignored for 18 ticks and applies on the 19th; a second press before 60 ticks does nothing. It takes 20 of the resource; with less the hero hops, is not protected and gets no further than by walking.
7. A Potion at full health and a Taunt that nobody hears consume nothing. Taunted enemies of every kind target the taunter for 240 ticks and choose freely again after that, or at once when the taunter goes down.
8. Same seed and inputs give the same `hashWorld`.
9. Over the in-memory network at 100 ms latency without loss, the predicted position after a dodge matches the server within 3 units.
