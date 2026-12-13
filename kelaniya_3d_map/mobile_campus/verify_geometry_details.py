"""Blender regression checks for the additive mobile geometry pass."""
import bpy,sys,json,math,os
from pathlib import Path
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root))
from add_mobile_geometry_details import apply_scene,counts,fingerprint,COLLECTION,BUDGET
bpy.ops.wm.open_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'))
scene=bpy.context.scene
original={ob.name:fingerprint(ob) for ob in scene.objects if ob.type=='MESH' and ob.name not in bpy.data.collections[COLLECTION].objects}
before=counts(scene);images={image.name for image in bpy.data.images}
info=apply_scene(root)
assert before==counts(scene),'Reapplying changed counts'
assert all(fingerprint(bpy.data.objects[name])==digest for name,digest in original.items()),'Existing mesh changed'
assert images=={image.name for image in bpy.data.images},'Texture set changed'
photo_triangles=json.loads((root/'scene_report.json').read_text()).get('photo_landmarks',{}).get('added_triangles',0)
assert info['added_triangles']<=BUDGET and info['total_triangles']-photo_triangles<100000
assert all(info['features'].get(name,0)>0 for name in ['window_surrounds','door_surrounds','roof_lip_segments','bench_armrest_sets','waste_bins'])
for ob in bpy.data.collections[COLLECTION].objects:
    assert ob['mobile_detail'] and ob['detail_distance_m']==45
    assert ob.data.uv_layers.active
    assert all(math.isfinite(co) for vertex in ob.data.vertices for co in vertex.co)
    assert all(p.area>1e-9 and abs(p.normal.length-1)<1e-3 for p in ob.data.polygons)
info['checks']={'idempotence_verified':True,'original_meshes_unchanged_on_reapply':True,'texture_set_unchanged':True,'valid_normals_and_uvs':True,'all_feature_types_present':True,'base_campus_under_100k_triangles_excluding_photo_pass':True}
(root/'geometry_detail_validation.json').write_text(json.dumps(info,indent=2)+'\n')
print('GEOMETRY_CHECKS',json.dumps(info['checks']),flush=True);os._exit(0)
