"""Rework the existing Blosm campus into a compact glTF-compatible outdoor scene.

Run with Blender in background. Original source remains untouched.
Architectural detail is illustrative, not a surveyed reconstruction.
"""
import bpy, bmesh, math, os, json, random
from mathutils import Vector
random.seed(27)
ROOT=os.path.dirname(os.path.abspath(__file__))
SOURCE=os.path.join(os.path.dirname(ROOT),'kelaniya_science_blosm_3d_map.blend')
X0,X1,Y0,Y1=-112,83,-180,100
bpy.ops.wm.open_mainfile(filepath=SOURCE)
source_buildings=[]; road_sources=[]; palms=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    vs=[o.matrix_world@v.co for v in o.data.vertices]
    if o.name.startswith('Repo_') and vs and sum(v.y for v in vs)/len(vs)<83:
        source_buildings.append((o.name,vs,[(list(p.vertices),p.normal.copy()) for p in o.data.polygons]))
    if any('_roads_' in c.name or '_paths_' in c.name for c in o.users_collection) and vs:
        if min(v.x for v in vs)<X1 and max(v.x for v in vs)>X0 and min(v.y for v in vs)<Y1 and max(v.y for v in vs)>Y0:
            road_sources.append((o.name,vs,[list(p.vertices) for p in o.data.polygons]))
    if o.name.startswith('ThalWeta_Palm_'): palms.append((o.location.x,o.location.y))
data=json.load(open(os.path.join(os.path.dirname(ROOT),'faculty_map_data.json')))
heights={b['sourceId']:float(b['height']) for b in data['buildings']}
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
def collection(name):
    c=bpy.data.collections.new(name); scene.collection.children.link(c); return c
ARCH=collection('01_Architecture'); LAND=collection('02_Ground_and_paths'); GREEN=collection('03_Trees_and_planting'); PROPS=collection('04_Campus_furniture'); VIEW=collection('05_Preview_cameras_and_lights')
def mat(name,color,texture=None,roughness=.85):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF'); bs.inputs['Base Color'].default_value=(*color,1); bs.inputs['Roughness'].default_value=roughness
    if texture:
        t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(os.path.join(ROOT,'textures',texture+'.jpg'),check_existing=True)
        m.node_tree.links.new(t.outputs['Color'],bs.inputs['Base Color'])
    return m
facade=mat('Shared • plaster, frames, glass, doors',(0.7,.68,.6),'campus_facade_atlas',.68)
grass=mat('Lawn • tileable 512px',(.26,.34,.16),'grass')
asphalt=mat('Asphalt • tileable 512px',(.12,.13,.13),'asphalt')
pavers=mat('Concrete pavers • tileable 512px',(.55,.53,.46),'concrete')
concrete=mat('Warm limestone / coping',(.65,.63,.54))
roof=mat('Weathered roof deck • tileable 512px',(.45,.48,.42),'roof_concrete')
clay=mat('Terracotta tile • tileable 512px',(.5,.22,.12),'clay_roof')
bark=mat('Palm trunks • tileable 512px',(.27,.20,.12),'bark')
leaf=[mat('Foliage '+str(i),c) for i,c in enumerate([(.12,.23,.085),(.19,.30,.11),(.26,.35,.15),(.10,.20,.075)])]
metal=mat('Painted charcoal metal',(.075,.095,.09),roughness=.6)
wood=mat('Warm timber',(.27,.14,.065))
line=mat('Road markings',(.75,.74,.63))
def mesh(name,verts,faces,materials,col,uvs=None,ids=None):
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); me.update()
    ob=bpy.data.objects.new(name,me); col.objects.link(ob)
    for m in materials: me.materials.append(m)
    if ids:
        for p,idx in zip(me.polygons,ids): p.material_index=idx
    uv=me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for j,li in enumerate(p.loop_indices):
            v=me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv=uvs[p.index][j] if uvs else (v.x/4,v.y/4)
    return ob
def box(name,center,size,material,col=PROPS,angle=0):
    x,y,z=size; vs=[(a*x/2,b*y/2,c*z/2) for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
    ob=mesh(name,vs,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],[material],col)
    ob.location=center; ob.rotation_euler.z=angle; return ob
def strip(name,a,b,z,width,depth,material,col=ARCH):
    mid=(a+b)/2; d=b-a
    return box(name,(mid.x,mid.y,z),(d.length,width,depth),material,col,math.atan2(d.y,d.x))
