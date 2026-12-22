# Barrels, crates, drops and traps (M1-11b)

Asked for by the owner on 2026-12-22. Numbers are in `packages/sim/src/constants.ts`.

- **Containers.** Up to three barrels or crates stand along the walls of a chamber. A Swing or a damaging skill breaks them; so does clicking one. They do not block movement.
- **Drops.** 30% gold (5 to 20, shared by the party, kept from floor to floor), 20% a potion (heals on pickup, waits for somebody hurt), 10% a piece of gear for the hero who broke it, else nothing. Walk over a drop to take it.
- **Gear** (`gear.ts`, design in `run.md`). Weapon, armour and charm, common to legendary. Better is put on at once, anything else is 10 gold. A drop belongs to one hero and only they see it; it is taken within 40, or flies to them after 8 seconds or when the party leaves the floor. An elite leaves one for every hero within 480.
- **Traps.** Half of the chambers have one plate. It is unseen until a hero treads on it: a red outline blinks for 0.6 s, then spikes come up and take 20 health from those still on it. Enemies do not set them off.
- **Seeing traps** marked in yellow before they go off is an ability of one character class. No class has it yet; `?scout` in the address previews it in the dev server.
