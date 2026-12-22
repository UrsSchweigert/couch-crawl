"""What the places share: the builders of fiends.py, a way to give them another coat of paint,
and the rendering of a figure. A place's script includes this and then defines its figures."""
include("fiends.py")

_eye = eye


def recolor(made, table):
    """Repaints parts. `table` maps a colour of fiends.py to a new one, or to None to leave the
    part out. A part matches a colour if it is that colour, lighter or darker."""
    for o in made:
        if not o.data:
            continue
        material = o.data.materials[0]
        painted_ = material.name.split(".")[0] != "m"
        if painted_:
            color = Vector(o.color[:3])
        else:
            inputs = material.node_tree.nodes["Principled BSDF"].inputs
            color = Vector(inputs["Base Color"].default_value[:3])
        for source, target in table:
            source = Vector(source)
            k = color.length / source.length
            if 0.5 < k < 1.6 and color.normalized().dot(source.normalized()) > 0.99995:
                if target is None:
                    o.hide_render = True
                else:
                    new = tuple(min(1.0, c * k) for c in target)
                    if painted_:
                        o.color = (*new, 1)
                    else:
                        o.data.materials[0] = mat(new, emit=inputs["Emission Strength"].default_value,
                                                  rough=inputs["Roughness"].default_value)
                break


def eyes_in(color):
    """From now on every eye of a base model glows in `color`."""
    global eye
    eye = lambda parent, at, r, color_=None, glow=1.8: _eye(parent, at, r, color, glow)


def figure(entry, out, only, make, pose_, loops=("walk", "charge")):
    # Kept data leaves stale copies of moved parts on the graphics chip now and then, and a
    # part that sits in its own copy renders black.
    scene.render.use_persistent_data = False
    turner = empty()
    turner.scale = (entry["scale"],) * 3
    root = empty((0, 0, 0), turner)
    model = make(root)
    for clip, count in entry["animations"].items():
        for i in range(count):
            pose_(model, clip, i / (count if clip in loops else count - 1))
            for d_ in range(entry["directions"]):
                name = f"{entry['id']}_{clip}_{d_}_{i:02d}"
                if only and not only.fullmatch(name):
                    continue
                turner.rotation_euler = (0, 0, math.radians(45 + 45 * d_))
                colour_shot(os.path.join(out, name + ".png"), entry["samples"])
                normal_shot(os.path.join(out, name + "_n.png"), 8)


def pictures(jobs, out, only, samples=64):
    """The single frames of a place: (name, builder)."""
    for name, build in jobs:
        if only and not only.fullmatch(name):
            continue
        clear()
        build()
        colour_shot(os.path.join(out, name + ".png"), samples)
        normal_shot(os.path.join(out, name + "_n.png"), 12)
