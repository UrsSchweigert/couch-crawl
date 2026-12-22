"""Headless Blender: builds isometric tiles, props and a rigged-by-hierarchy hero from
primitives and renders each as a sprite with several passes.

Run: blender -b --factory-startup -P gen.py -- <tile_width_px>
Output: out/<W>/<name>_{b,a,n,s}.png  (beauty, albedo, normal, shadow) + meta.json
"""
import bpy, bmesh, sys, os, math, json, random
from mathutils import Vector, Matrix

W = int(sys.argv[sys.argv.index("--") + 1])
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out", str(W))
os.makedirs(OUT, exist_ok=True)
HIRES = W >= 128
SQ2 = math.sqrt(2)
ELEV = math.radians(30)  # 2:1 dimetric
ANCHOR_OFF = round(0.2756 * W)  # origin sits this many px below the canvas centre
AIM_Z = ANCHOR_OFF * SQ2 / (math.cos(ELEV) * W)

# ---------------------------------------------------------------- scene set-up
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.render.resolution_x = 2 * W
scene.render.resolution_y = 2 * W
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.dither_intensity = 0
scene.view_settings.view_transform = "Standard"
scene.cycles.max_bounces = 3
scene.render.threads_mode = "FIXED"
scene.render.threads = 3

cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = 2 * SQ2
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
d = Vector((math.cos(ELEV) / SQ2, -math.cos(ELEV) / SQ2, math.sin(ELEV)))
target = Vector((0, 0, AIM_Z))
cam.location = target + d * 20
cam.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
scene.camera = cam

sun_data = bpy.data.lights.new("sun", "SUN")
sun_data.energy = 3.2
sun_data.color = (1.0, 0.95, 0.86)
sun_data.angle = 0.25 if HIRES else 0.02
sun = bpy.data.objects.new("sun", sun_data)
scene.collection.objects.link(sun)
sun.rotation_euler = Vector((0.25, -1.4, 1.25)).to_track_quat("Z", "Y").to_euler()

world = bpy.data.worlds.new("w")
try:
    world.use_nodes = True
except Exception:
    pass
scene.world = world
bg = world.node_tree.nodes["Background"]


def set_world(color, strength):
    bg.inputs[0].default_value = (*color, 1)
    bg.inputs[1].default_value = strength


# normal-pass material: world normal remapped to a "top-down" basis
# (R = screen right on the ground, G = away from the viewer on the ground, B = up)
nm = bpy.data.materials.new("normal")
try:
    nm.use_nodes = True
except Exception:
    pass
nt = nm.node_tree
nt.nodes.clear()
geo = nt.nodes.new("ShaderNodeNewGeometry")
comb = nt.nodes.new("ShaderNodeCombineXYZ")
for i, axis in enumerate([(0.7071, 0.7071, 0), (-0.7071, 0.7071, 0), (0, 0, 1)]):
    dot = nt.nodes.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    dot.inputs[1].default_value = axis
    nt.links.new(geo.outputs["Normal"], dot.inputs[0])
    nt.links.new(dot.outputs["Value"], comb.inputs[i])
mad = nt.nodes.new("ShaderNodeVectorMath")
mad.operation = "MULTIPLY_ADD"
mad.inputs[1].default_value = (0.5, 0.5, 0.5)
mad.inputs[2].default_value = (0.5, 0.5, 0.5)
nt.links.new(comb.outputs[0], mad.inputs[0])
emi = nt.nodes.new("ShaderNodeEmission")
nt.links.new(mad.outputs[0], emi.inputs[0])
outn = nt.nodes.new("ShaderNodeOutputMaterial")
nt.links.new(emi.outputs[0], outn.inputs[0])

# shadow catcher
pm = bpy.data.meshes.new("catcher")
bmc = bmesh.new()
bmesh.ops.create_grid(bmc, x_segments=1, y_segments=1, size=4)
bmc.to_mesh(pm)
bmc.free()
catcher = bpy.data.objects.new("catcher", pm)
scene.collection.objects.link(catcher)
catcher.is_shadow_catcher = True
catcher.hide_render = True

