"""Verify that low planting and garden edging do not overlap the asphalt."""
import bpy,os,json
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parent
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'))
road=bpy.data.objects['Ground_and_paths__Asphalt'];bvh=BVHTree.FromObject(road,bpy.context.evaluated_depsgraph_get())
regions={'Thalweta_underplanting','Thalweta_underplanting_canopy','Thalweta_planting_edges','A7_planting','A7_planting_canopy','A7_curved_planter','Office_garden_underplanting','Office_garden_underplanting_canopy'}
count=0;meshes=0
for ob in bpy.data.objects:
 if ob.type!='MESH' or ob.get('reference_region') not in regions:continue
 meshes+=1;seen=set()
 for vertex in ob.data.vertices:
  p=ob.matrix_world@vertex.co;key=(round(p.x,5),round(p.y,5))
  if key in seen:continue
  seen.add(key);count+=1
  hit=bvh.ray_cast(Vector((p.x,p.y,3)),Vector((0,0,-1)),20)[0]
  assert hit is None,('Planting or garden edging crosses asphalt',ob.name,key)
assert count>0 and meshes>0
result={'passed':True,'planting_meshes_checked':meshes,'projected_vertex_checks':count,'garden_edging_clear_of_asphalt':True,'low_plants_clear_of_asphalt':True}
(ROOT/'road_planting_validation.json').write_text(json.dumps(result,indent=2)+'\n')
print('ROAD_PLANTING_CHECKS',json.dumps(result),flush=True);os._exit(0)
