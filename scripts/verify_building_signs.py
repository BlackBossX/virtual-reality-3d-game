"""Check all sign positions and server spawns against the real campus meshes. Run with Blender from repo root."""
import bpy,os,json,sys,re,struct
from mathutils import Vector
from mathutils.bvhtree import BVHTree
root=os.getcwd();bpy.ops.wm.open_mainfile(filepath=root+'/kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.blend')
dg=bpy.context.evaluated_depsgraph_get();grounds=[];buildings=[]
for o in bpy.data.objects:
 if o.type!='MESH':continue
 if any(k in o.name.lower() for k in ['ground','paths','promenade','stairs','side_banks']):grounds.append((o,BVHTree.FromObject(o,dg)))
 if o.name.startswith('Repo_'):buildings.append((o,BVHTree.FromObject(o,dg)))
source=open('server/rooms.mjs').read().split('const ALPHABET')[0]
spawns=[(float(x),float(z)) for x,z in re.findall(r'\{x:([-.\d]+),y:[-.\d]+,z:([-.\d]+)\}',source)]
assert len(spawns)==4 and len(set(spawns))==4
positions=json.load(open('Assets/models/building-signs.json'))+[{'name':'spawn'+str(i),'x':x,'z':z} for i,(x,z) in enumerate(spawns)]
for p in positions:
 pos=Vector((p['x'],-p['z'],1.26));hits=[]
 for o,bvh in grounds:
  hit=bvh.ray_cast(o.matrix_world.inverted()@pos,Vector((0,0,-1)),50)
  if hit[0] is not None:hits.append((o.matrix_world@hit[0]).z)
 if not hits:raise RuntimeError('No ground '+p['name'])
 p['ground']=round(max(hits),4)
 for o,bvh in buildings:
  hit=bvh.ray_cast(o.matrix_world.inverted()@Vector((p['x'],-p['z'],30)),Vector((0,0,-1)),29)
  if hit[0] is not None:raise RuntimeError('Placement inside '+o.name+': '+p['name'])
print('PLACEMENTS_VALIDATED',len(positions),flush=True)
os._exit(0)
