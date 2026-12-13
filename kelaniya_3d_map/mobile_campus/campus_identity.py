"""Faculty/entrance identity landmarks, wider New Building and road-tree cleanup."""
import bpy,bmesh,json,math,os,sys
from pathlib import Path
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parent;sys.path.insert(0,str(ROOT))
from road_geometry import inside
COLLECTION='12_Campus_identity'
UP=Vector((0,0,1));CUBE=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
def components(me):
 adj=[[] for _ in me.vertices]
 for edge in me.edges:a,b=edge.vertices;adj[a].append(b);adj[b].append(a)
 unseen=set(range(len(adj)))
 while unseen:
  start=unseen.pop();part=[start];queue=[start]
  while queue:
   for j in adj[queue.pop()]:
    if j in unseen:unseen.remove(j);part.append(j);queue.append(j)
  yield part

def apply_scene(root=ROOT,footprints=None):
 root=Path(root);scene=bpy.context.scene;report=json.loads((root/'scene_report.json').read_text());rings=json.loads(json.dumps(footprints or report['current_footprints']))
 old=bpy.data.collections.get(COLLECTION)
 if old:
  for ob in list(old.objects):bpy.data.objects.remove(ob,do_unlink=True)
  bpy.data.collections.remove(old)
 col=bpy.data.collections.new(COLLECTION);scene.collection.children.link(col);buckets={}
 # Widen westward while keeping the facade nearest the road fixed.
 previous=float(scene.get('new_building_width_factor',1));factor=1.45/previous;ring=rings['Repo_new-building'];edges=[Vector((*b,0))-Vector((*a,0)) for a,b in zip(ring,ring[1:]+ring[:1])];u=max(edges,key=lambda v:v.length).normalized()
 if u.x>0:u=-u
 anchor=min([Vector((*p,0)) for p in ring],key=lambda p:p.dot(u));s=Matrix.Identity(4)
 for i in range(3):
  for j in range(3):s[i][j]+=(factor-1)*u[i]*u[j]
 transform=Matrix.Translation(anchor)@s@Matrix.Translation(-anchor)
 for ob in scene.objects:
  if ob.name=='Repo_new-building' or ob.name.startswith(('New building •','NearDetail__Repo_new-building')):ob.matrix_world=transform@ob.matrix_world
 rings['Repo_new-building']=[list((transform@Vector((*p,0)))[:2]) for p in ring];scene['new_building_width_factor']=1.45
 # Detect the older batched tree trunks that sit on asphalt, then remove their tree parts.
 road=bpy.data.objects['Ground_and_paths__Asphalt'];roadbvh=BVHTree.FromObject(road,bpy.context.evaluated_depsgraph_get());roots=[]
 for ob in scene.objects:
  if ob.type!='MESH' or ob.name!='Trees_and_planting__Palm trunks':continue
  for part in components(ob.data):
   vs=[ob.matrix_world@ob.data.vertices[i].co for i in part];lo=Vector(tuple(min(v[k] for v in vs) for k in range(3)));hi=Vector(tuple(max(v[k] for v in vs) for k in range(3)))
   if lo.z<.3 and hi.z-lo.z>2 and hi.x-lo.x<1 and hi.y-lo.y<1:roots.append(Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,0)))
 bad={i for i,p in enumerate(roots) if roadbvh.ray_cast(Vector((p.x,p.y,5)),Vector((0,0,-1)),20)[0] is not None}
 removed=0
 for ob in list(scene.objects):
  if ob.type!='MESH' or not ob.name.startswith('Trees_and_planting__') or 'limestone' in ob.name:continue
  delete=[]
  for part in components(ob.data):
   center=sum((ob.matrix_world@ob.data.vertices[i].co for i in part),Vector())/len(part)
   if roots and min(range(len(roots)),key=lambda i:(Vector((center.x,center.y,0))-roots[i]).length_squared) in bad:delete+=part
  if delete:
   bm=bmesh.new();bm.from_mesh(ob.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.verts[i] for i in delete],context='VERTS');bm.to_mesh(ob.data);bm.free();ob.data.update();removed+=len(delete)
 def mat(name,color,texture=None):
  m=bpy.data.materials.get(name) or bpy.data.materials.new(name);m.use_nodes=True;bs=m.node_tree.nodes.get('Principled BSDF');c=tuple((v/255)/12.92 if v/255<=.04045 else ((v/255+.055)/1.055)**2.4 for v in color);bs.inputs['Base Color'].default_value=(*c,1);bs.inputs['Roughness'].default_value=.75
  if texture:
   path=root.parents[1]/'Assets/textures'/texture;image=bpy.data.images.load(str(path),check_existing=True);image.pack();node=m.node_tree.nodes.get('Identity image') or m.node_tree.nodes.new('ShaderNodeTexImage');node.name='Identity image';node.image=image;m.node_tree.links.new(node.outputs['Color'],bs.inputs['Base Color']);m.node_tree.links.new(node.outputs['Color'],bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=.28
  return m
 steel=mat('Identity • charcoal frame',(18,28,25));green=mat('Identity • deep green panels',(13,49,34));black=mat('Identity • black stone',(12,17,20));stone=mat('Identity • warm stone base',(116,109,86));gold=mat('Identity • logo rim',(151,111,33));logo=mat('Identity • university logo',(255,255,255),'university-logo-512.jpg');panels=mat('Identity • faculty text',(255,255,255),'faculty-three-panels.jpg');trilingual=mat('Identity • trilingual text',(255,255,255),'university-trilingual.jpg')
 def geom(name,mat,vs,fs,uvs=None):
  b=buckets.setdefault((name,mat.name),{'v':[],'f':[],'uv':[],'mat':mat});start=len(b['v']);b['v']+=list(vs)
  for i,f in enumerate(fs):b['f'].append(tuple(start+j for j in f));b['uv'].append(uvs[i] if uvs else None)
 def box(name,mat,p,size,u,n):
  x,y,z=size;p=Vector(p);vs=[p+u*a*x/2+n*b*y/2+UP*c*z/2 for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]];geom(name,mat,vs,CUBE)
 def face(name,mat,p,w,h,u,n,uv=None):
  p=Vector(p);geom(name,mat,[p-u*w/2-UP*h/2,p+u*w/2-UP*h/2,p+u*w/2+UP*h/2,p-u*w/2+UP*h/2],[(0,1,2,3)],[uv or [(0,0),(1,0),(1,1),(0,1)]])
 def disc(name,mat,p,r,u,n):
  vs=[Vector(p)+u*math.cos(i*math.tau/40)*r+UP*math.sin(i*math.tau/40)*r for i in range(40)];uv=[(.5+.5*math.cos(i*math.tau/40),.5+.5*math.sin(i*math.tau/40)) for i in range(40)];geom(name,mat,vs,[tuple(range(40))],[uv])
 # Finish the widened tower with a full shell, recessed glazing and floor decks.
 # The earlier photo frame exposed open bays; these panels use the actual final ring.
 white=bpy.data.materials['Reference • warm white concrete'];glass=bpy.data.materials['Photo • cool dark glazing'];trim=bpy.data.materials['Reference • new building blue']
 outline=rings['Repo_new-building'];clockwise=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(outline,outline[1:]+outline[:1]))<0
 floors=6;height=20.0;window_count=0
 for a,b in zip(outline,outline[1:]+outline[:1]):
  a=Vector((*a,0));b=Vector((*b,0));axis=(b-a).normalized();normal=Vector((-axis.y,axis.x,0)) if clockwise else Vector((axis.y,-axis.x,0))
  bays=max(1,round((b-a).length/3.5));bay=(b-a).length/bays
  for row in range(floors):
   z0=.18+row*height/floors;z1=.18+(row+1)*height/floors
   for k in range(bays):
    left=a.lerp(b,k/bays)-normal*.12;right=a.lerp(b,(k+1)/bays)-normal*.12
    coords=[left+UP*z0,right+UP*z0,right+UP*z1,left+UP*z1]
    if (coords[1]-coords[0]).cross(coords[2]-coords[0]).dot(normal)<0:coords.reverse()
    geom('New_building_finished_walls',white,coords,[(0,1,2,3)])
    p=a.lerp(b,(k+.5)/bays)-normal*.06+UP*((z0+z1)/2+.05);w=min(2.1,bay*.62);h=1.85
    # Opaque glass and solid infill avoid transparent holes and expensive interiors.
    facing=Vector((-normal.y,normal.x,0))
    face('New_building_finished_windows',glass,p,w,h,facing,normal)
    for sign in [-1,1]:
     box('New_building_finished_frames',white,p+axis*sign*w/2+normal*.04,(.055,.09,h+.07),axis,normal)
     box('New_building_finished_frames',white,p+UP*sign*h/2+normal*.04,(w+.07,.09,.055),axis,normal)
    box('New_building_finished_frames',trim,p+normal*.045,(.035,.055,h),axis,normal)
    box('New_building_finished_frames',white,p-UP*(h/2+.055)+normal*.08,(w+.16,.23,.07),axis,normal)
    window_count+=1
 for row in range(floors+1):
  z=.18+row*height/floors;vs=[Vector((x,y,z+offset)) for offset in [-.12,.02] for x,y in outline]
  geom('New_building_complete_floor_slabs',white,vs,CUBE)
 scene['new_building_finished_window_count']=window_count
 n=Vector((.97234,.23357,0)).normalized();u=Vector((-n.y,n.x,0));red=Vector((65,70,0));greenpoint=Vector((54,32,0))
 candidates=[]
 for dx in range(-10,11):
  for dy in range(-10,11):
   p=Vector((65+dx,70+dy,0));clear=True
   for horizontal in [i*.5 for i in range(-7,8)]:
    for depth in [-.45,.45]:
     q=p+u*horizontal+n*depth
     if any(inside((q.x,q.y),ring) for ring in rings.values()) or roadbvh.ray_cast(Vector((q.x,q.y,5)),Vector((0,0,-1)),20)[0] is not None:clear=False
   if clear:candidates.append((dx*dx+dy*dy,p))
 assert candidates,'No clear grass site for the faculty sign'
 red=min(candidates,key=lambda item:item[0])[1]
 for side in [-1,1]:
  box('Faculty_sign',steel,red+u*side*3.15+UP*1.75,(.10,.12,3.5),u,n)
  box('Faculty_sign',stone,red+u*side*3.15+UP*.10,(.32,.34,.20),u,n)
 box('Faculty_sign',steel,red+UP*3.4,(6.4,.12,.1),u,n)
 for i,z in enumerate([2.8,1.95,1.1]):
  box('Faculty_sign',green,red+UP*z,(5.9,.13,.66),u,n)
  face('Faculty_sign',panels,red+n*.071+UP*z,5.72,.62,u,n,[(0,1-(i+1)/3),(1,1-(i+1)/3),(1,1-i/3),(0,1-i/3)])
 disc('Faculty_sign',gold,red+UP*4.02,.51,u,n);disc('Faculty_sign',logo,red+n*.015+UP*4.02,.455,u,n)
 box('Entrance_monument',stone,greenpoint+UP*.30,(10.5,.78,.60),u,n)
 # Curved top outline, extruded as a low-poly stone wall.
 outline=[(-5,.60),(5,.60)]+[(x,3.35+.50*math.cos(x/5*math.pi/2)) for x in [5,4,3,2,1,0,-1,-2,-3,-4,-5]]
 front=[greenpoint+u*x+n*.25+UP*z for x,z in outline];back=[p-n*.5 for p in front];vs=front+back;fs=[tuple(range(len(front))),tuple(reversed(range(len(front),len(front)*2)))]+[(i,(i+1)%len(front),(i+1)%len(front)+len(front),i+len(front)) for i in range(len(front))];geom('Entrance_monument',black,vs,fs)
 face('Entrance_monument',trilingual,greenpoint+n*.258+UP*2.0,9.35,2.5,u,n)
 disc('Entrance_monument',gold,greenpoint+n*.27+UP*3.42,.40,u,n);disc('Entrance_monument',logo,greenpoint+n*.28+UP*3.42,.36,u,n)
 for side in [-1,1]:box('Entrance_monument',black,greenpoint+u*side*5.05+UP*1.96,(.40,.70,3.92),u,n)
 for (name,_),b in buckets.items():
  me=bpy.data.meshes.new(name);me.from_pydata(b['v'],[],b['f']);me.update();me.materials.append(b['mat']);uv=me.uv_layers.new(name='UVMap')
  for p in me.polygons:
   coords=b['uv'][p.index]
   for j,li in enumerate(p.loop_indices):uv.data[li].uv=coords[j] if coords else (me.vertices[me.loops[li].vertex_index].co.x/4,me.vertices[me.loops[li].vertex_index].co.z/4)
  bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
  ob=bpy.data.objects.new('Identity__'+name+'__'+b['mat'].name,me);col.objects.link(ob);ob['campus_identity']=True
 view=bpy.data.collections['05_Preview_cameras_and_lights']
 for name,p in [('Preview_Faculty_Sign',red),('Preview_Entrance_Monument',greenpoint)]:
  ob=bpy.data.objects.get(name)
  if not ob:ob=bpy.data.objects.new(name,bpy.data.cameras.new(name));view.objects.link(ob)
  ob.location=p+n*12+u*2+UP*2.7;ob.rotation_euler=(p+UP*2.0-ob.location).to_track_quat('-Z','Y').to_euler();ob.data.lens=38
 for name,loc,target in [('Preview_Junction_Island',(-18,-114,9),(-35,-106,2)),('Preview_Wide_New_Building',(-43,-41,5),(-60,-21,9))]:
  ob=bpy.data.objects.get(name)
  if not ob:ob=bpy.data.objects.new(name,bpy.data.cameras.new(name));view.objects.link(ob)
  ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler();ob.data.lens=30
 info={'new_building_width_factor':1.45,'finished_new_building_windows':window_count,'complete_floor_slabs':floors+1,'removed_road_tree_roots':len(bad),'removed_tree_vertices':removed,'faculty_sign_xy':[red.x,red.y],'entrance_monument_xy':[54,32],'logo_resolution':512,'yellow_freestanding_boards_removed':True}
 return info,rings

