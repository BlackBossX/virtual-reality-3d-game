"""Build the outdoor music stage on the lawn in front of the New IT Centre."""
import json
import math
from pathlib import Path

import bpy
from mathutils import Vector


NAME = 'New IT Centre Music Stage'
CENTER = (-76, 0)
INK = (0.026, 0.035, 0.055, 1)
TEAL = (0.025, 0.32, 0.30, 1)
GOLD = (0.94, 0.49, 0.12, 1)
CREAM = (0.88, 0.79, 0.62, 1)
WOOD = (0.39, 0.21, 0.105, 1)


def apply_scene():
    old = bpy.data.objects.get(NAME)
    if old:
        mesh = old.data
        bpy.data.objects.remove(old, do_unlink=True)
        bpy.data.meshes.remove(mesh)
    scene = bpy.context.scene
    depsgraph = bpy.context.evaluated_depsgraph_get()
    stage_samples = [(CENTER[0] + x / 2, CENTER[1] + y / 2)
                     for x in range(-5, 6) for y in range(-9, 10)]
    audience_samples = [(CENTER[0] + x, CENTER[1] + y)
                        for x in range(3, 10) for y in range(-4, 5)]
    for x, y in stage_samples + audience_samples:
        hit, point, _, _, obj, _ = scene.ray_cast(
            depsgraph, Vector((x, y, 80)), Vector((0, 0, -1)))
        if not hit or not obj.name.startswith('Campus_ground') or abs(point.z) > 0.04:
            raise ValueError(f'Music stage clearing obstructed at {(x, y)}')

    vertices, faces, colors = [], [], []

    def prism(outline, bottom, top, color):
        start = len(vertices)
        count = len(outline)
        vertices.extend((CENTER[0] - x, CENTER[1] - y, z)
                        for z in (bottom, top) for x, y in outline)
        rings = [list(reversed(range(count))), list(range(count, 2 * count))]
        for i in range(count):
            j = (i + 1) % count
            rings.append((i, j, j + count, i + count))
        faces.extend(tuple(start + i for i in face) for face in rings)
        colors.extend([color] * len(rings))

    def box(x, y, z, depth, width, height, color):
        a, b = depth / 2, width / 2
        prism([(x-a, y-b), (x+a, y-b), (x+a, y+b), (x-a, y+b)], z, z+height, color)

    def drum(x, y, z, radius, height, color):
        outline = [(x + radius * math.cos(i * math.tau / 10),
                    y + radius * math.sin(i * math.tau / 10)) for i in range(10)]
        prism(outline, z, z + height, color)

    # The audience approaches from the east. Two low steps lead to the deck.
    box(0, 0, -0.03, 4.2, 8, 0.53, INK)
    box(0, 0, 0.50, 4.2, 8, 0.08, WOOD)
    box(-2.28, 0, -0.02, 0.36, 2.6, 0.22, WOOD)
    box(-2.19, 0, 0.20, 0.18, 2.6, 0.19, WOOD)
    for x in (-1.8, 1.8):
        for y in (-3.75, 3.75):
            box(x, y, 0.58, 0.16, 0.16, 3.05, INK)
    box(0, 0, 3.63, 4.65, 8.45, 0.22, TEAL)
    box(-2.33, 0, 3.49, 0.08, 8.45, 0.14, GOLD)
    box(1.81, 0, 0.58, 0.09, 7.3, 3.05, TEAL)
    for y in (-2.9, -2.55, 2.55, 2.9):
        box(1.74, y, 0.75, 0.05, 0.13, 2.68, GOLD)
    for y in (-3.15, 3.15):
        box(-1.4, y, 0.58, 0.62, 0.7, 1.12, INK)
        box(-1.72, y, 0.69, 0.03, 0.54, 0.86, TEAL)
        box(-1.25, y / 3, 0.58, 0.055, 0.055, 1.37, INK)
        box(-1.29, y / 3, 1.95, 0.22, 0.09, 0.08, GOLD)
    drum(0.65, 0, 0.58, 0.39, 0.52, GOLD)
    drum(0.65, 0, 1.10, 0.39, 0.045, CREAM)
    drum(0.52, -0.65, 0.58, 0.25, 0.74, TEAL)
    drum(0.52, -0.65, 1.32, 0.25, 0.045, CREAM)
    box(0.80, 0.65, 0.58, 0.055, 0.055, 0.92, INK)
    drum(0.80, 0.65, 1.50, 0.31, 0.045, GOLD)

    mesh = bpy.data.meshes.new(NAME)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    palette = mesh.color_attributes.new(name='Stage colors', type='BYTE_COLOR', domain='CORNER')
    uv = mesh.uv_layers.new()
    for face, color in zip(mesh.polygons, colors):
        for loop in face.loop_indices:
            palette.data[loop].color = color
            uv.data[loop].uv = mesh.vertices[mesh.loops[loop].vertex_index].co.xy
    material = bpy.data.materials.get(NAME) or bpy.data.materials.new(NAME)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    vertex_color = nodes.get('Stage colors') or nodes.new('ShaderNodeVertexColor')
    vertex_color.name = vertex_color.layer_name = 'Stage colors'
    material.node_tree.links.new(vertex_color.outputs['Color'], nodes['Principled BSDF'].inputs['Base Color'])
    mesh.materials.append(material)
    obj = bpy.data.objects.new(NAME, mesh)
    obj['show_yaw'] = math.pi / 2
    scene.collection.objects.link(obj)
    mesh.calc_loop_triangles()
    return {'center_blender_m': [*CENTER, 0], 'faces_east': True,
            'triangles': len(mesh.loop_triangles)}


if __name__ == '__main__':
    root = Path(__file__).resolve().parent
    bpy.ops.wm.open_mainfile(filepath=str(root / 'kelaniya_science_mobile.blend'))
    stage = apply_scene()
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(root / 'kelaniya_science_mobile.blend'))
    for obj in meshes:
        obj.select_set(True)
    glb = root / 'kelaniya_science_mobile.glb'
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format='GLB', use_selection=True,
                              export_extras=True)
    report_path = root / 'scene_report.json'
    report = json.loads(report_path.read_text())
    report.update(music_stage=stage, mesh_objects=len(meshes), glb_bytes=glb.stat().st_size,
                  triangles=sum(len(obj.data.loop_triangles) for obj in meshes),
                  material_slots=sum(len(obj.data.materials) for obj in meshes))
    report_path.write_text(json.dumps(report, indent=2) + '\n')
