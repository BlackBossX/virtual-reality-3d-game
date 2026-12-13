"""Verify readable-identity assets, new layout and road/root clearance in Blender."""
import bpy,json,os,sys,math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parent;sys.path.insert(0,str(ROOT))
from campus_identity import components
from repair_campus_routes import JUNCTION_CENTER,ISLAND_RADIUS,CANTEEN_DROP
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'));scene=bpy.context.scene
road=BVHTree.FromObject(bpy.data.objects['Ground_and_paths__Asphalt'],bpy.context.evaluated_depsgraph_get())
checked=0
for ob in scene.objects:
 if ob.type!='MESH' or not (ob.name=='Trees_and_planting__Palm trunks' or ob.name.endswith('trunks__Palm trunks • tileable 512px')):continue
 for part in components(ob.data):
  vs=[ob.matrix_world@ob.data.vertices[i].co for i in part];lo=Vector(tuple(min(v[k] for v in vs) for k in range(3)));hi=Vector(tuple(max(v[k] for v in vs) for k in range(3)))
  if lo.z<.3 and hi.z-lo.z>2 and hi.x-lo.x<1 and hi.y-lo.y<1:
   p=(lo+hi)/2;assert road.ray_cast(Vector((p.x,p.y,5)),Vector((0,0,-1)),20)[0] is None,('Trunk on asphalt',ob.name,p);checked+=1
assert checked>30
assert road.ray_cast(Vector((*JUNCTION_CENTER,5)),Vector((0,0,-1)),20)[0] is None
assert abs(scene['new_building_width_factor']-1.45)<.0001
report=json.loads((ROOT/'scene_report.json').read_text());original=report['original_footprints']['Repo_new-building'];current=report['current_footprints']['Repo_new-building']
axis=max([Vector(b)-Vector(a) for a,b in zip(original,original[1:]+original[:1])],key=lambda v:v.length).normalized()
span=lambda ring:max(Vector(p).dot(axis) for p in ring)-min(Vector(p).dot(axis) for p in ring)
assert abs(span(current)/span(original)-1.45)<.001
# Sample the actual finished facade: a ray must meet a nearby wall in every bay.
meshes=[ob for ob in scene.objects if ob.type=='MESH' and (ob.name=='Repo_new-building' or 'New_building_finished' in ob.name or 'New_building_complete' in ob.name)]
dg=bpy.context.evaluated_depsgraph_get();shells=[(ob,BVHTree.FromObject(ob,dg)) for ob in meshes]
clockwise=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(current,current[1:]+current[:1]))<0
wall_samples=0
for a,b in zip(current,current[1:]+current[:1]):
 a=Vector((*a,0));b=Vector((*b,0));axis=(b-a).normalized();normal=Vector((-axis.y,axis.x,0)) if clockwise else Vector((axis.y,-axis.x,0));bays=max(1,round((b-a).length/3.5))
 for row in range(6):
  for k in range(bays):
   p=a.lerp(b,(k+.5)/bays)+Vector((0,0,.18+(row+.5)*20/6))+normal
   assert any(bvh.ray_cast(ob.matrix_world.inverted()@p,ob.matrix_world.to_3x3().inverted()@(-normal),2)[0] is not None for ob,bvh in shells),'Open facade bay'
   wall_samples+=1
center=sum((Vector((*p,0)) for p in current),Vector())/len(current)
for row in range(7):
 origin=center+Vector((0,0,.18+row*20/6+.20))
 assert any(bvh.ray_cast(ob.matrix_world.inverted()@origin,Vector((0,0,-1)),.35)[0] is not None for ob,bvh in shells),'Missing floor slab'
assert wall_samples==60

assert abs(bpy.data.objects['Repo_base-canteen'].matrix_world.translation.z+CANTEEN_DROP)<.001
logo=bpy.data.images.get('university-logo-512.jpg');assert logo and list(logo.size)==[512,512]
assert bpy.data.images.get('university-trilingual.jpg')
for ob in bpy.data.collections['12_Campus_identity'].objects:
 assert ob.data.uv_layers.active
 if 'Faculty_sign' in ob.name:
  for vertex in ob.data.vertices:
   p=ob.matrix_world@vertex.co
   assert road.ray_cast(Vector((p.x,p.y,5)),Vector((0,0,-1)),20)[0] is None,('Faculty sign over asphalt',p)
signs=json.loads((ROOT.parents[1]/'Assets/models/building-signs.json').read_text());assert len(signs)==15 and all(s.get('wallMounted') for s in signs)
result={'passed':True,'tree_trunks_clear_of_asphalt':checked,'junction_tree_in_unpaved_island':True,'canteen_drop_m':CANTEEN_DROP,'new_building_width_factor':1.45,'logo_resolution':512,'finished_facade_ray_checks':wall_samples,'solid_floor_slab_checks':7,'faculty_sign_clear_of_road':True,'all_15_building_signs_wall_mounted':True,'phone_fps_tested':False}
(ROOT/'campus_identity_validation.json').write_text(json.dumps(result,indent=2)+'\n');print('IDENTITY_CHECKS',json.dumps(result),flush=True);os._exit(0)