def atlas_uv(index):
    # PIL origin top-left; Blender UV origin bottom-left. Margin avoids atlas bleed.
    x=(index%2)*.5; y=.5 if index<2 else 0
    return [(x+.004,y+.004),(x+.496,y+.004),(x+.496,y+.496),(x+.004,y+.496)]
footprints=[]; original_footprints={}
for name,vs,polys in source_buildings:
    sid=name.removeprefix('Repo_'); h=heights.get(sid,6.2); bottom=min(v.z for v in vs)
    wall_edges=[]
    for indices,n in polys:
        if abs(n.z)<.3:
            low=[vs[i] for i in indices if abs(vs[i].z-bottom)<.1]
            if len(low)==2: wall_edges.append((low[0].copy(),low[1].copy(),n.copy()))
    if not wall_edges: continue
    ring=[(a.x,a.y) for a,b,n in wall_edges]; footprints.append(ring); original_footprints[name]=ring
    verts=[]; faces=[]; uvs=[]; ids=[]
    def face(coords,uv,idx):
        start=len(verts); verts.extend(coords); faces.append(tuple(range(start,start+len(coords)))); uvs.append(uv); ids.append(idx)
    longest=max(range(len(wall_edges)),key=lambda i:(wall_edges[i][1]-wall_edges[i][0]).length)
    floors=max(1,round(h/3.1))
    for edge,(a,b,n) in enumerate(wall_edges):
        a.z=0; b.z=0; length=(b-a).length; bays=max(1,round(length/3.25))
        for row in range(floors):
            z0=.18+row*h/floors; z1=.18+(row+1)*h/floors
            for bay in range(bays):
                aa=a.lerp(b,bay/bays); bb=a.lerp(b,(bay+1)/bays)
                typ=3 if row==0 and edge==longest and bay==bays//2 else (1 if row==0 else 0)
                coords=[(aa.x,aa.y,z0),(bb.x,bb.y,z0),(bb.x,bb.y,z1),(aa.x,aa.y,z1)]
                # Match the source outward-facing normal.
                test=(Vector(coords[1])-Vector(coords[0])).cross(Vector(coords[2])-Vector(coords[0]))
                uv=atlas_uv(typ)
                if test.dot(n)<0: coords.reverse(); uv.reverse()
                face(coords,uv,0)
        strip('Plinth_'+sid,a,b,.22,.16,.42,concrete)
        strip('Roof_edge_'+sid,a,b,h+.22,.25,.24,concrete)
        for row in range(1,floors): strip('Floor_band_'+sid,a,b,.18+row*h/floors,.16,.12,concrete)
        # Narrow paved apron makes entrances meet the ground surface.
        strip('Apron_'+sid,a,b,.025,1.5,.04,pavers,LAND)
    for indices,n in polys:
        if n.z>.7:
            coords=[(vs[i].x,vs[i].y,h+.18) for i in indices]
            face(coords,[(p[0]/4,p[1]/4) for p in coords],1)
    ob=mesh(name,verts,faces,[facade,roof],ARCH,uvs,ids)
    ob['source']='Existing campus footprint; illustrative facade'
    ob['collision']='Static building shell; use simplified collider in app'
    if sid in ['dharmaloka','auditorium','base-canteen','pavilion'] and len(wall_edges)==4:
        # A light pitched canopy over the original quadrilateral footprint.
        # Get a continuous bottom ring from original mesh vertex order.
        pts=[Vector((v.x,v.y,h+.35)) for v in vs if abs(v.z-bottom)<.1]
        if len(pts)==4:
            if (pts[1]-pts[0]).length>(pts[2]-pts[1]).length: pts=pts[1:]+pts[:1]
            ridge0=(pts[0]+pts[1])/2; ridge1=(pts[2]+pts[3])/2
            rise=min(3.2,(pts[1]-pts[0]).length*.18); ridge0.z+=rise; ridge1.z+=rise
            rv=pts+[ridge0,ridge1]
            ro=mesh('Pitched_roof_'+sid,rv,[(0,3,5,4),(1,4,5,2),(0,4,1),(3,2,5)],[clay,concrete],ARCH)
            for p in ro.data.polygons:
                if p.index>1:p.material_index=1
            # Consistent normals for the closed gable shell.
            bm=bmesh.new(); bm.from_mesh(ro.data); bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces)); bm.to_mesh(ro.data); bm.free()

