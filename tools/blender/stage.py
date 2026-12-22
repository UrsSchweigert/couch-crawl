"""The shared stage of every render: camera, lights, materials and builders (study/gen.py with
the stonework of stonework.py), and the two or three pictures taken of each sprite. render.py
runs this and the scripts of the manifest in one namespace, so it needs `--  160` on the
command line: the width of a floor tile in pixels."""
import os

HERE = os.path.dirname(os.path.abspath(globals().get("STAGE_FILE", "tools/blender/stage.py")))


def include(name):
    path = os.path.join(HERE, name)
    exec(compile(open(path).read(), path, "exec"), globals())


# Camera, materials and builders of the art study; its own render jobs are left out.
_source = open(os.path.join(HERE, "study", "gen.py")).read()
exec(compile(_source.split("\njobs = [")[0], "gen.py", "exec"), globals())
include("stonework.py")

# The graphics chip where there is one: several times faster.
_prefs = bpy.context.preferences.addons["cycles"].preferences
try:
    _prefs.compute_device_type = "METAL"
    _prefs.get_devices()
    for _device in _prefs.devices:
        _device.use = _device.type == "METAL"
    scene.cycles.device = "GPU"
except TypeError:
    pass
scene.render.use_persistent_data = True
sun.hide_render = True
set_world((1, 1, 1), 1.0)


def colour_shot(path, samples=96):
    scene.view_settings.view_transform = "Standard"
    bpy.context.view_layer.material_override = None
    shot(path, samples, True, True)


def normal_shot(path, samples=16):
    scene.view_settings.view_transform = "Raw"
    bpy.context.view_layer.material_override = nm
    shot(path, samples, True)
    bpy.context.view_layer.material_override = None
    scene.view_settings.view_transform = "Standard"
