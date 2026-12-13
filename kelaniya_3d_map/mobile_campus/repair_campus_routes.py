"""Unify road junctions, extend the canteen route and apply requested local levels.

Blender script; polygon union has no external package requirements. Reapplication
uses recorded source surfaces and applies placement differences, not cumulative shifts.
"""
import bpy,bmesh,json,math,os,sys
from pathlib import Path
from mathutils import Vector,Matrix
from mathutils.geometry import tessellate_polygon
ROOT=Path(__file__).resolve().parent;sys.path.insert(0,str(ROOT))
from road_geometry import inside,area,clean,disjoint_union,boundary,cells,ribbon,subtract
A8_SHIFT=(1.86,-3.54,0);CANTEEN_DROP=1.5
JUNCTION_CENTER=(-35,-106);ISLAND_RADIUS=1.8
CANTEEN_ROUTE=[(-38.5,-106),(-40,-109),(-57,-111),(-58.5,-102),(-60.5,-91),(-64.5,-76),(-68,-64),(-69,-57),(-71,-55)]
A7_ROUTE=[(-32,-128),(-32.5,-120),(-34,-112),(-32,-106)]

def apply_scene(root=ROOT,footprints=None):
 root=Path(root);scene=bpy.context.scene
 report=json.loads((root/'scene_report.json').read_text());rings=footprints or report['current_footprints'];rings=json.loads(json.dumps(rings))
 saved=json.loads(scene.get('route_layout_state','{}'));old_a8=saved.get('a8_shift',[0,0,0]);old_drop=saved.get('canteen_drop',0);old_paver_drop=saved.get('paver_level_drop',min(old_drop,.9))
 a8delta=Vector(A8_SHIFT)-Vector(old_a8);canteendelta=Vector((0,0,old_drop-CANTEEN_DROP))
 oldrings=json.loads(json.dumps(rings))
 def distance(p,ring):
  if inside(p,ring):return 0
  q=Vector(p);d=1e9
  for a,b in zip(ring,ring[1:]+ring[:1]):
   a=Vector(a);b=Vector(b);v=b-a;t=max(0,min(1,(q-a).dot(v)/v.length_squared));d=min(d,(q-a-v*t).length)
  return d
 def move(ob,delta):ob.matrix_world=Matrix.Translation(delta)@ob.matrix_world
 for ob in scene.objects:
  name=ob.name
  if name=='Repo_A8' or name.startswith(('A8 •','NearDetail__Repo_A8','Photo__A8_structure','Photo__A8_windows')):move(ob,a8delta)
  if name=='Repo_base-canteen' or name.startswith(('Base canteen •','NearDetail__Repo_base-canteen')):move(ob,canteendelta)
 meta_positions=json.loads(scene.get('photo_landmark_positions','null')) or report['photo_landmarks']['positions']
 meta_tree=next(p['blender_position'] for p in meta_positions if p['name']=='A8_foreground tree')
 current_tree=Vector(saved.get('a8_foreground_position',list(Vector(meta_tree)+Vector(old_a8))));target_tree=Vector((-65.86,-104.46,current_tree.z))+Vector(A8_SHIFT)
 for ob in scene.objects:
  if ob.name.startswith('Photo__A8_foreground'):move(ob,target_tree-current_tree)
 # Move the owning foundation/apron pieces even though they share batched meshes.
 for ob in scene.objects:
  if ob.type!='MESH' or not (ob.name.startswith('Reference 2 • continuous ground plinths') or ob.name=='Ground_and_paths__Concrete pavers'):continue
  adjacency=[[] for _ in ob.data.vertices]
  for edge in ob.data.edges:
   a,b=edge.vertices;adjacency[a].append(b);adjacency[b].append(a)
  unseen=set(range(len(adjacency)))
  while unseen:
   start=unseen.pop();part=[start];queue=[start]
   while queue:
    for j in adjacency[queue.pop()]:
     if j in unseen:unseen.remove(j);part.append(j);queue.append(j)
   points=[ob.matrix_world@ob.data.vertices[i].co for i in part];center=sum(points,Vector())/len(points)
   owner=next((name for name in ['Repo_A8','Repo_base-canteen'] if distance((center.x,center.y),oldrings[name])<.85),None)
   if owner:
    delta=a8delta if owner=='Repo_A8' else canteendelta;local=ob.matrix_world.to_3x3().inverted()@delta
    for i in part:ob.data.vertices[i].co+=local
  ob.data.update()
 rings['Repo_A8']=[[p[0]+a8delta.x,p[1]+a8delta.y] for p in rings['Repo_A8']]
 def smooth(x):x=max(0,min(1,x));return x*x*(3-2*x)
 def ground(x,y):
  factor=smooth((y+108)/40)*smooth((x+106)/10)*(1-smooth((x+68)/12))*(1-smooth((y+42)/12))
  if factor:
   # Keep every other building's foundation at its original elevation.
   clearance=min(distance((x,y),ring) for name,ring in rings.items() if name!='Repo_base-canteen')
   factor*=smooth(clearance/2.5)
  return -.02-CANTEEN_DROP*factor
 def roadheight(x,y):return ground(x,y)+.076
 def source(ob):return {'vertices':[list(ob.matrix_world@v.co) for v in ob.data.vertices],'faces':[list(p.vertices) for p in ob.data.polygons]}
 road=bpy.data.objects['Ground_and_paths__Asphalt'];lawn=bpy.data.objects['Campus_ground_with_field_cutout'];curbs=bpy.data.objects['Ground_and_paths__Warm limestone / coping']
 sourcepath=root/'route_surface_source.json'
 if saved:raw=json.loads(sourcepath.read_text())
 else:
  raw={'roads':source(road),'lawn':source(lawn),'forecourts':[source(ob) for ob in scene.objects if ob.name.startswith('Photo__Ground_A7_forecourt')]};sourcepath.write_text(json.dumps(raw,separators=(',',':'))+'\n')
 def polygons(data):return [clean([data['vertices'][i] for i in f]) for f in data['faces']]
 def triangles(polys):
  out=[]
  for poly in polys:
   if not poly:continue
   for tri in tessellate_polygon([[Vector((x,y,0)) for x,y in poly]]):out.append([poly[p] if isinstance(p,int) else (p.x,p.y) for p in tri])
  return out
 polys=polygons(raw['roads'])
 for data in raw.get('forecourts',[]):polys+=polygons(data)
 # Include the earlier A7 forecourt in the same road union so its seams disappear.
 for ob in list(scene.objects):
  if ob.name.startswith('Photo__Ground_A7_forecourt'):
   bpy.data.objects.remove(ob,do_unlink=True)
 polys+=ribbon(CANTEEN_ROUTE,4.2)+ribbon(A7_ROUTE,4.6)
 # Rounded, paved canteen arrival apron, outside the building rather than underneath it.
 polys+=[ [(-71.8,-67),(-66,-66),(-66,-49),(-73.5,-49),(-72.5,-58)] ]
 outer=[(JUNCTION_CENTER[0]+math.cos(i*math.tau/32)*5.8,JUNCTION_CENTER[1]+math.sin(i*math.tau/32)*5.8) for i in range(32)]
 island=[(JUNCTION_CENTER[0]+math.cos(i*math.tau/24)*ISLAND_RADIUS,JUNCTION_CENTER[1]+math.sin(i*math.tau/24)*ISLAND_RADIUS) for i in range(24)]
 polys.append(outer)
 inputtris=triangles(polys);union=[piece for polygon in disjoint_union(inputtris) for piece in subtract(polygon,island)];outline=boundary(polys)
 outline += [(b,a) for a,b in zip(island,island[1:]+island[:1])]
 def mesh(name,vertices,faces,material,existing=None):
  me=bpy.data.meshes.new(name);me.from_pydata(vertices,[],faces);me.update();me.materials.append(material)
  bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00002);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free();me.update()
  uv=me.uv_layers.new(name='UVMap')
  for p in me.polygons:
   for li in p.loop_indices:
    v=me.vertices[me.loops[li].vertex_index].co;uv.data[li].uv=(v.x/4,v.y/4)
  if existing:ob=existing;ob.data=me;ob.matrix_world=Matrix.Identity(4)
  else:ob=bpy.data.objects.new(name,me);bpy.data.collections['02_Ground_and_paths'].objects.link(ob)
  return ob
 def surface(polys,height):
  vs=[];fs=[]
  for poly in polys:
   if not poly:continue
   if area(poly)<0:poly=list(reversed(poly))
   start=len(vs);vs += [(x,y,height(x,y)) for x,y in poly];fs.append(tuple(range(start,len(vs))))
  return vs,fs
 pieces=[p for poly in union for p in cells(poly,4)]
 rv,rf=surface(pieces,roadheight);mesh(road.name,rv,rf,road.data.materials[0],road)
 # Curbs only along the union's exterior. Strip joins share the same centreline.
 cv=[];cf=[]
 for a,b in outline:
  delta=Vector((b[0]-a[0],b[1]-a[1]));length=delta.length
  if length<.1:continue
  side=Vector((-delta.y,delta.x)).normalized()*.075;count=max(1,math.ceil(length/4))
  for k in range(count):
   p=Vector(a).lerp(Vector(b),k/count);q=Vector(a).lerp(Vector(b),(k+1)/count);start=len(cv)
   for zoff in [-.12,.125]:
    for r in [p+side,q+side,q-side,p-side]:cv.append((r.x,r.y,roadheight(r.x,r.y)+zoff))
   cf += [tuple(start+i for i in face) for face in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]]
 mesh(curbs.name,cv,cf,curbs.data.materials[0],curbs)
 # Replace only the canteen-side ground patch with a continuous graded mesh.
 patch=[(-106,-112),(-55,-112),(-55,-30),(-106,-30)];outside=[piece for tri in triangles(polygons(raw['lawn'])) for piece in subtract(tri,patch)]
 lv,lf=surface(outside,lambda x,y:-.02)
 xs=[-106+i*51/26 for i in range(27)];ys=[-112+i*82/41 for i in range(42)]
 for x0,x1 in zip(xs,xs[1:]):
  for y0,y1 in zip(ys,ys[1:]):
   # Triangular ground cells follow the exact same elevation function as the road.
   v,f=surface([[(x0,y0),(x1,y0),(x1,y1)],[(x0,y0),(x1,y1),(x0,y1)]],lambda x,y:ground(x,y)-(.14 if not inside((x,y),island) and any(inside((x,y),poly) for poly in polys) else 0));start=len(lv);lv+=v;lf += [tuple(start+i for i in face) for face in f]
 mesh(lawn.name,lv,lf,lawn.data.materials[0],lawn)
 # Keep ground-level paths on the new terrain; building-owned aprons moved above.
 pavers=bpy.data.objects['Ground_and_paths__Concrete pavers']
 if not saved or abs(old_paver_drop-CANTEEN_DROP)>.00001:
  for v in pavers.data.vertices:
   world=pavers.matrix_world@v.co
   if distance((world.x,world.y),rings['Repo_base-canteen'])<.85:continue
   if -106<world.x< -55 and -112<world.y< -30:
    world.z+=(ground(world.x,world.y)+.02)*(1-old_paver_drop/CANTEEN_DROP);v.co=pavers.matrix_world.inverted()@world
  pavers.data.update()
 # Sign origin is grounded by the runtime, while plan coordinates follow A8.
 signpath=root.parents[1]/'Assets/models/building-signs.json'
 if signpath.exists():
  signs=json.loads(signpath.read_text())
  for sign in signs:
   if sign['building']=='Repo_A8' and not sign.get('wallMounted'):
    a=Vector(rings['Repo_A8'][1]);b=Vector(rings['Repo_A8'][2]);d=(b-a).normalized();n=Vector((-d.y,d.x));p=(a+b)/2+n*2.1
    sign['x']=round(p.x,3);sign['z']=round(-p.y,3);sign['yaw']=math.atan2(n.x,-n.y)
  signpath.write_text(json.dumps(signs,indent=2)+'\n')
 state={'a8_shift':list(A8_SHIFT),'canteen_drop':CANTEEN_DROP,'paver_level_drop':CANTEEN_DROP,'a8_foreground_position':list(target_tree)};scene['route_layout_state']=json.dumps(state)
 for name in ['Preview_Photo_A8','Preview_A8']:
  if bpy.data.objects.get(name):bpy.data.objects[name].location+=a8delta
 # The auditorium tree is authored at its corrected position in the photo pass.
 def camera(name,loc,target,lens):
  ob=bpy.data.objects.get(name)
  if not ob:ob=bpy.data.objects.new(name,bpy.data.cameras.new(name));bpy.data.collections['05_Preview_cameras_and_lights'].objects.link(ob)
  ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler();ob.data.lens=lens;ob.data.clip_end=1500
 camera('Preview_Clean_Junction',(20,1,1.75),(-38,-16,2),25)
 camera('Preview_Canteen_Road',(-60,-96,2.0),(-72,-57,2.3),30)
 camera('Preview_Auditorium_Tree',(-24,-105,2.0),(-44,-125,4.6),27)
 camera('Preview_Canteen_Arrival',(-63,-76,1.4),(-82,-56,2.0),28)
 counts=sum(sum(len(p.vertices)-2 for p in ob.data.polygons) for ob in scene.objects if ob.type=='MESH')
 # Surface height samples make slope checks independent of camera previews.
 samples=[]
 for a,b in zip(CANTEEN_ROUTE,CANTEEN_ROUTE[1:]):
  length=math.dist(a,b);n=max(1,math.ceil(length))
  samples += [(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n) for i in range(n)]
 samples.append(CANTEEN_ROUTE[-1]);grades=[abs(roadheight(*b)-roadheight(*a))/math.dist(a,b) for a,b in zip(samples,samples[1:])]
 info={'a8_translation_m':list(A8_SHIFT),'canteen_lowering_m':CANTEEN_DROP,'canteen_route_blender_xy':CANTEEN_ROUTE,'a7_connection_blender_xy':A7_ROUTE,'max_canteen_centerline_grade':max(grades),'canteen_arrival_road_height':roadheight(-69,-57),'asphalt_union_area_m2':sum(abs(area(p)) for p in union),'exterior_curb_segments':len(outline),'triangles':counts,'a8_foreground_position':list(target_tree),'phone_fps_tested':False}
 assert max(grades)<.12,info
 return info,rings