# Compact level ground; an explicit simplification for a comfortable walkable demo.
box('Campus_ground',( (X0+X1)/2,(Y0+Y1)/2,-.22),(X1-X0,Y1-Y0,.4),grass,LAND)
road_polygons=[]
for name,vs,fs in road_sources:
    # Original road meshes already carry the campus road alignments.
    ob=mesh('Path_'+name,[(v.x,v.y,.055) for v in vs],fs,[asphalt],LAND)
    bm=bmesh.new(); bm.from_mesh(ob.data)
    for co,no in [((X0+1,0,0),(-1,0,0)),((X1-1,0,0),(1,0,0)),((0,Y0+1,0),(0,-1,0)),((0,Y1-1,0),(0,1,0))]:
        bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=.001,plane_co=co,plane_no=no,clear_outer=True)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    for f in bm.faces:
        if f.normal.z<0:f.normal_flip()
    bm.to_mesh(ob.data); bm.free(); ob.data.update()
    if not ob.data.polygons:
        bpy.data.objects.remove(ob,do_unlink=True); continue
    if 'foot' in name.lower(): ob.data.materials[0]=pavers
    # Store road triangles for tree exclusion and put small curbs on road boundaries.
    ob.data.calc_loop_triangles()
    road_polygons.extend([[(ob.data.vertices[i].co.x,ob.data.vertices[i].co.y) for i in t.vertices] for t in ob.data.loop_triangles])
    counts={}
    for p in ob.data.polygons:
        for a,b in p.edge_keys: counts[(a,b)]=counts.get((a,b),0)+1
    for (a,b),count in counts.items():
        if count==1:
            aa=ob.data.vertices[a].co; bb=ob.data.vertices[b].co
            if (aa-bb).length>1: strip('Path_curb',aa,bb,.10,.18,.16,concrete,LAND)

# Remove coplanar overlap artifacts left by flattening the Blosm road strips.
road_face_order=0
for ob in list(LAND.objects):
    if not ob.name.startswith('Path_') or ob.name.startswith('Path_curb'):continue
    verts=[]; fs=[]
    for p in ob.data.polygons:
        if p.area<.001:continue
        z=.056+road_face_order*.00002; road_face_order+=1
        start=len(verts)
        verts.extend([(ob.data.vertices[i].co.x,ob.data.vertices[i].co.y,z) for i in p.vertices])
        fs.append(tuple(range(start,len(verts))))
    old=ob.data
    replacement=mesh('Road_surface_clean',verts,fs,list(old.materials),LAND)
    ob.data=replacement.data; bpy.data.objects.remove(replacement,do_unlink=True)

def inside(x,y,poly):
    yes=False; j=len(poly)-1
    for i in range(len(poly)):
        a,b=poly[i],poly[j]
        if ((a[1]>y)!=(b[1]>y)) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:yes=not yes
        j=i
    return yes
def clear(x,y,pad=3):
    for p in footprints:
        if inside(x,y,p):return False
        for i,a in enumerate(p):
            b=p[(i+1)%len(p)]; aa=Vector(a); bb=Vector(b); q=Vector((x,y)); edge=bb-aa
            t=max(0,min(1,(q-aa).dot(edge)/max(edge.length_squared,.001)))
            if (q-aa-edge*t).length<pad:return False
    return not any(inside(x,y,p) for p in road_polygons)
def cylinder(name,loc,radius,depth,material,vertices=8,col=GREEN):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices,radius1=radius,radius2=radius*.8,depth=depth,location=loc)
    ob=bpy.context.object; ob.name=name
    for c in list(ob.users_collection):c.objects.unlink(ob)
    col.objects.link(ob); ob.data.materials.append(material)
    uv=ob.data.uv_layers.active
    for p in ob.data.polygons:
        if len(p.vertices)==4:
            for j,li in enumerate(p.loop_indices):uv.data[li].uv=[(0,0),(1,0),(1,depth/2),(0,depth/2)][j]
    return ob
