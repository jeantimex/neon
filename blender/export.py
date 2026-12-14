"""Run with blender -b blender/GoogleNeon-Phosphor.blend -P blender/export.py"""
from pathlib import Path
import bpy
from mathutils import noise

dest = Path(__file__).resolve().parents[1] / 'public' / 'lamp.glb'
bpy.ops.object.select_all(action='DESELECT')
for obj in bpy.context.scene.objects:
    if obj.type != 'MESH' or not obj.parent:
        continue
    obj.select_set(True)
    mesh = obj.data
    coating = mesh.attributes.get('Coating_mm')
    if coating is None:
        continue
    # Bake the irregular phosphor edge. The viewer adds view-dependent lighting.
    mask = mesh.attributes.new('_COATING', 'FLOAT', 'POINT')
    for v, d, out in zip(mesh.vertices, mesh.attributes['Coating_mm'].data, mask.data):
        p = v.co * 310
        variation = sum(noise.noise(p * 2**k, noise_basis='PERLIN_NEW') * .6**k for k in range(4))
        t = max(0, min(1, (d.value + 8 + variation * 2.4) / 13))
        out.value = (t**3 * (t * (6*t - 15) + 10)) ** 1.7
    for mat in list(mesh.materials)[1:]:
        # Set a portable approximation for non-Three.js GLB viewers.
        nodes = mat.node_tree.nodes
        bs = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
        bs.inputs['Emission Color'].default_value = mat.diffuse_color
        bs.inputs['Emission Strength'].default_value = 1
        output = next(n for n in nodes if n.type == 'OUTPUT_MATERIAL')
        mat.node_tree.links.new(bs.outputs[0], output.inputs[0])

bpy.ops.export_scene.gltf(filepath=str(dest), export_format='GLB', use_selection=True,
    export_attributes=True, export_texcoords=False, export_cameras=False, export_lights=False)
