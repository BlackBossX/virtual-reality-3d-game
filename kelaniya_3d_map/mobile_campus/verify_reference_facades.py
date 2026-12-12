"""Blender asset checks for the photo-reference facade revision."""
import bpy,json,hashlib,os
from pathlib import Path
ROOT=Path(__file__).resolve().parent
TARGETS={'Repo_auditorium','Repo_b1-building','Repo_dharmaloka','Repo_new-building','Repo_A7'}
def mesh_hash(ob):
    return hashlib.sha256(repr(([(tuple(v.co)) for v in ob.data.vertices],[tuple(p.vertices) for p in ob.data.polygons])).encode()).hexdigest()
def bounds(ob):
    return [(round(min(v.co[i] for v in ob.data.vertices),4),round(max(v.co[i] for v in ob.data.vertices),4)) for i in range(3)]
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_science_mobile_before_reference_facades.blend'))
before_bounds={name:bounds(bpy.data.objects[name]) for name in TARGETS}
others={o.name:mesh_hash(o) for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('Repo_') and o.name not in TARGETS}
terraces={o.name:mesh_hash(o) for o in bpy.data.collections['06_Lowered_field_and_terraces'].objects if o.type=='MESH'}
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'))
checks={}
for name in TARGETS:
    ob=bpy.data.objects[name]
    assert bounds(ob)==before_bounds[name],(name,bounds(ob),before_bounds[name])
    assert ob.data.materials[0].name.startswith('Reference'),name
    uv=ob.data.uv_layers.active
    for p in ob.data.polygons:
        if p.material_index==0:
            assert all(0<=uv.data[li].uv.x<=1 and 0<=uv.data[li].uv.y<=1 for li in p.loop_indices)
    checks[name]={'body_bounds_unchanged':True,'reference_atlas_mapped':True,'style':ob['facade_style']}
assert {name:mesh_hash(bpy.data.objects[name]) for name in others}==others
assert {name:mesh_hash(bpy.data.objects[name]) for name in terraces}==terraces
atlas=bpy.data.images.get('reference_building_facades.jpg');assert atlas is not None and list(atlas.size)==[2048,1024] and len(atlas.pixels)>0 and atlas.packed_file
checks['other_buildings_unchanged']=True;checks['terraces_and_field_geometry_unchanged']=True;checks['atlas_packed_and_readable']=True
(ROOT/'reference_facade_validation.json').write_text(json.dumps(checks,indent=2))
print('REFERENCE_FACADE_CHECKS',json.dumps(checks),flush=True)
os._exit(0)