def palm(x,y,index):
    height=7.8+(index%3)*.45
    cylinder('Palm_trunk',(x,y,height/2),.20,height,bark,10)
    verts=[]; fs=[]; mids=[]
    for k in range(11):
        angle=k*math.tau/8+index*.3; d=Vector((math.cos(angle),math.sin(angle),0)); side=Vector((-d.y,d.x,0)); origin=Vector((x,y,height))
        upright=k>=8; length=2.7 if upright else 4.1
        def center_at(t):
            return origin+d*(t*length)+Vector((0,0,math.sin(t*math.pi)*1.25-t*t*1.55+(t*2 if upright else 0)))
        for s in range(20):
            t=s/20; center=center_at(t); end=center_at((s+1)/20)
            st=len(verts); verts.extend([center-side*.025,center+side*.025,end+side*.013,end-side*.013]); fs.append((st,st+1,st+2,st+3)); mids.append(1)
            width=.92*math.sin((t*.85+.07)*math.pi)*(1-t*.65)
            for sign in [-1,1]:
                tip=center+side*width*sign-d*.32+Vector((0,0,-.19))
                middle=center.lerp(tip,.5)+Vector((0,0,.06))
                st=len(verts); verts.extend([center,middle+d*.045,tip,middle-d*.045]); fs.append((st,st+1,st+2,st+3)); mids.append((k+s)%3)
    ob=mesh('Palm_crown',verts,fs,leaf[:3],GREEN,ids=mids)
    for m in ob.data.materials:m.use_backface_culling=False
    box('Palm_planter',(x,y,.08),(1.45,1.45,.15),concrete,GREEN)
for i,(x,y) in enumerate(palms):palm(x,y,i)
tree_locations=[]
for i in range(450):
    x=random.uniform(X0+5,X1-5); y=random.uniform(Y0+5,Y1-5)
    # Retain the open central playing field south/east of the hall.
    if -4<x<64 and -111<y<-18:continue
    if not clear(x,y,4.0) or any(math.hypot(x-a,y-b)<10 for a,b in tree_locations):continue
    tree_locations.append((x,y))
    if len(tree_locations)>=38:break
for i,(x,y) in enumerate(tree_locations):
    ht=random.uniform(5.7,8.4); cylinder('Shade_tree_trunk',(x,y,ht*.40),.21,ht*.8,bark)
    for k in range(7):
        angle=k*2.4+i; radius=1.6 if k<6 else .2
        pos=Vector((x+math.cos(angle)*radius,y+math.sin(angle)*radius,ht+random.uniform(-.6,1.3)))
        base=Vector((x,y,ht*.52)); direction=pos-base
        branch=cylinder('Shade_tree_branch',(pos+base)/2,.10,direction.length,bark,6)
        branch.rotation_euler=direction.to_track_quat('Z','Y').to_euler()
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1,location=pos)
        ob=bpy.context.object; ob.name='Shade_tree_canopy'; ob.scale=(1.8,1.7,1.9)
        for v in ob.data.vertices:v.co*=random.uniform(.85,1.13)
        for c in list(ob.users_collection):c.objects.unlink(ob)
        GREEN.objects.link(ob); ob.data.materials.append(leaf[(i+k)%len(leaf)])
        for p in ob.data.polygons:p.use_smooth=True

# Restrained furniture in the pedestrian palm avenue.
for i,(x,y) in enumerate(palms):
    if i%2:continue
    x+=2.7
    if not clear(x,y,1):continue
    for dy in [-.29,0,.29]:box('Bench_slat',(x,y+dy,.55),(2.1,.22,.10),wood)
    for dx in [-.75,.75]:box('Bench_support',(x+dx,y,.29),(.12,.64,.5),metal)
    box('Bench_back',(x,y+.34,.95),(2.1,.09,.55),wood)
for x,y in [(5,-17),(22,-11),(40,-5),(61,8),(-50,-104),(-89,-67),(67,-123),(70,60)]:
    if not clear(x,y,1):continue
    cylinder('Campus_light_pole',(x,y,2.15),.065,4.3,metal,8,PROPS)
    box('Campus_light_head',(x,y,4.35),(.75,.28,.12),metal)

# Source identity on the hall entrance; other overhead labels are removed.
font=bpy.data.curves.new('Campus_sign_text','FONT'); font.body='DHARMALOKA HALL'; font.align_x='CENTER'; font.size=.48; font.extrude=0
sign=bpy.data.objects.new('Hall_identification',font); PROPS.objects.link(sign)
sign.location=(-30.42,-28.42,4.8); sign.rotation_euler=(math.pi/2,0,math.pi+.225); font.materials.append(metal)
bpy.context.view_layer.objects.active=sign; sign.select_set(True); bpy.ops.object.convert(target='MESH'); sign.select_set(False)

