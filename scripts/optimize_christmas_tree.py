"""Export the supplied Christmas tree as one atlas-backed runtime mesh.

Run with Blender in background mode and pass the source GLB after --.
"""
import sys
from pathlib import Path

import bpy
from mathutils import Vector


source = Path(sys.argv[sys.argv.index('--') + 1])
destination = Path(__file__).resolve().parents[1] / 'Assets/models/christmas-tree.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
bpy.context.view_layer.update()

for obj in meshes:
    if obj.name.startswith(('Lantern', 'Ribbon')):
        bpy.context.view_layer.objects.active = obj
        simplify = obj.modifiers.new('Small ornament geometry', 'DECIMATE')
        simplify.ratio = .055 if obj.name.startswith('Lantern') else .045
        bpy.ops.object.modifier_apply(modifier=simplify.name)
    world_matrix = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = world_matrix
    obj.select_set(True)

bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
tree = bpy.context.object
tree.name = 'Christmas tree'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
minimum = Vector(tuple(min(vertex.co[i] for vertex in tree.data.vertices) for i in range(3)))
maximum = Vector(tuple(max(vertex.co[i] for vertex in tree.data.vertices) for i in range(3)))
base = (minimum + maximum) / 2
base.z = minimum.z
for vertex in tree.data.vertices:
    vertex.co = (vertex.co - base) * (4.2 / (maximum.z - minimum.z))
tree.data.update()
tree['credit'] = 'Flimichan, Low Poly Christmas Tree, CC BY 4.0'
tree['source'] = 'https://sketchfab.com/3d-models/low-poly-christmas-tree-2b78bbb6adbc4286af8fc1d37ea0de8d'
bpy.ops.export_scene.gltf(filepath=str(destination), export_format='GLB', use_selection=True,
                          export_extras=True)
