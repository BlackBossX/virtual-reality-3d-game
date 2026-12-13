"""Blender checks for photo landmarks, valid geometry and repeatable generation."""
import bpy,json,math,os,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent;sys.path.insert(0,str(ROOT))
from refine_photo_landmarks import apply_scene,triangle_count,signature,COLLECTION,BUDGET
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'))
scene=bpy.context.scene;collection=bpy.data.collections[COLLECTION]
protected={ob.name:signature(ob) for ob in scene.objects if ob.type=='MESH' and ob.name not in collection.objects}
triangles=triangle_count();objects=len(collection.objects);images=set(bpy.data.images.keys())
info=apply_scene(ROOT)
assert info['added_triangles']<=BUDGET and triangle_count()==triangles
assert len(bpy.data.collections[COLLECTION].objects)==objects
assert set(bpy.data.images.keys())==images
assert all(signature(bpy.data.objects[name])==digest for name,digest in protected.items())
assert info['features']['office_violet_columns']==5 and info['features']['new_avenue_palms']==4
assert info['features']['a7_spreading_tree'] and info['features']['flags_added']==0
assert info['total_triangles']+5850<121000
for ob in bpy.data.collections[COLLECTION].objects:
 assert ob.type=='MESH' and ob.data.uv_layers.active
 assert all(math.isfinite(c) for v in ob.data.vertices for c in v.co)
 assert all(p.area>1e-9 and abs(p.normal.length-1)<1e-3 for p in ob.data.polygons),ob.name
 assert ob['photo_reference_detail']
 if ob.get('mobile_detail'):assert 25<=ob['detail_distance_m']<=75
checks={'passed':True,'generation_is_repeatable':True,'original_shells_roads_and_terraces_unchanged':True,'valid_geometry_uvs_and_normals':True,'same_texture_set_on_reapply':True,'photo_pass_within_19k_triangle_budget':True,'campus_with_signs_under_121k_triangles':True,'no_flags_added':True,'phone_fps_tested':False}
report=json.loads((ROOT/'photo_landmarks_validation.json').read_text());report['checks']=checks;(ROOT/'photo_landmarks_validation.json').write_text(json.dumps(report,indent=2)+'\n')
print('PHOTO_CHECKS',json.dumps(checks),flush=True);os._exit(0)