if __name__=='__main__':
 bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'));info,rings=apply_scene();scene=bpy.context.scene;bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'))
 bpy.ops.object.select_all(action='DESELECT')
 for ob in scene.objects:ob.select_set(ob.type=='MESH')
 bpy.ops.export_scene.gltf(filepath=str(ROOT/'kelaniya_science_mobile.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_extras=True)
 report=json.loads((ROOT/'scene_report.json').read_text());report['current_footprints']=rings;report['campus_identity']=info;report['triangles']=sum(sum(len(p.vertices)-2 for p in ob.data.polygons) for ob in scene.objects if ob.type=='MESH');report['glb_bytes']=(ROOT/'kelaniya_science_mobile.glb').stat().st_size;(ROOT/'scene_report.json').write_text(json.dumps(report,indent=2)+'\n');print('IDENTITY_REPORT',json.dumps(info),flush=True)
 if '--skip-preview' in sys.argv:os._exit(0)
 scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True;scene.render.resolution_x=1100;scene.render.resolution_y=800;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='JPEG'
 for camera,file in [('Preview_Faculty_Sign','preview_faculty_sign.jpg'),('Preview_Entrance_Monument','preview_entrance_monument.jpg')]:scene.camera=bpy.data.objects[camera];scene.render.filepath=str(ROOT/file);bpy.ops.render.render(write_still=True)
 print('IDENTITY_COMPLETE',flush=True);os._exit(0)