if __name__=='__main__':
 bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'));info,rings=apply_scene(ROOT);scene=bpy.context.scene
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'))
 bpy.ops.object.select_all(action='DESELECT')
 for ob in scene.objects:ob.select_set(ob.type=='MESH')
 bpy.ops.export_scene.gltf(filepath=str(ROOT/'kelaniya_science_mobile.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_extras=True,export_yup=True,export_texcoords=True,export_normals=True)
 report=json.loads((ROOT/'scene_report.json').read_text());report.update({'current_footprints':rings,'route_adjustments':info,'triangles':info['triangles'],'glb_bytes':(ROOT/'kelaniya_science_mobile.glb').stat().st_size});(ROOT/'scene_report.json').write_text(json.dumps(report,indent=2)+'\n');(ROOT/'route_adjustment_validation.json').write_text(json.dumps(info,indent=2)+'\n')
 print('ROUTE_REPORT',json.dumps(info),flush=True)
 if '--skip-preview' in sys.argv:os._exit(0)
 scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True;scene.render.resolution_x=1000;scene.render.resolution_y=800;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=90
 for cam,file in [('Preview_Clean_Junction','preview_clean_junction.jpg'),('Preview_Canteen_Road','preview_canteen_road.jpg'),('Preview_Auditorium_Tree','preview_auditorium_tree.jpg'),('Preview_Canteen_Arrival','preview_canteen_arrival.jpg')]:
  scene.camera=bpy.data.objects[cam];scene.render.filepath=str(ROOT/file);bpy.ops.render.render(write_still=True)
 print('ROUTES_COMPLETE',flush=True);os._exit(0)
