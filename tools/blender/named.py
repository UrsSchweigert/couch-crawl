"""The chest with a name on it (docs/specs/loot.md), from a secret or a boss, shut and open, once for
each of the three places: the coffer of the hollow wall (hideaways.py) without its slime, bound in
brass, with a brass name plate on its front. The game writes the name over it."""
include("hideaways.py")

PLATE = (0.55, 0.34, 0.095)
WITCH = (1.0, 0.60, 0.20)  # what shines out of it, open: gold


def slime(*_, **__):
    """Nobody has painted a sign on this one."""
    return []


NAMED = {
    "named-crypt": Look("Crypt", "bell", (0.37, 0.275, 0.175), (0.66, 0.53, 0.36), (0.185, 0.105, 0.030), (0.05, 0.036, 0.022)),
    "named-moss": Look("Moss", "ladle", (0.25, 0.225, 0.155), (0.56, 0.40, 0.28), (0.150, 0.100, 0.034), (0.035, 0.035, 0.016)),
    "named-ice": Look("Ice", "tusk", (0.17, 0.25, 0.34), (0.50, 0.62, 0.74), (0.160, 0.105, 0.045), (0.03, 0.045, 0.075)),
}


def name_plate(at, size, turn, parent=None):
    """A plate with a raised rim, four nails and three lines too worn to read."""
    root = empty(at)
    root.rotation_euler = turn
    deep, long_, high = size
    parts = [dress(box((deep, long_, high), (0, 0, 0), PLATE, bevel=0.008), FORGED, PLATE)]
    dark = tuple(0.45 * c for c in PLATE)
    for z in (-1, 1):
        parts.append(dress(box((deep * 1.7, long_, 0.012), (0, 0, z * (high / 2 - 0.006)), PLATE, bevel=0.004), FORGED, PLATE))
    for y in (-1, 1):
        parts.append(dress(box((deep * 1.7, 0.012, high), (0, y * (long_ / 2 - 0.006), 0), PLATE, bevel=0.004), FORGED, PLATE))
        for z in (-1, 1):
            parts.append(orb(0.011, (deep * 0.8, y * (long_ / 2 - 0.028), z * (high / 2 - 0.026)), dark, FORGED, (0.6, 1, 1)))
    for k, wide in enumerate((0.52, 0.66, 0.40)):
        parts.append(box((0.004, wide * long_, 0.010), (deep / 2 + 0.001, 0, (1 - k) * high * 0.22), dark))
    for part in parts:
        part.parent = root
    if parent:
        root.parent = parent


def named(look, open_):
    coffer(look, open_)
    name_plate((0.44 / 2 + 0.030, 0, 0.175), (0.016, 0.27, 0.155), (0, 0, 0))


def render_entry(entry, out, only):
    scene.render.use_persistent_data = False
    look = NAMED[entry["id"]]
    for thing, open_ in (("", False), ("Open", True)):
        frame = f"named{look.name}{thing}"
        if only and not only.fullmatch(frame):
            continue
        clear()
        named(look, open_)
        path = os.path.join(out, frame)
        colour_shot(path + ".png", entry["samples"])
        normal_shot(path + "_n.png", 12)
