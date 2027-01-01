"""What can be rendered: the game's pictures (manifest.json) and those that still wait for the game
to load them (waiting.json). Read by tools/blender/render.py and infra/aws/render.py. pack.py and the
atlas tests know only the manifest, so a waiting entry goes there together with the game's wiring."""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def renderable():
    entries = []
    for name in ("manifest.json", "waiting.json"):
        with open(os.path.join(HERE, name), encoding="utf-8") as file:
            entries += json.load(file)["assets"]
    twice = {e["id"] for e in entries if sum(e["id"] == other["id"] for other in entries) > 1}
    if twice:
        raise SystemExit(f"listed twice in tools/art: {', '.join(sorted(twice))}")
    return entries
