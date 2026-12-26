"""The things of the quests (docs/specs/quests.md), in one look: old stone of the crypt, rusted wrought
iron, and brass where there is something to do. cage.py has the cage of Free the Fifty, gates.py the
Sealed Doors, their locks and key, and the winch."""
include("cage.py")
include("gates.py")


def render_entry(entry, out, only):
    render_gates(out, only)
    render_cages(out, only)
