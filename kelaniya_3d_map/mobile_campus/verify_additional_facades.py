"""Checks for the four additional photo-reference building changes (Blender)."""
import bpy,json,hashlib,os
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parent
targets={'Repo_pavilion','Repo_base-canteen','Repo_A4','Repo_A8'}
def hash_mesh(ob):return hashlib.sha256(repr(([(tuple(v.co)) for v in ob.data.vertices],[tuple(p.vertices) for p in ob.data.polygons])).encode()).hexdigest()
def xy_bounds(ob):return [(round(min(v.co[i] for v in ob.data.vertices),4),round(max(v.co[i] for v in ob.data.vertices),4)) for i in [0,1]]
bpy.ops.wm.open_mainfile(filepath=str(root/'kelaniya_science_mobile_before_pavilion_A4_A8.blend'))
oldbounds={name:xy_bounds(bpy.data.objects[name]) for name in targets}
others={ob.name:hash_mesh(ob) for ob in bpy.data.objects if ob.type=='MESH' and ob.name.startswith('Repo_') and ob.name not in targets}
terraces={ob.name:hash_mesh(ob) for ob in bpy.data.collections['06_Lowered_field_and_terraces'].objects if ob.type=='MESH'}
bpy.ops.wm.open_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'))
for name in targets:assert xy_bounds(bpy.data.objects[name])==oldbounds[name],name
for name,h in [('Repo_base-canteen',6.38),('Repo_A4',9.48),('Repo_A8',21.88)]:assert abs(max(v.co.z for v in bpy.data.objects[name].data.vertices)-h)<.001,name
assert {name:hash_mesh(bpy.data.objects[name]) for name in others}==others
assert {name:hash_mesh(bpy.data.objects[name]) for name in terraces}==terraces
assert not any('Shared • plaster' in m.name for m in bpy.data.objects['Repo_pavilion'].data.materials)
image=bpy.data.images.get('additional_building_facades.jpg');assert image and tuple(image.size)==(2048,1024) and image.packed_file and len(image.pixels)>0
scene=bpy.context.scene;hit,loc,*_=scene.ray_cast(bpy.context.evaluated_depsgraph_get(),Vector((40,-50,100)),Vector((0,0,-1)));assert hit and abs(loc.z+2.72)<.01
checks={'passed':True,'four_ground_footprints_preserved':True,'all_other_building_shells_unchanged':True,'terraces_unchanged':True,'field_level_unchanged':True,'estimated_new_heights_verified':True,'pavilion_generic_glazed_walls_removed':True,'atlas_packed_and_readable':True}
(root/'additional_facade_validation.json').write_text(json.dumps(checks,indent=2));print('ADDITIONAL_REFERENCE_CHECKS',json.dumps(checks),flush=True);os._exit(0)
