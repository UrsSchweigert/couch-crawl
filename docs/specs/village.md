# The village and the host's ghost (#94)

The yard above the stairs is the square of a small village: thatched huts, dark lamps, people who say in a line or two what waits below, and a little stage for the host of a kick-off. Nobody has to talk to anybody, and nothing here holds up the start.

## The yard

- 37 by 35 cells, the same with every seed (`packages/sim/src/floor.ts`). Heroes arrive at its south, the stairs lie straight ahead to the north, the stage beside the way, well apart from both.
- Huts, fences and the well are wall cells in the simulation, so heroes and bots walk round them. So are the villagers; crates and barrels can be broken as below. The stage is not: anybody can step on it.
- A host whom the team lead removed stays out until the booked time is over, also after a restart of the game server, as a removed player does.
- Huts stand at the two far walls, where they hide nobody. The huts one sees beyond the two near walls are pictures only, at least 9 cells outside, so that no roof covers the yard (`apps/game/src/village.ts`).
- All of it is one atlas page, `village`, for floor 0 only: loaded under the loading screen on the way in and back up, freed on the way down (`limits.md`).

## The people

Walk up and press E, or click them. The next line comes with each press; after the last it begins again. The bubble shows on one's own screen only, says who speaks and which line of how many it is, and goes when it has been read (4 s and 0.09 s a letter) or the hero walks off. The server knows nothing of it, so ten players can talk at once, to the same person too.

Lines: `apps/game/src/villageText.ts`, in German `german/village.ts` (`language.md`), at most 150 characters each. Only what the game really does; a change of a rule has to be looked for there.

| Who | Tells about |
| --- | --- |
| The Mayor | the King and the lamps; three places and the last hall; taking the stairs together |
| Mrs. Tallow, with her barrow | her shop between floors; gold in barrels and crates |
| Bram, the innkeeper | Old Clapper; the bosses on 3, 6 and 9, and going in together; helping up a friend |
| Hedda, the gardener | Mother Morel; secrets, and that they make the bosses weaker |
| Old Anselm, the ice cutter | the Hoarfrost Hog; shrines |
| Pip, a child | who the Lantern King was |

## The host

Some bookings come with a host (`accounts-booking.md`), who comes along as the ghost of a villager: see-through, pale, floating a little, with "(host)" behind the name.

- **Is not a player.** No health, no attack, no class, no hero. Enemies, traps, secrets, quests, shrines, loot, doors, the camp and the shop do not notice the ghost; it counts neither for the size of the party nor for the stairs, bosses, revival or the end of a run. In the code it is `world.ghost`, apart from `world.heroes`, so nothing that counts heroes can find it (`packages/sim/src/ghost.ts`).
- **Walks** at a hero's plain speed wherever the floor is, through closed doors, never through walls. It starts on the stage and arrives with the team on every floor. In a pause, a camp or an introduction it stands still like everybody.
- **Talks** in voice and text chat, and has the signal "To me". There is no "Rescue needed", because nothing can happen to it. The lead can mute and remove the host, but not put a bot in their place.
- **Its own link:** the players' link with `#host=<key>`. The account service makes the key from the booking (`hostKey` in `GET /session/<code>`), only for a booking with a host. The operator copies it with "Host link" in the table of bookings; the team lead does not see it. The part after `#` is sent to no web server, and the join form shows the players' link to pass on.
- **One at a time,** beside the ten players, also in a locked session. The same tab, loaded again, takes over at once. Once the lead has removed the host, the link opens nothing any more.
- **May leave any time:** nothing pauses, nobody waits, no hero stays behind. If only the host is there, the run stands still as with nobody there.
- On the wire: `HOST_SLOT` (10, after the last player) in the roster, chat, signals and voice; `EntityKind.Ghost` in snapshots, with a place and a direction only; `joinMessage(..., host)`; refusals `hosted` and `noHost`. Protocol 43.

To try it: a session of the dev server answers `POST /sessions` with a `hostKey`; open `?code=<code>#host=<hostKey>` in a second window.
