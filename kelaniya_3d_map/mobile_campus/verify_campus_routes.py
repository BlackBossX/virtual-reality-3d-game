"""Blender regression: road seams, walkability, placement and repeatable repair."""
import bpy,json,os,sys,math,hashlib
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parent;sys.path.insert(0,str(ROOT))
from repair_campus_routes import apply_scene,CANTEEN_ROUTE,A7_ROUTE,CANTEEN_DROP,JUNCTION_CENTER
from road_geometry import disjoint_union,boundary,area
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'))
scene=bpy.context.scene;report=json.loads((ROOT/'scene_report.json').read_text())
def digest(ob):return hashlib.sha256(repr(([(tuple(round(c,5) for c in v.co)) for v in ob.data.vertices],[tuple(p.vertices) for p in ob.data.polygons],tuple(tuple(round(c,5) for c in row) for row in ob.matrix_world))).encode()).hexdigest()
before={ob.name:digest(ob) for ob in scene.objects if ob.type=='MESH'}
info,rings=apply_scene(ROOT)
assert all(digest(bpy.data.objects[name])==value for name,value in before.items()),'Repair accumulated offsets or changed topology on repeat'
assert info['max_canteen_centerline_grade']<.10
assert abs(info['canteen_arrival_road_height']+(CANTEEN_DROP-.056))<.001
assert abs(bpy.data.objects['Repo_base-canteen'].matrix_world.translation.z+CANTEEN_DROP)<.001
assert (bpy.data.objects['Repo_A8'].matrix_world.translation-Vector((1.86,-3.54,0))).length<.001
# A crossed pair of road strips has no curb through the overlapping centre.
a=[(-2,-5),(2,-5),(2,5),(-2,5)];b=[(-5,-2),(5,-2),(5,2),(-5,2)]
assert abs(sum(abs(area(p)) for p in disjoint_union([a,b]))-64)<1e-6
assert len(boundary([a,b]))==12
road=bpy.data.objects['Ground_and_paths__Asphalt'];curb=bpy.data.objects['Ground_and_paths__Warm limestone / coping'];lawn=bpy.data.objects['Campus_ground_with_field_cutout']
dg=bpy.context.evaluated_depsgraph_get();rb=BVHTree.FromObject(road,dg);cb=BVHTree.FromObject(curb,dg);gb=BVHTree.FromObject(lawn,dg)
obstacles=[]
for ob in scene.objects:
 if ob.type!='MESH' or ob==road or ob==curb or ob==lawn:continue
 if ob.name.startswith(('Repo_','A8 •','Photo__A8_structure','Photo__A7_rain_tree_trunks','Photo__A8_foreground_trunks')):obstacles.append((ob,BVHTree.FromObject(ob,dg)))
samples=0
for route in [CANTEEN_ROUTE,A7_ROUTE]:
 for a,b in zip(route,route[1:]):
  n=max(1,math.ceil(math.dist(a,b)*2))
  for i in range(n+1):
   x=a[0]+(b[0]-a[0])*i/n;y=a[1]+(b[1]-a[1])*i/n
   hit=rb.ray_cast(Vector((x,y,3)),Vector((0,0,-1)),8)[0]
   if hit is None:
    nearest,_,_,distance=rb.find_nearest(Vector((x,y,.056)))
    if nearest is not None and abs(nearest.x-x)<.0001 and abs(nearest.y-y)<.0001:hit=nearest
   assert hit is not None,('Missing road',x,y)
   ground=gb.ray_cast(Vector((x,y,3)),Vector((0,0,-1)),8)[0];assert ground is not None and ground.z<hit.z-.01,('Ground clips road',x,y)
   assert cb.ray_cast(Vector((x,y,3)),Vector((0,0,-1)),8)[0] is None,('Curb crosses lane',x,y)
   for ob,bvh in obstacles:
    origin=ob.matrix_world.inverted()@Vector((x,y,hit.z+.85))
    # Ray across a short forward step verifies that the player does not meet walls/trunks.
    delta=Vector((b[0]-a[0],b[1]-a[1],0)).normalized();direction=ob.matrix_world.to_3x3().inverted()@delta
    assert bvh.ray_cast(origin,direction,.4)[0] is None,('Route blocked by '+ob.name,x,y)
   samples+=1
for ob in [road,curb,lawn]:
 assert ob.data.uv_layers.active
 assert all(math.isfinite(c) for v in ob.data.vertices for c in v.co)
 assert all(p.area>1e-10 for p in ob.data.polygons),ob.name
checks={'passed':True,'repeatable_without_accumulating_offsets':True,'crossing_curbs_removed':True,'route_surface_and_collision_samples':samples,'terrain_below_road':True,'canteen_drop_m':CANTEEN_DROP,'max_canteen_grade':info['max_canteen_centerline_grade'],'a8_shift_verified':True,'phone_fps_tested':False}
p=ROOT/'route_adjustment_validation.json';result=json.loads(p.read_text());result['checks']=checks;p.write_text(json.dumps(result,indent=2)+'\n')
print('ROUTE_CHECKS',json.dumps(checks),flush=True);os._exit(0)