# Merge repeat details by material per collection to keep WebGL draw calls modest.
for col in [ARCH,LAND,GREEN,PROPS]:
    buckets={}
    for o in list(col.objects):
        if o.type=='MESH' and not o.name.startswith('Repo_'):
            key=tuple(m.name for m in o.data.materials); buckets.setdefault(key,[]).append(o)
    for key,objects in buckets.items():
        if len(objects)<2:continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in objects:o.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]; bpy.ops.object.join()
        objects[0].name=col.name[3:]+'__'+key[0].split(' •')[0]

# Neutral daylight preview. Lighting is authored separately in a Three.js runtime.
world=bpy.data.worlds.new('Soft daylight'); world.use_nodes=True; world.node_tree.nodes['Background'].inputs[0].default_value=(.65,.76,.86,1); world.node_tree.nodes['Background'].inputs[1].default_value=.8; scene.world=world
sun_data=bpy.data.lights.new('Afternoon sun','SUN'); sun_data.energy=2.6; sun_data.angle=math.radians(12)
sun=bpy.data.objects.new('Afternoon sun',sun_data); VIEW.objects.link(sun); sun.rotation_euler=(.48,-.55,-.5)
area_data=bpy.data.lights.new('Sky fill','AREA'); area_data.energy=6000; area_data.shape='DISK'; area_data.size=150
area=bpy.data.objects.new('Sky fill',area_data); VIEW.objects.link(area); area.location=(0,-40,90)
def camera(name,loc,target,lens):
    d=bpy.data.cameras.new(name); o=bpy.data.objects.new(name,d); VIEW.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler(); d.lens=lens; d.clip_end=1500; return o
aerial=camera('Preview_Aerial',(235,-285,260),(-13,-42,0),48)
street=camera('Preview_Palm_walk',(70,9,1.7),(-22,-18,5),25)
hallcam=camera('Preview_Hall',(36,-58,1.7),(-21,-61,3.0),23)
scene.camera=aerial
scene.render.engine='CYCLES'; scene.cycles.device='CPU'; scene.cycles.samples=24; scene.cycles.use_denoising=True
scene.render.resolution_x=1500; scene.render.resolution_y=1100; scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'; scene.view_settings.exposure=.65
scene['purpose']='Compact outdoor campus for mobile Three.js / phone VR'
scene['scope']='Science faculty and grounds visible in supplied screenshot; city and northern campus excluded'
scene['terrain_note']='Level ground replaces coarse satellite terrain for mobile walkthrough; original footprints retained'
scene['fidelity_note']='Window, door, roof and landscaping details are illustrative, not photographically verified'
scene['units_note']='Meters; Blender Z-up; GLB exports Y-up'
scene.unit_settings.system='METRIC'
for image in bpy.data.images:
    if image.source=='FILE':image.pack()
for screen in bpy.data.screens:
    for ar in screen.areas:
        if ar.type=='VIEW_3D':
            ar.spaces.active.shading.type='MATERIAL'
            ar.spaces.active.region_3d.view_distance=245
            ar.spaces.active.region_3d.view_location=(-10,-40,0)
            ar.spaces.active.clip_end=1800