# ---------------------------------------------------------------- builders
_mats = {}
objs = []


def mat(color, emit=0.0, rough=0.85, metal=0.0):
    key = (tuple(round(c, 3) for c in color), emit, rough, metal)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new("m")
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    _mats[key] = m
    return m


def _finish(bm, name, material, loc, rot, parent, smooth):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    me.materials.append(material)
    o = bpy.data.objects.new(name, me)
    o.location = loc
    o.rotation_euler = rot
    if parent:
        o.parent = parent
    scene.collection.objects.link(o)
    objs.append(o)
    return o


def box(size, loc, color, bevel=0.0, rot=(0, 0, 0), parent=None, **mk):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
    return _finish(bm, "box", mat(color, **mk), loc, rot, parent, False)


def cone(r1, r2, h, loc, color, seg=20, rot=(0, 0, 0), parent=None, **mk):
    """Truncated cone standing on z=loc.z."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=max(r1, 1e-4),
                          radius2=max(r2, 1e-4), depth=h)
    bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    o = _finish(bm, "cone", mat(color, **mk), loc, rot, parent, False)
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o


def ball(r, loc, color, scale=(1, 1, 1), parent=None, **mk):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return _finish(bm, "ball", mat(color, **mk), loc, (0, 0, 0), parent, True)


def empty(loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new("e", None)
    o.location = loc
    if parent:
        o.parent = parent
    scene.collection.objects.link(o)
    objs.append(o)
    return o


def jit(rng, c, lo=0.88, hi=1.1):
    k = rng.uniform(lo, hi)
    return tuple(min(1, x * k) for x in c)


def floor(seed):
    rng = random.Random(seed)
    box((1.02, 1.02, 0.06), (0, 0, -0.065), (0.07, 0.07, 0.10))
    gap = 0.03
    rows = rng.choice([2, 3, 3])
    ys = [-0.5] + sorted(-0.5 + (i + rng.uniform(-0.18, 0.18)) / rows for i in range(1, rows)) + [0.5]
    for r in range(rows):
        cols = rng.choice([1, 2, 2, 3])
        xs = [-0.5] + sorted(-0.5 + (i + rng.uniform(-0.2, 0.2)) / cols for i in range(1, cols)) + [0.5]
        for c in range(cols):
            sx, sy = xs[c + 1] - xs[c] - gap, ys[r + 1] - ys[r] - gap
            base = (0.22, 0.27, 0.36) if rng.random() > 0.15 else (0.27, 0.25, 0.30)
            box((sx, sy, 0.08), ((xs[c] + xs[c + 1]) / 2, (ys[r] + ys[r + 1]) / 2, -0.04 - rng.uniform(0, 0.012)),
                jit(rng, base), bevel=0.018)


def wall(seed=1):
    rng = random.Random(seed)
    ch, n = 0.3, 4
    box((0.95, 0.95, ch * n - 0.02), (0, 0, ch * n / 2 - 0.01), (0.06, 0.05, 0.07))
    g = 0.022
    for i in range(n):
        z = ch * i + ch / 2
        for k in (-0.25, 0.25):
            col = jit(rng, (0.52, 0.40, 0.30))
            if i % 2 == 0:
                box((1 - g, 0.5 - g, ch - g), (0, k, z), col, bevel=0.03)
            else:
                box((0.5 - g, 1 - g, ch - g), (k, 0, z), col, bevel=0.03)
    box((1.0, 1.0, 0.05), (0, 0, ch * n + 0.015), (0.40, 0.31, 0.25), bevel=0.02)


def barrel():
    wood, iron = (0.42, 0.25, 0.12), (0.18, 0.18, 0.2)
    cone(0.17, 0.215, 0.16, (0, 0, 0), wood)
    cone(0.215, 0.215, 0.12, (0, 0, 0.16), wood)
    cone(0.215, 0.17, 0.16, (0, 0, 0.28), wood)
    cone(0.15, 0.15, 0.01, (0, 0, 0.435), (0.30, 0.18, 0.09))
    for z in (0.08, 0.33):
        cone(0.205, 0.205, 0.035, (0, 0, z), iron, metal=0.6, rough=0.5)


def crate():
    s, t = 0.46, 0.06
    box((s - 0.04, s - 0.04, s - 0.04), (0, 0, s / 2), (0.36, 0.24, 0.13))
    lt = (0.55, 0.39, 0.22)
    h = s / 2 - t / 2
    for a in (-h, h):
        for b in (-h, h):
            box((t, t, s), (a, b, s / 2), lt, bevel=0.008)
            box((s, t, t), (0, a, s / 2 + b), lt, bevel=0.008)
            box((t, s, t), (a, 0, s / 2 + b), lt, bevel=0.008)


def chest():
    wood, gold = (0.40, 0.22, 0.10), (0.95, 0.72, 0.20)
    box((0.56, 0.36, 0.24), (0, 0, 0.12), wood, bevel=0.015)
    box((0.58, 0.38, 0.13), (0, 0, 0.30), (0.46, 0.26, 0.12), bevel=0.05)
    for x in (-0.18, 0.18):
        box((0.06, 0.40, 0.385), (x, 0, 0.185), gold, bevel=0.01, metal=0.8, rough=0.35)
    box((0.08, 0.03, 0.09), (0, -0.19, 0.22), gold, metal=0.8, rough=0.35)
    box((0.08, 0.03, 0.09), (0.29, 0, 0.22), gold, rot=(0, 0, math.pi / 2), metal=0.8, rough=0.35)


def brazier():
    stone, iron = (0.36, 0.35, 0.38), (0.12, 0.12, 0.14)
    cone(0.20, 0.16, 0.06, (0, 0, 0), stone, seg=8)
    cone(0.10, 0.07, 0.36, (0, 0, 0.06), stone, seg=8)
    cone(0.09, 0.22, 0.13, (0, 0, 0.42), iron, seg=12, metal=0.7, rough=0.5)
    ball(0.17, (0, 0, 0.55), (1.0, 0.35, 0.05), scale=(1, 1, 0.35), emit=1.6)
    cone(0.12, 0.0, 0.32, (0, 0, 0.56), (1.0, 0.45, 0.05), seg=10, emit=2.0)
    cone(0.07, 0.0, 0.22, (0.02, -0.02, 0.58), (1.0, 0.85, 0.3), seg=10, emit=3.0)


def slime(squash=1.0):
    root = empty()
    root.rotation_euler = (0, 0, math.radians(45))
    g = (0.25, 0.75, 0.30)
    ball(0.30, (0, 0, 0.21 * squash), g, scale=(1 / math.sqrt(squash), 1 / math.sqrt(squash), 0.72 * squash),
         parent=root, rough=0.25)
    for x in (-0.11, 0.11):
        ball(0.07, (x, -0.22, 0.27 * squash), (0.95, 0.95, 0.9), parent=root, rough=0.3)
        ball(0.035, (x, -0.275, 0.27 * squash), (0.05, 0.05, 0.08), parent=root, rough=0.3)


TEAM = {"blue": (0.10, 0.35, 0.90), "red": (0.85, 0.15, 0.12), "yellow": (0.95, 0.72, 0.10),
        "purple": (0.55, 0.22, 0.80)}


def hero(direction=0, color="blue", pose="walk", frame=0):
    """Chibi knight. Local facing is -Y. Limbs hang from pivot empties; a pose is a set of
    pivot rotations, so every direction and frame is the same model."""
    team = TEAM[color]
    skin, steel, dark, leather = (0.90, 0.66, 0.50), (0.62, 0.65, 0.72), (0.13, 0.12, 0.16), (0.30, 0.18, 0.10)
    ph = 2 * math.pi * frame / 4
    swing = math.sin(ph) * math.radians(38) if pose == "walk" else 0
    bob = abs(math.cos(ph)) * 0.025 if pose == "walk" else 0
    root = empty()
    root.rotation_euler = (0, 0, math.radians(45 + 45 * direction))
    body = empty((0, 0, bob), root)
    if pose == "attack":
        body.rotation_euler = (math.radians([-8, 6, 14][frame]), 0, math.radians([25, 0, -25][frame]))
    # legs
    for side, sgn in ((-1, 1), (1, -1)):
        piv = empty((0.085 * side, 0, 0.30), root)
        piv.rotation_euler = (swing * sgn, 0, 0)
        box((0.12, 0.13, 0.20), (0, 0, -0.10), dark, bevel=0.02, parent=piv)
        box((0.13, 0.19, 0.11), (0, -0.025, -0.245), leather, bevel=0.03, parent=piv)
    # torso, belt, head
    box((0.32, 0.21, 0.28), (0, 0, 0.44), team, bevel=0.05, parent=body)
    box((0.33, 0.22, 0.05), (0, 0, 0.33), leather, bevel=0.01, parent=body)
    box((0.10, 0.03, 0.06), (0, -0.105, 0.33), (0.95, 0.72, 0.20), parent=body, metal=0.8, rough=0.4)
    ball(0.185, (0, 0, 0.76), skin, parent=body)
    ball(0.20, (0, 0.035, 0.80), steel, scale=(1, 1, 0.92), parent=body, metal=0.7, rough=0.35)
    box((0.05, 0.10, 0.10), (0, -0.02, 0.985), team, bevel=0.02, parent=body)  # crest
    for x in (-0.07, 0.07):
        box((0.035, 0.02, 0.05), (x, -0.178, 0.74), dark, parent=body)
    # arms: right holds the sword, left the shield
    ra = empty((0.20, 0, 0.55), body)
    la = empty((-0.20, 0, 0.55), body)
    if pose == "attack":
        ra.rotation_euler = (math.radians([150, 70, 5][frame]), 0, 0)
        la.rotation_euler = (math.radians(20), 0, 0)
    else:
        ra.rotation_euler = (-swing * 0.6 + math.radians(15), 0, 0)
        la.rotation_euler = (swing * 0.6 + math.radians(10), 0, 0)
    for piv in (ra, la):
        box((0.09, 0.10, 0.16), (0, 0, -0.06), team, bevel=0.03, parent=piv)
        box((0.085, 0.09, 0.10), (0, 0, -0.18), skin, bevel=0.03, parent=piv)
    box((0.035, 0.40, 0.07), (0, -0.27, -0.20), (0.82, 0.85, 0.92), bevel=0.01, parent=ra, metal=0.9, rough=0.25)
    box((0.05, 0.04, 0.17), (0, -0.07, -0.20), (0.95, 0.72, 0.20), parent=ra, metal=0.8, rough=0.4)
    sh = empty((-0.065, -0.03, -0.13), la)
    sh.rotation_euler = (0, math.radians(90), 0)
    cone(0.19, 0.19, 0.03, (0, 0, 0), steel, seg=16, parent=sh, metal=0.7, rough=0.35)
    cone(0.155, 0.13, 0.025, (0, 0, -0.022), team, seg=16, parent=sh)
    cone(0.05, 0.02, 0.03, (0, 0, -0.045), (0.95, 0.72, 0.20), seg=10, parent=sh, metal=0.8, rough=0.4)


# ---------------------------------------------------------------- render
def clear():
    global objs
    meshes = [o.data for o in objs if o.data]
    bpy.data.batch_remove(objs)
    bpy.data.batch_remove(meshes)
    objs = []


def shot(path, samples, aa, denoise=False):
    scene.cycles.samples = samples
    scene.cycles.filter_width = 1.5 if aa else 0.01
    scene.cycles.use_denoising = denoise
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def render(name, upright):
    vl = bpy.context.view_layer
    p = os.path.join(OUT, name)
    # beauty: sun + sky
    sun.hide_render = False
    set_world((0.55, 0.65, 0.95), 0.45)
    scene.view_settings.view_transform = "Standard"
    shot(p + "_b.png", 128 if HIRES else 48, HIRES, HIRES)
    # albedo with ambient occlusion: uniform white sky only
    sun.hide_render = True
    set_world((1, 1, 1), 1.0)
    shot(p + "_a.png", 128 if HIRES else 48, HIRES, HIRES)
    # normals
    vl.material_override = nm
    scene.view_settings.view_transform = "Raw"
    shot(p + "_n.png", 16 if HIRES else 1, HIRES)
    vl.material_override = None
    scene.view_settings.view_transform = "Standard"
    # shadow only
    if False:
        sun.hide_render = False
        set_world((0.55, 0.65, 0.95), 0.45)
        catcher.hide_render = False
        for o in objs:
            o.visible_camera = False
        shot(p + "_s.png", 96, True, True)
        catcher.hide_render = True


def mushroom():
    for x, y, k in ((0.0, 0.0, 1.0), (0.16, -0.1, 0.7), (-0.13, 0.12, 0.8), (0.05, 0.2, 0.55)):
        cone(0.028 * k, 0.02 * k, 0.13 * k, (x, y, 0), (0.85, 0.85, 0.75), seg=8)
        ball(0.075 * k, (x, y, 0.13 * k), (0.15, 0.85, 1.0), scale=(1, 1, 0.6), emit=1.8)


def fern(sway):
    rng = random.Random(5)
    for i in range(9):
        az = i * 2 * math.pi / 9 + rng.uniform(-0.2, 0.2)
        tilt = math.radians(rng.uniform(25, 50) + sway * 7)
        cone(0.035, 0.0, rng.uniform(0.25, 0.4), (0, 0, 0), jit(rng, (0.16, 0.50, 0.20)), seg=5, rot=(tilt, 0, az + sway * 0.06))
    cone(0.03, 0.0, 0.3, (0, 0, 0), (0.22, 0.6, 0.25), seg=5, rot=(math.radians(sway * 5), 0, 0))


def rat(f):
    root = empty()
    root.rotation_euler = (0, 0, math.radians(180))
    fur = (0.33, 0.27, 0.24)
    ball(0.075, (0, 0, 0.07 + 0.008 * f), fur, scale=(0.85, 1.6, 0.85), parent=root)
    ball(0.05, (0, -0.14, 0.075), fur, scale=(0.9, 1.2, 0.9), parent=root)
    ball(0.016, (0, -0.2, 0.07), (0.9, 0.5, 0.55), parent=root)
    for x in (-0.035, 0.035):
        ball(0.025, (x, -0.11, 0.12), (0.8, 0.55, 0.55), scale=(1, 0.4, 1), parent=root)
    cone(0.012, 0.002, 0.2, (0, 0.1, 0.05), (0.8, 0.55, 0.55), seg=6, rot=(math.radians(-80 + 15 * f), 0, 0), parent=root)


HIRES_SHADOW_SKIP = True
jobs = [("mushroom", True, mushroom), ("rat0", True, lambda: rat(0)), ("rat1", True, lambda: rat(1))]
jobs += [(f"fern{i}", True, lambda i=i: fern(i - 1)) for i in range(3)]

only = os.environ.get("ONLY")
for name, upright, build in jobs:
    if only and not name.startswith(only):
        continue
    clear()
    build()
    render(name, upright)

pass  # json.dump({"W": W, "canvas": 2 * W, "anchor": [W, W + ANCHOR_OFF]}, open(os.path.join(OUT, "meta.json"), "w"))
print("DONE", W)
