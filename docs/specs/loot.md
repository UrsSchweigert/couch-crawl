# Barrels, crates, drops and traps (M1-11b)

Asked for by the owner on 2026-12-22. Numbers are in `packages/sim/src/constants.ts`.

- **Containers.** Up to three barrels or crates stand along the walls of a chamber. A Swing or a damaging skill breaks them; so does clicking one. They do not block movement.
- **Drops.** 30% gold (5 to 20, shared by the party, kept from floor to floor), 20% a potion (for a hero who carries fewer than three, `warrior.md`; before #167 it healed on pickup), 10% a piece of gear for the hero who broke it, else nothing. Walk over a drop to take it.
- **Gear** (`gear.ts`, design in `run.md`). Weapon, armour and charm, common to legendary. Better is put on at once, anything else is 10 gold. A drop belongs to one hero and only they see it; it is taken within 40, or flies to them after 8 seconds or when the party leaves the floor. A piece is always for the slot in which its hero has the weakest, so it is seldom gold (#166; before that for any of the three). An elite leaves one for every hero within 480.
- **Chests with a name** (`chests.ts`, #166). A secret found (`secrets.md`) and a boss beaten on floors 3, 6 and 9 give something at once:
  - Everybody who stands is healed to the full. The downed are helped up as ever.
  - A chest with the name of the hero whose gear is weakest: the lowest sum of the three, then the lowest single piece, then the slot; pieces that already lie there for somebody count. Up to four heroes: one chest, up to seven: two, more: three, each for another hero. They stand side by side, closer where there is a wall, never behind one. Heroes nobody steers get none.
  - It stays shut for a second, for everybody to read the name. Then only that hero opens it, by walking up to it (40). Their weakest piece becomes one better, for good; with everything legendary it is 50 gold for the pot.
  - Nothing is lost: what is still shut when the party leaves the floor, or when a run is saved, is had all the same. If its hero leaves the game, the name changes to whoever needs it most then; with nobody else there it is opened for them on the way out, and they have it when they come back.
  - Over the chest stands "For Anna", for Anna herself "For you", and never why. All see it, also those whose name is not on it. One's own is a golden dot on the map (`chestView.ts`). The chest is a rendered one with a brass name plate, shut and open, in the look of each place (`tools/blender/named.py`).
- **Traps.** Half of the chambers have one plate. It is unseen until a hero treads on it: a red outline blinks for 0.6 s, then spikes come up and take 20 health from those still on it. Enemies do not set them off.
- **Seeing traps** marked in yellow before they go off is an ability of one character class. No class has it yet; `?scout` in the address previews it in the dev server.