bpy.ops.object.select_all(action='DESELECT')
import sys
if ROOT not in sys.path:sys.path.insert(0,ROOT)
from add_field_terraces import apply_scene
terrace_info=apply_scene(ROOT)
from apply_reference_facades import apply_scene as apply_reference_facades
facade_info=apply_reference_facades(ROOT,original_footprints)
from apply_additional_facades import apply_scene as apply_additional_facades
additional_facade_info=apply_additional_facades(ROOT,original_footprints)
from correct_campus_layout import apply_scene as correct_campus_layout
layout_info=correct_campus_layout(ROOT,original_footprints)
from add_mobile_geometry_details import apply_scene as apply_geometry_details
geometry_detail_info=apply_geometry_details(ROOT,layout_info['current_footprints'])
from refine_photo_landmarks import apply_scene as apply_photo_landmarks
photo_landmark_info=apply_photo_landmarks(ROOT,layout_info['current_footprints'])
from repair_campus_routes import apply_scene as repair_campus_routes
route_info,final_footprints=repair_campus_routes(ROOT,layout_info['current_footprints'])
from campus_identity import apply_scene as apply_campus_identity
identity_info,final_footprints=apply_campus_identity(ROOT,final_footprints)
from add_music_stage import apply_scene as apply_music_stage
music_stage_info=apply_music_stage()
scene.render.image_settings.file_format='JPEG'; scene.render.image_settings.quality=90
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'kelaniya_science_mobile.blend'))
for o in scene.objects:o.select_set(o.type=='MESH')
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'kelaniya_science_mobile.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_extras=True,export_yup=True,export_texcoords=True,export_normals=True)
meshes=[o for o in scene.objects if o.type=='MESH']; triangles=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in meshes)
report={'buildings':len(source_buildings),'palms':len(palms),'shade_trees':len(tree_locations),'mesh_objects':len(meshes),'triangles':triangles,'material_slots':sum(len(o.data.materials) for o in meshes),'textures':[{'name':i.name,'size':list(i.size)} for i in bpy.data.images if i.source=='FILE'],'bounds_m':[X0,X1,Y0,Y1],'glb_bytes':os.path.getsize(os.path.join(ROOT,'kelaniya_science_mobile.glb')),'original_footprints':original_footprints}
report['geometry_details']=geometry_detail_info
report['photo_landmarks']=photo_landmark_info
report['terraces']=terrace_info
report['reference_facades']=facade_info
report['additional_reference_facades']=additional_facade_info
report['layout_corrections']=layout_info
report['new_it_center']=layout_info['new_it_center']
report['current_footprints']=final_footprints
report['route_adjustments']=route_info
report['campus_identity']=identity_info
report['music_stage']=music_stage_info
report['building_objects']=sum(o.type=='MESH' and o.name.startswith('Repo_') for o in meshes)
with open(os.path.join(ROOT,'scene_report.json'),'w') as f:json.dump(report,f,indent=2)
print('SCENE_REPORT',json.dumps({k:v for k,v in report.items() if k!='original_footprints'}),flush=True)
for cam,filename in [(aerial,'preview_aerial.jpg'),(street,'preview_palm_walk.jpg'),(hallcam,'preview_hall.jpg'),(bpy.data.objects['Preview_Field_Terraces'],'preview_field_terraces.jpg')]+[(bpy.data.objects[name],file) for name,file in [('Preview_Auditorium','preview_auditorium.jpg'),('Preview_B1','preview_b1.jpg'),('Preview_New_Building','preview_new_building.jpg'),('Preview_A7','preview_a7.jpg'),('Preview_Pavilion','preview_pavilion.jpg'),('Preview_Base_Canteen','preview_base_canteen.jpg'),('Preview_A4','preview_a4.jpg'),('Preview_A8','preview_a8.jpg')]]:
    scene.camera=cam; scene.render.image_settings.file_format='JPEG'; scene.render.image_settings.quality=90; scene.render.filepath=os.path.join(ROOT,filename); bpy.ops.render.render(write_still=True)
for name,file in [('Preview_B1_Main_Block','preview_b1_main_block.jpg'),('Preview_IT_Hall','preview_it_hall.jpg'),('Preview_New_IT_Centre','preview_new_it_center.jpg')]:
    scene.camera=bpy.data.objects[name];scene.render.filepath=os.path.join(ROOT,file);bpy.ops.render.render(write_still=True)
print('BUILD_COMPLETE',flush=True)

for camera_name,filename in [('Preview_Photo_A8','preview_photo_a8.jpg'),('Preview_Photo_Thalweta','preview_photo_thalweta.jpg'),('Preview_Photo_Office','preview_photo_office.jpg'),('Preview_Photo_A7','preview_photo_a7.jpg')]:
    scene.camera=bpy.data.objects[camera_name];scene.render.filepath=os.path.join(ROOT,filename);bpy.ops.render.render(write_still=True)

for camera_name,filename in [('Preview_Clean_Junction','preview_clean_junction.jpg'),('Preview_Canteen_Road','preview_canteen_road.jpg'),('Preview_Auditorium_Tree','preview_auditorium_tree.jpg'),('Preview_Canteen_Arrival','preview_canteen_arrival.jpg')]:
    scene.camera=bpy.data.objects[camera_name];scene.render.filepath=os.path.join(ROOT,filename);bpy.ops.render.render(write_still=True)

for camera_name,filename in [('Preview_Faculty_Sign','preview_faculty_sign.jpg'),('Preview_Entrance_Monument','preview_entrance_monument.jpg'),('Preview_Junction_Island','preview_junction_island.jpg'),('Preview_Wide_New_Building','preview_wide_new_building.jpg')]:
    scene.camera=bpy.data.objects[camera_name];scene.render.filepath=os.path.join(ROOT,filename);bpy.ops.render.render(write_still=True)
