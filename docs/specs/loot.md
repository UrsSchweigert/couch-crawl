# Barrels, crates, drops and traps (M1-11b)

Asked for by the owner on 2026-12-22. Numbers are in `packages/sim/src/constants.ts`.

- **Containers.** Up to three barrels or crates stand along the walls of a chamber. A Swing or a damaging skill breaks them; so does clicking one. They do not block movement.
- **Drops.** 30% gold (5 to 20, shared by the party, kept from floor to floor), 20% a potion (heals on pickup, waits for somebody hurt), 10% an item (only counted until there is a loot system), else nothing. Walk over a drop to take it.
- **Traps.** Half of the chambers have one plate. It is unseen until a hero treads on it: a red outline blinks for 0.6 s, then spikes come up and take 20 health from those still on it. Enemies do not set them off.
- **Wipe.** The floor starts again with everything whole, and gold and items go back to what the party had on arriving.
- **Seeing traps** marked in yellow before they go off is an ability of one character class. That class is not built yet (only the Warrior exists); `?scout` in the address previews it in the dev server.
