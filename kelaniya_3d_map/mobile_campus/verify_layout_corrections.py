"""Blender checks for relocated buildings, B1 identity and both IT finishes."""
import bpy,json,hashlib,os
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parent
def snapshot(ob):
    return hashlib.sha256(repr(([(tuple(v.co)) for v in ob.data.vertices],[tuple(p.vertices) for p in ob.data.polygons],tuple(tuple(row) for row in ob.matrix_world))).encode()).hexdigest()
def bounds(ob):
    points=[ob.matrix_world@v.co for v in ob.data.vertices]
    return [(min(v[i] for v in points),max(v[i] for v in points)) for i in range(3)]
def roof_area(ob):return sum(p.area for p in ob.data.polygons if p.normal.z>.7)
bpy.ops.wm.open_mainfile(filepath=str(root/'kelaniya_science_mobile_before_layout_corrections.blend'))
before_bounds={name:bounds(bpy.data.objects[name]) for name in ['Repo_A10','Repo_base-canteen','Repo_A11','Repo_campus-block']}
before_roof=roof_area(bpy.data.objects['Repo_campus-block'])
new_building_geometry=repr(([(tuple(v.co)) for v in bpy.data.objects['Repo_new-building'].data.vertices],[tuple(p.vertices) for p in bpy.data.objects['Repo_new-building'].data.polygons]))
protected={ob.name:snapshot(ob) for ob in bpy.data.objects if ob.type=='MESH' and ob.name.startswith('Repo_') and ob.name not in before_bounds}
terraces={ob.name:snapshot(ob) for ob in bpy.data.collections['06_Lowered_field_and_terraces'].objects if ob.type=='MESH' and ob.name!='Campus_ground_with_field_cutout'}
bpy.ops.wm.open_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'));report=json.loads((root/'scene_report.json').read_text());layout=report['layout_corrections']
for name,key in [('Repo_base-canteen','canteen_translation_m'),('Repo_A10','small_hall_translation_m')]:
    after=bounds(bpy.data.objects[name]);delta=list(layout[key]);delta[2]-=report.get('route_adjustments',{}).get('canteen_lowering_m',0) if name=='Repo_base-canteen' else 0
    assert all(abs(after[i][j]-(before_bounds[name][i][j]+delta[i]))<1e-3 for i in range(3) for j in [0,1]),name
assert all(abs(layout['canteen_translation_m'][i]+layout['small_hall_translation_m'][i])<1e-6 for i in range(3))
for name,digest in protected.items():
    ob=bpy.data.objects[name]
    if name=='Repo_A8' and report.get('route_adjustments'):
        from mathutils import Matrix
        saved_matrix=ob.matrix_world.copy();delta=Vector(report['route_adjustments']['a8_translation_m'])
        ob.matrix_world=Matrix.Translation(-delta)@ob.matrix_world
        assert snapshot(ob)==digest,name
        ob.matrix_world=saved_matrix
    elif name=='Repo_new-building' and report.get('campus_identity'):
        assert repr(([(tuple(v.co)) for v in ob.data.vertices],[tuple(p.vertices) for p in ob.data.polygons]))==new_building_geometry,name
    else:assert snapshot(ob)==digest,name
assert all(snapshot(bpy.data.objects[name])==digest for name,digest in terraces.items())
assert all(abs(bounds(bpy.data.objects['Repo_A11'])[i][j]-before_bounds['Repo_A11'][i][j])<1e-4 for i in range(3) for j in [0,1])
source=bpy.data.objects['Repo_ict-center'];hall=bpy.data.objects['Repo_A11'];wing=bpy.data.objects['Repo_new-it-center'];main=bpy.data.objects['Repo_campus-block'];annex=bpy.data.objects['Repo_b1-building']
assert hall.data.materials[0]==source.data.materials[0] and wing.data.materials[0]==source.data.materials[0]
assert main.data.materials[0]==annex.data.materials[0]
assert abs(roof_area(main)+roof_area(wing)-before_roof)<.05,(roof_area(main),roof_area(wing),before_roof)
ab=bounds(main);wb=bounds(wing)
for i in range(3):
    assert abs(min(ab[i][0],wb[i][0])-before_bounds['Repo_campus-block'][i][0])<.001
    assert abs(max(ab[i][1],wb[i][1])-before_bounds['Repo_campus-block'][i][1])<.001
plane=report['new_it_center'];origin=Vector(plane['cut_origin_m']);normal=Vector(plane['cut_normal'])
assert all((wing.matrix_world@v.co-origin).dot(normal)<.002 for v in wing.data.vertices)
assert all((main.matrix_world@v.co-origin).dot(normal)>-.002 for v in main.data.vertices)
checks={'passed':True,'canteen_and_small_hall_swap_verified':True,'canteen_height_unchanged':True,'it_hall_shape_and_height_unchanged':True,'b1_main_and_original_hall_share_facade_material':True,'it_hall_and_screenshot_wing_share_ict_material':True,'main_block_and_new_it_wing_preserve_original_roof_area_and_bounds':True,'other_buildings_unchanged_except_requested_a8_translation_and_new_building_width':True,'field_and_terraces_unchanged':True}
(root/'layout_correction_validation.json').write_text(json.dumps(checks,indent=2));print('LAYOUT_CHECKS',json.dumps(checks),flush=True);os._exit(0)
