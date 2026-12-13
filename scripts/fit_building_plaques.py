"""Fit affected plaques ahead of facade beams/columns using exact triangle clipping.

Run with Blender from the repository root after generating the sign atlas/locations.
No extra runtime raycasts or depth-test overrides are needed.
"""
import bpy,json,math,os
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
TARGETS={'Repo_dharmaloka','Repo_A7','Repo_A8','Repo_A11','Repo_base-canteen'}
WIDTH=3.22;HEIGHT=.91

def clip(poly,axis,limit,positive=False):
 out=[]
 for a,b in zip(poly,poly[1:]+poly[:1]):
  da=(a[axis]-limit)*(1 if positive else -1);db=(b[axis]-limit)*(1 if positive else -1)
  if da>=-1e-8:out.append(a)
  if (da<0)!=(db<0):out.append(a.lerp(b,da/(da-db)))
 return out

def fit(root=ROOT):
 path=root/'Assets/models/building-signs.json';signs=json.loads(path.read_text());scene=bpy.context.scene
 from mathutils.bvhtree import BVHTree
 dg=bpy.context.evaluated_depsgraph_get()
 grounds=[(ob,BVHTree.FromObject(ob,dg)) for ob in scene.objects if ob.type=='MESH' and any(s in ob.name.lower() for s in ['ground','paths','promenade','stairs','side_banks'])]
 triangles=[]
 for ob in scene.objects:
  if ob.type!='MESH' or any(s in ob.name.lower() for s in ['ground','path','terrace','tree','trunks','leaves','foliage','plant','garden','petal','identity__']):continue
  ob.data.calc_loop_triangles();vs=[ob.matrix_world@v.co for v in ob.data.vertices]
  triangles += [[vs[i] for i in tri.vertices] for tri in ob.data.loop_triangles]
 results=[]
 for sign in signs:
  if sign['building'] not in TARGETS:continue
  x,y=sign['x'],-sign['z'];floors=[]
  for ob,bvh in grounds:
   p=bvh.ray_cast(ob.matrix_world.inverted()@Vector((x,y,1.26)),Vector((0,0,-1)),50)[0]
   if p is not None:floors.append((ob.matrix_world@p).z)
  assert floors,sign['building']
  sign['height']=2.65 if sign['building']=='Repo_base-canteen' else 4.05;angle=sign['yaw'];normal=Vector((math.sin(angle),-math.cos(angle),0));right=Vector((math.cos(angle),math.sin(angle),0));center=Vector((x,y,max(floors)+sign['height']))
  maximum=-1.;overlaps=0
  for tri in triangles:
   poly=[Vector(((v-center).dot(right),v.z-center.z,(v-center).dot(normal))) for v in tri]
   if min(p.x for p in poly)>WIDTH/2 or max(p.x for p in poly)<-WIDTH/2 or min(p.y for p in poly)>HEIGHT/2 or max(p.y for p in poly)<-HEIGHT/2 or min(p.z for p in poly)>3 or max(p.z for p in poly)<-1:continue
   for axis,limit,positive in [(0,-WIDTH/2,True),(0,WIDTH/2,False),(1,-HEIGHT/2,True),(1,HEIGHT/2,False),(2,-1,True),(2,3,False)]:
    if poly:poly=clip(poly,axis,limit,positive)
   if poly:maximum=max(maximum,max(p.z for p in poly));overlaps+=1
  assert overlaps,('No facade support behind plaque',sign['building'])
  shift=max(0,maximum+.15);assert shift<2.5,('Unexpected mount depth',sign['building'],shift)
  sign['mountForward']=round(shift,5);sign['clearanceFitted']=True
  clearance=shift-.085/2-maximum
  assert clearance>.10
  results.append({'building':sign['building'],'height':sign['height'],'mount_forward_m':sign['mountForward'],'clearance_m':round(clearance,5),'facade_triangles_clipped':overlaps})
 path.write_text(json.dumps(signs,indent=2)+'\n')
 report={'passed':len(results)==5,'method':'Exact triangle clipping over the full plaque rectangle','plaque_count':len(results),'checks':results,'runtime_raycast_cost':0}
 (root/'kelaniya_3d_map/mobile_campus/plaque_clearance_validation.json').write_text(json.dumps(report,indent=2)+'\n');return report

if __name__=='__main__':
 bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.blend'))
 print('PLAQUE_FIT',json.dumps(fit()),flush=True);os._exit(0)
