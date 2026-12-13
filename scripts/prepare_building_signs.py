"""Normalize the supplied board; create one shared sign atlas. Run from repo root with Blender."""
import bpy,bmesh,os,sys,json,math
from mathutils import Vector,Matrix
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Artwork is prepared by make_sign_atlas.py using the project's Python/Pillow.
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT,'Assets/models/board.glb'))
for ob in list(bpy.data.objects):
 if ob.type!='MESH':continue
 # The duplicate flat face lies exactly on the solid board, causing z-fighting.
 if ob.name=='Cube.003':bpy.data.objects.remove(ob,do_unlink=True);continue
 world=ob.matrix_world.copy()
 for v in ob.data.vertices:
  co=world@v.co
  v.co=((co.y-2.865010)*.55,co.x*.55,(co.z-.1942847)*.55)
 ob.matrix_world=Matrix.Identity(4)
 bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free();ob.data.update()
 bpy.context.view_layer.objects.active=ob;ob.select_set(True)
 modifier=ob.modifiers.new('Mobile bevel simplification','DECIMATE');modifier.ratio=.45
 bpy.ops.object.modifier_apply(modifier=modifier.name);ob.select_set(False)
 ob.name='Board_panel' if len(ob.data.polygons)>290 else 'Board_post_'+ob.name
 # Plain backing beneath the atlas; no duplicate baked text on rear or sides.
 for mat in ob.data.materials:
  mat.use_nodes=True;nodes=mat.node_tree.nodes
  for node in list(nodes):
   if node.type=='TEX_IMAGE':nodes.remove(node)
  bs=nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.065,.085,.075,1);bs.inputs['Roughness'].default_value=.65
  mat.diffuse_color=(.065,.085,.075,1);mat.surface_render_method='DITHERED'
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'Assets/models/board-mobile.glb'),export_format='GLB',export_cameras=False,export_lights=False)
print('BOARD_NORMALIZED',flush=True)
os._exit(0)
