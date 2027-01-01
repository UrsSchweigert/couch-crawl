"""Iron, coke and whatever is molten, for the Old Foundry (foundry.py) and its fiends
(foundryfiends.py). What is molten is yellow and orange, never the pinkish red of a warning."""
IRONWORK = painted("ironwork", 26, None, 0.7, 1.3, 1.9, 0.45, 0.35, 0.25)
COKE = painted("coke", 12, None, 0.5, 1.4, 2.2, 0.35, 0.25, 0.15)
MOLTEN, YELLOW_HOT = (1.0, 0.23, 0.012), (1.0, 0.62, 0.13)


def _heat(n, heat):
    """The colours of cooling slag by how hot it is: black crust, brown, orange, yellow."""
    node = n.new("ShaderNodeValToRGB")
    n.put(node.inputs[0], heat)
    ramp = node.color_ramp
    steps = ((0.0, (0.020, 0.016, 0.018)), (0.30, (0.050, 0.022, 0.014)), (0.44, (0.42, 0.075, 0.006)), (0.60, MOLTEN),
             (0.80, (1.0, 0.40, 0.040)), (1.0, YELLOW_HOT))
    while len(ramp.elements) < len(steps):
        ramp.elements.new(0.5)
    for element, (at, color) in zip(ramp.elements, steps):
        element.position, element.color = at, (*color, 1)
    return node.outputs[0]


def _shine(n, color, strength=1.0):
    n.put(n.out.inputs["Base Color"], (0, 0, 0, 1))
    n.put(n.out.inputs["Emission Color"], color)
    n.put(n.out.inputs["Emission Strength"], strength)
    return n.material


def _melt_material():
    """A small surface of melt: in a ladle, a mould, behind a furnace's mouth."""
    n = Nodes("melt")
    return _shine(n, _heat(n, n.math("ADD", n.ramp(n.noise(5, 3), 0.3, 0.7, 0.56, 0.96), n.prop("cooler"))), 1.0)


MELT = _melt_material()


def melt(o, seed=1, cooler=0.0):
    o.data.materials.clear()
    o.data.materials.append(MELT)
    r = random.Random(seed)
    o["off"], o["cooler"] = [r.uniform(-40, 40) for _ in range(3)], float(-cooler)
    return o


def drop(at, r, seed=1, scale=(1, 1, 1), cooler=0.0):
    return melt(ball(r, at, MOLTEN, scale=scale), seed, cooler)
